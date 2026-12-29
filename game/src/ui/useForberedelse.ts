/**
 * The controller of förberedelserundan: what ForberedelseTable reads and the
 * taps it sends. useGame owns the GameState; this hook owns the round's UI
 * state (selection, messages, glows, the bot runner) and hands the table only
 * the human's PlayerView.
 */
import { MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BotLevel } from '../bots/bot';
import { decideFörberedelseMove } from '../bots/forberedelse';
import { Card, Rank, cardId } from '../engine/cards';
import { FörberedelseEvent, FörberedelseMove } from '../engine/forberedelse';
import { GameState, PlayerId } from '../engine/state';
import { PlayerView, toPlayerView } from '../engine/view';
import { prepViewFor } from './forberedelseEngine';
import { BotRunner, BotRunnerHost, PREP_TIMING, startBotRunner } from './forberedelsePace';
import {
  LayOnOpponent,
  PrepSelection,
  PrepTap,
  Refusal,
  ShakeTarget,
  resolveTap,
  selectionAfterBotMove,
} from './forberedelseTaps';

/** The message line right above the hand (D-3, D-4, F-5). */
export type PrepMessage =
  | { type: 'selection' }
  | { type: 'refusal'; refusal: Refusal }
  | { type: 'lost'; bot: PlayerId };

/** One action and the human's views around it, for the status line. */
export type PrepAction = { events: FörberedelseEvent[]; before: PlayerView; after: PlayerView };

/** The status line (C-10, F-3, F-8). */
export type PrepStatus = { type: 'start' } | { type: 'klar' } | ({ type: 'action' } & PrepAction);

/** A bot's lay on the human after the human's Klar, for the banner (F-10). */
export type LiftLine = { bot: PlayerId; rank: Rank };

export type ForberedelseController = {
  /** The human's view. The table reads nothing else of the game. */
  view: PlayerView;
  selection: PrepSelection;
  message: PrepMessage | null;
  shake: ShakeTarget | null;
  status: PrepStatus;
  /** B-3: the human has made a move; the intro line folds away. */
  moved: boolean;
  showRules: boolean;
  /** E-1: the lay waiting for the first-lay sheet. */
  confirm: LayOnOpponent | null;
  /** F-11: the human has pressed Klar before in this round, so the button reads "Klar igen". */
  klarPressed: boolean;
  /** F-10: lays that lifted the human's Klar since they last pressed it. */
  liftLines: LiftLine[];
  /** F-3: the bot that acted last. */
  activeBot: PlayerId | null;
  /** F-3, F-6: card ids that glow. */
  glowing: string[];
  /** C-8, G-1: card ids just drawn into the hand, tagged "Ny". */
  newCards: string[];
  /** G-1: the round is over and the end card is showing. */
  end: PrepAction | null;

  tap(tap: PrepTap): void;
  confirmLay(): void;
  cancelLay(): void;
  toggleRules(): void;
  closeEnd(): void;
  pointerDown(): void;
  pointerUp(): void;
};

/** What useGame gives the hook: the state, and a way to apply one player's moves to it. */
export type ForberedelseOptions = {
  state: GameState;
  /** The state as of the last applied move, ahead of React's next render. */
  stateRef: MutableRefObject<GameState>;
  /** Changes whenever useGame starts or resumes a game, so the round's UI state starts afresh. */
  gameKey: number;
  /** Apply moves in order for one player and save the game. Null when the engine refused one. */
  applyMoves: (
    player: PlayerId,
    moves: FörberedelseMove[],
  ) => { events: FörberedelseEvent[]; before: GameState; after: GameState } | null;
  level: BotLevel;
  skip: boolean;
  human: PlayerId;
  /** The game table is showing (B-020). Off it, no bot acts. */
  active: boolean;
};

type Mark = { id: string; until: number };

const NONE = { laidOnHuman: false, woke: [] as number[] };

/** With animations skipped the end card closes after 1.5 s instead of 4.5 s, as in the prototype. */
const END_CARD_FAST = 1500;

/** How long a refused plats shakes. */
const SHAKE = 450;

/** Ids of the cards in `after` that were not in `before`. */
function arrived(before: Card[], after: Card[]): string[] {
  const had = new Set(before.map(cardId));
  return after.filter((c) => !had.has(cardId(c))).map(cardId);
}

/**
 * B-020.1: the body of the round's bot effect. Starts the runner when the bots
 * may act, and returns it so the effect can stop it; null when they may not:
 * off the game table (B-020) or outside förberedelserundan.
 */
export function startPrepBots(
  active: boolean,
  state: GameState,
  host: BotRunnerHost,
  options: { rand: () => number; fast: boolean },
): BotRunner | null {
  if (!active || state.phase !== 'förberedelserundan') return null;
  const bots = state.players.filter((p) => p.isBot).map((p) => p.id);
  return startBotRunner(host, bots, options);
}

export function useForberedelse({
  state,
  stateRef,
  gameKey,
  applyMoves,
  level,
  skip,
  human,
  active,
}: ForberedelseOptions) {
  const [selection, setSelectionState] = useState<PrepSelection>(null);
  const [message, setMessage] = useState<PrepMessage | null>(null);
  const [shake, setShake] = useState<ShakeTarget | null>(null);
  const [status, setStatus] = useState<PrepStatus>({ type: 'start' });
  const [moved, setMoved] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [confirm, setConfirmState] = useState<LayOnOpponent | null>(null);
  const [klarPressed, setKlarPressed] = useState(false);
  const [liftLines, setLiftLines] = useState<LiftLine[]>([]);
  const [activeBot, setActiveBot] = useState<PlayerId | null>(null);
  const [glows, setGlows] = useState<Mark[]>([]);
  const [news, setNews] = useState<Mark[]>([]);
  const [end, setEnd] = useState<PrepAction | null>(null);
  const [startBanner, setStartBanner] = useState<PrepAction | null>(null);

  // What the bot runner and the taps read between renders.
  const selectionRef = useRef<PrepSelection>(null);
  const confirmRef = useRef<LayOnOpponent | null>(null);
  const pointerRef = useRef(false);
  const runnerRef = useRef<BotRunner | null>(null);

  const setSelection = useCallback((next: PrepSelection) => {
    selectionRef.current = next;
    setSelectionState(next);
  }, []);
  const setConfirm = useCallback((next: LayOnOpponent | null) => {
    confirmRef.current = next;
    setConfirmState(next);
  }, []);

  /** Glows and "Ny" tags expire on their own; the timer redraws when they do. */
  const mark = useCallback((setter: (update: (current: Mark[]) => Mark[]) => void, ids: string[], ms: number) => {
    if (ids.length === 0) return;
    const until = Date.now() + ms;
    setter((current) => [...current.filter((m) => !ids.includes(m.id)), ...ids.map((id) => ({ id, until }))]);
    window.setTimeout(() => setter((current) => current.filter((m) => m.until > Date.now())), ms + 20);
  }, []);

  // A new or resumed game starts the round's UI afresh. A resumed round folds the intro away.
  useEffect(() => {
    const round = stateRef.current.förberedelse;
    setSelection(null);
    setMessage(null);
    setShake(null);
    setStatus({ type: 'start' });
    setMoved(!!round && (round.lays.some((l) => l.from === human) || round.takenUp.some((t) => t.player === human)));
    setShowRules(false);
    setConfirm(null);
    setKlarPressed(!!round?.klar[human]);
    setLiftLines([]);
    setActiveBot(null);
    setGlows([]);
    setNews([]);
    setEnd(null);
    setStartBanner(null);
  }, [gameKey, human, stateRef, setSelection, setConfirm]);

  const humanView = useCallback((s: GameState) => toPlayerView(s, human), [human]);

  const finishRound = useCallback(
    (action: PrepAction) => {
      runnerRef.current?.stop();
      runnerRef.current = null;
      setSelection(null);
      setConfirm(null);
      setMessage(null);
      setEnd(action);
      mark(setNews, arrived(action.before.hand, action.after.hand), PREP_TIMING.newTag);
    },
    [mark, setSelection, setConfirm],
  );

  /** One bot action, decided from the bot's own PlayerView (ADR 0002). */
  const actBot = useCallback(
    (bot: number) => {
      const s = stateRef.current;
      if (s.phase !== 'förberedelserundan') return NONE;
      let move: FörberedelseMove;
      try {
        move = decideFörberedelseMove(prepViewFor(s, bot), level);
      } catch {
        return NONE;
      }
      const result = applyMoves(bot, [move]);
      if (!result) return NONE;
      const { events } = result;
      const before = humanView(result.before);
      const after = humanView(result.after);

      if (events.some((e) => e.type === 'förberedelserundan-slut')) {
        finishRound({ events, before, after });
        return NONE;
      }

      setStatus({ type: 'action', events, before, after });
      setActiveBot(bot);

      let laidOnHuman = false;
      for (const e of events) {
        if (e.type === 'lade-på' && e.player === bot) {
          const onHuman = e.to === human;
          laidOnHuman = laidOnHuman || onHuman;
          mark(setGlows, [cardId(e.card)], onHuman ? PREP_TIMING.glowOnHuman : PREP_TIMING.glowShort);
          // F-10: a lay on the human after their Klar lifts it; the banner lists every such lay.
          if (onHuman && result.before.förberedelse?.klar[human]) {
            setLiftLines((lines) => [...lines, { bot, rank: e.card.rank }]);
          }
        }
        if (e.type === 'bytte') mark(setGlows, [cardId(e.gave)], PREP_TIMING.glowShort);
      }

      // F-5: a selected plats the bot laid on is let go, with a reason.
      const kept = selectionAfterBotMove(selectionRef.current, after);
      if (kept.selection !== selectionRef.current) setSelection(kept.selection);
      if (kept.lost) setMessage({ type: 'lost', bot });

      const woke = events.flatMap((e) => (e.type === 'klar-hävt' && e.player !== human ? [e.player] : []));
      return { laidOnHuman, woke };
    },
    [stateRef, level, applyMoves, humanView, finishRound, human, mark, setSelection],
  );

  const actRef = useRef(actBot);
  actRef.current = actBot;
  const skipRef = useRef(skip);
  skipRef.current = skip;

  // The bots act at the same time as the human (Q-30), each on its own clock,
  // and only while the game table is showing (B-020).
  const inRound = state.phase === 'förberedelserundan';
  useEffect(() => {
    if (!inRound) return;
    const s = stateRef.current;
    const bots = s.players.filter((p) => p.isBot).map((p) => p.id);
    const runner = startPrepBots(
      active,
      s,
      {
        waiting: () => {
          const now = stateRef.current;
          const round = now.förberedelse;
          if (now.phase !== 'förberedelserundan' || !round) return [];
          return bots.filter((id) => !round.klar[id]);
        },
        blocked: () => pointerRef.current || confirmRef.current !== null,
        act: (bot) => actRef.current(bot),
      },
      { rand: Math.random, fast: skipRef.current },
    );
    if (!runner) return;
    runnerRef.current = runner;
    return () => {
      runner.stop();
      if (runnerRef.current === runner) runnerRef.current = null;
    };
  }, [inRound, gameKey, active, stateRef]);

  useEffect(() => {
    runnerRef.current?.setFast(skip);
  }, [skip]);

  /** The human's moves, applied together: one move, or every extra for "Ta upp N". */
  const doMoves = useCallback(
    (moves: FörberedelseMove[]) => {
      const result = applyMoves(human, moves);
      if (!result) return;
      const { events } = result;
      const before = humanView(result.before);
      const after = humanView(result.after);
      setSelection(null);
      setMessage(null);
      setMoved(true);

      if (events.some((e) => e.type === 'förberedelserundan-slut')) {
        finishRound({ events, before, after });
        return;
      }

      const runner = runnerRef.current;
      if (moves[0].type === 'klar') {
        setStatus({ type: 'klar' });
        setKlarPressed(true);
        setLiftLines([]);
        // A bot still acting takes a full think after the human's Klar (F-2).
        const klar = result.after.förberedelse?.klar ?? [];
        runner?.wake(result.after.players.filter((p) => p.isBot && !klar[p.id]).map((p) => p.id));
      } else {
        setStatus({ type: 'action', events, before, after });
        mark(setNews, arrived(before.hand, after.hand), PREP_TIMING.newTag);
        const lifted = events.flatMap((e) => (e.type === 'klar-hävt' ? [e.player] : []));
        if (lifted.length > 0) runner?.wake(lifted);
      }
      runner?.poke();
    },
    [applyMoves, human, humanView, finishRound, mark, setSelection],
  );

  const tap = useCallback(
    (what: PrepTap) => {
      const outcome = resolveTap(humanView(stateRef.current), selectionRef.current, what);
      switch (outcome.type) {
        case 'select':
          setSelection(outcome.selection);
          setMessage(outcome.selection ? { type: 'selection' } : null);
          return;
        case 'refuse':
          setMessage({ type: 'refusal', refusal: outcome.refusal });
          setShake(outcome.shake);
          window.setTimeout(() => setShake(null), SHAKE);
          return;
        case 'confirm':
          setConfirm(outcome.move);
          return;
        case 'moves':
          doMoves(outcome.moves);
          return;
      }
    },
    [humanView, stateRef, setSelection, setConfirm, doMoves],
  );

  const confirmLay = useCallback(() => {
    const move = confirmRef.current;
    setConfirm(null);
    if (!move) return;
    // The table cannot change behind the sheet (F-5), but the lay is checked again all the same.
    const outcome = resolveTap(
      humanView(stateRef.current),
      { zone: 'hand', card: move.card },
      { type: 'opponent', player: move.player, plats: move.plats },
    );
    if (outcome.type === 'refuse') {
      setMessage({ type: 'refusal', refusal: outcome.refusal });
      return;
    }
    doMoves([move]);
  }, [humanView, stateRef, setConfirm, doMoves]);

  const cancelLay = useCallback(() => {
    setConfirm(null);
    runnerRef.current?.poke();
  }, [setConfirm]);

  const closeEnd = useCallback(() => {
    setEnd((current) => {
      if (current) setStartBanner(current);
      return null;
    });
  }, []);

  // G-3: the end card closes itself.
  useEffect(() => {
    if (!end) return;
    const id = window.setTimeout(closeEnd, skip ? END_CARD_FAST : PREP_TIMING.endCard);
    return () => window.clearTimeout(id);
  }, [end, skip, closeEnd]);

  const view = useMemo(() => toPlayerView(state, human), [state, human]);
  const now = Date.now();

  const prep: ForberedelseController | null =
    inRound || end
      ? {
          view,
          selection,
          message,
          shake,
          status,
          moved,
          showRules,
          confirm,
          klarPressed,
          liftLines,
          activeBot,
          glowing: glows.filter((m) => m.until > now).map((m) => m.id),
          newCards: news.filter((m) => m.until > now).map((m) => m.id),
          end,
          tap,
          confirmLay,
          cancelLay,
          toggleRules: () => setShowRules((shown) => !shown),
          closeEnd,
          pointerDown: () => {
            pointerRef.current = true;
          },
          pointerUp: () => {
            pointerRef.current = false;
            runnerRef.current?.poke();
          },
        }
      : null;

  const clearStartBanner = useCallback(() => setStartBanner(null), []);
  return { prep, startBanner, clearStartBanner };
}
