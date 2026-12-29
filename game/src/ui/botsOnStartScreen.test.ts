import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decideFörberedelseMove } from '../bots/forberedelse';
import { GameState, createGame } from '../engine/state';
import { applyPrepMove, prepViewFor } from './forberedelseEngine';
import { BotRunnerHost, PACE } from './forberedelsePace';
import { newGame } from './newGame';
import { tableShowing } from './screen';
import { startPrepBots } from './useForberedelse';
import { NORMAL_DELAY, scheduleBotTurn } from './useGame';

/**
 * B-020.1: no bot acts, and nothing is saved, unless the game table is
 * showing. On master, App calls useGame while the start screen shows, and the
 * bots play a hidden game behind it and save it.
 *
 * The hooks cannot run without a DOM, so these tests drive the bodies of their
 * bot effects (startPrepBots, scheduleBotTurn) with fake timers, and App's
 * choice of `active` (tableShowing). `active` is what App passes to useGame
 * and useForberedelse; the effects depend on it, so turning it off runs their
 * cleanup.
 */

const TEN_MINUTES = 10 * 60_000;
const NAMES = ['Du', 'Bot 1', 'Bot 2'];
const zero = () => 0;

/** A copy that cannot share anything with the original, to compare against later. */
const snapshot = (state: GameState) => JSON.parse(JSON.stringify(state)) as GameState;

/**
 * The host useForberedelse gives the runner, cut down to what B-020 is
 * about: bots decide from their own view, the move is applied, and every
 * applied move is saved (useGame's applyPrep).
 */
function prepHost(initial: GameState) {
  const ref = { current: initial };
  const acted: number[] = [];
  const saved: GameState[] = [];
  const bots = initial.players.filter((p) => p.isBot).map((p) => p.id);
  const host: BotRunnerHost = {
    waiting: () => {
      const round = ref.current.förberedelse;
      if (ref.current.phase !== 'förberedelserundan' || !round) return [];
      return bots.filter((id) => !round.klar[id]);
    },
    blocked: () => false,
    act: (bot) => {
      acted.push(bot);
      const move = decideFörberedelseMove(prepViewFor(ref.current, bot), 2, zero);
      ref.current = applyPrepMove(ref.current, bot, move).state;
      saved.push(ref.current);
      return { laidOnHuman: false, woke: [] };
    },
  };
  return { host, ref, acted, saved };
}

/** A round some way in: Bot 1 has already acted once, and the game was saved there. */
function savedMidRound(): GameState {
  const start = newGame(NAMES, 20261229);
  const move = decideFörberedelseMove(prepViewFor(start, 1), 2, zero);
  return applyPrepMove(start, 1, move).state;
}

/** A game in play, saved with Bot 1 in turn. */
function savedInPlay(turn = 1): GameState {
  return { ...createGame({ playerNames: NAMES, seed: 7 }), turn };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('tableShowing: which screens let the game run (B-020.1)', () => {
  it('is false on the start screen', () => {
    expect(tableShowing('start')).toBe(false);
  });

  it('is true while the game table shows: förberedelserundan, its end card, the table of play', () => {
    expect(tableShowing('playing')).toBe(true);
  });
});

describe('förberedelserundan behind the start screen (startPrepBots, B-020.1)', () => {
  it('a new visitor: no bot acts and nothing is saved while the start screen shows', () => {
    const { host, acted, saved } = prepHost(newGame(NAMES, 42));
    const runner = startPrepBots(tableShowing('start'), newGame(NAMES, 42), host, { rand: zero, fast: false });
    vi.advanceTimersByTime(TEN_MINUTES);
    runner?.stop();

    expect(runner).toBeNull();
    expect(acted).toEqual([]);
    expect(saved).toEqual([]);
  });

  it('a returning player: a game saved during förberedelserundan stays exactly as saved', () => {
    const game = savedMidRound();
    const before = snapshot(game);
    const { host, ref, acted, saved } = prepHost(game);
    const runner = startPrepBots(tableShowing('start'), game, host, { rand: zero, fast: false });
    vi.advanceTimersByTime(TEN_MINUTES);
    runner?.stop();

    expect(acted).toEqual([]);
    expect(saved).toEqual([]);
    expect(ref.current).toBe(game);
    expect(snapshot(ref.current)).toEqual(before);
  });

  it('"Hoppa över animationer" does not wake them either', () => {
    const game = savedMidRound();
    const { host, acted } = prepHost(game);
    const runner = startPrepBots(tableShowing('start'), game, host, { rand: zero, fast: true });
    vi.advanceTimersByTime(TEN_MINUTES);
    runner?.stop();

    expect(acted).toEqual([]);
  });

  it('"Fortsätt": the bots start only then, with their first-action delays (Q-30)', () => {
    const game = savedMidRound();
    const { host, acted, saved } = prepHost(game);
    const runner = startPrepBots(tableShowing('playing'), game, host, { rand: zero, fast: false });

    expect(runner).not.toBeNull();
    vi.advanceTimersByTime(PACE.first[0] - 1);
    expect(acted).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(acted).toEqual([1]);
    expect(saved).toHaveLength(1);
    runner?.stop();
  });

  it('"Spela": a new game\'s bots start on the table, with the same first-action delays', () => {
    const game = newGame(NAMES, 42);
    const { host, acted } = prepHost(game);
    const runner = startPrepBots(tableShowing('playing'), game, host, { rand: zero, fast: false });

    vi.advanceTimersByTime(PACE.first[0] - 1);
    expect(acted).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(acted).toEqual([1]);
    // Bot 2's first slot, held back by the gap after Bot 1's action.
    const bot2 = Math.max(PACE.first[1], PACE.first[0] + PACE.gap);
    vi.advanceTimersByTime(bot2 - PACE.first[0] - 1);
    expect(acted).toEqual([1]);
    vi.advanceTimersByTime(1);
    expect(acted).toEqual([1, 2]);
    runner?.stop();
  });

  it('returning to the start screen stops them: once the effect stops the runner, no bot acts again', () => {
    const game = newGame(NAMES, 42);
    const { host, acted, ref } = prepHost(game);
    const runner = startPrepBots(tableShowing('playing'), game, host, { rand: zero, fast: false });
    vi.advanceTimersByTime(PACE.first[0]);
    expect(acted).toEqual([1]);
    const left = ref.current;

    runner?.stop();
    vi.advanceTimersByTime(TEN_MINUTES);

    expect(acted).toEqual([1]);
    expect(ref.current).toBe(left);
  });
});

describe('the table of play behind the start screen (scheduleBotTurn, B-020.1)', () => {
  const input = (state: GameState, active: boolean) => ({
    active,
    state,
    lastEvents: [],
    skip: false,
    prepEndShowing: false,
  });

  it('a game saved with a bot in turn stays as saved while the start screen shows', () => {
    const move = vi.fn();
    const cancel = scheduleBotTurn(input(savedInPlay(), tableShowing('start')), move);
    vi.advanceTimersByTime(TEN_MINUTES);
    cancel();

    expect(move).not.toHaveBeenCalled();
  });

  it('nor with animations skipped', () => {
    const move = vi.fn();
    const cancel = scheduleBotTurn({ ...input(savedInPlay(), tableShowing('start')), skip: true }, move);
    vi.advanceTimersByTime(TEN_MINUTES);
    cancel();

    expect(move).not.toHaveBeenCalled();
  });

  it('on the table, the bot in turn moves after the normal delay, as before', () => {
    const move = vi.fn();
    scheduleBotTurn(input(savedInPlay(), tableShowing('playing')), move);
    vi.advanceTimersByTime(NORMAL_DELAY - 1);
    expect(move).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(move).toHaveBeenCalledTimes(1);
  });

  it('returning to the start screen cancels a bot move not yet made', () => {
    const move = vi.fn();
    const cancel = scheduleBotTurn(input(savedInPlay(), tableShowing('playing')), move);
    vi.advanceTimersByTime(NORMAL_DELAY / 2);
    cancel();
    vi.advanceTimersByTime(TEN_MINUTES);

    expect(move).not.toHaveBeenCalled();
  });

  it('the human in turn: no bot moves, on any screen', () => {
    const move = vi.fn();
    scheduleBotTurn(input(savedInPlay(0), tableShowing('playing')), move);
    scheduleBotTurn(input(savedInPlay(0), tableShowing('start')), move);
    vi.advanceTimersByTime(TEN_MINUTES);

    expect(move).not.toHaveBeenCalled();
  });
});
