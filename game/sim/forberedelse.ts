/**
 * S-016.0: how förberedelserundan changes the game, measured by bot-vs-bot
 * games.
 *
 * Run from game/:
 *
 *   npx vite-node sim/forberedelse.ts                 # 4000 games per scenario, seed 20261224
 *   npx vite-node sim/forberedelse.ts -- 20000 42     # games per scenario, base seed
 *   npx vite-node sim/forberedelse.ts -- 20000 42 C,D # only scenarios whose names start with C or D
 *   npx vite-node sim/forberedelse.ts -- 10000 20261224 EF # the decided procedure, F-1
 *
 * The engine has no förberedelserundan yet, so this script models it itself,
 * on top of a dealt GameState, and then plays the game out with the existing
 * engine and bots, unchanged. Nothing here is game code: it is a measuring
 * instrument for docs/design/S-016.0-forberedelserundan.md.
 *
 * The engine keeps öppna bordskort as one flat list. Förberedelserundan needs
 * to know which cards lie on which of a player's three platser (Q-8: a card may
 * only be laid on a plats of the same rank), so this script keeps the platser
 * itself and flattens them into öppnaBordskort when play starts.
 *
 * Strategies read a FörberedelseView: the player's own hand and platser, the
 * opponents' platser and hand counts, and the size of dragstapeln. That is
 * exactly what a player at the table can see, so the strategies obey the
 * spirit of ADR 0002 even though the engine has no such view yet.
 *
 * Two procedures are modelled. 'rundor' is the round-based procedure the design
 * note first recommended; every published number except the EF scenarios was
 * measured with it. 'F-1' is the procedure the product owner decided: seat 0
 * (the human) acts freely and says Klar, every bot acts once, and if a bot
 * laid a card on seat 0, seat 0 answers once.
 */
import { BotLevel, decideMove } from '../src/bots/bot';
import { Card, cardId, isSpecialkort, value } from '../src/engine/cards';
import { applyMove } from '../src/engine/moves';
import { Rng, seededRng } from '../src/engine/random';
import { GameState, PlayerId, createGame, gameIsOver, skitgubbe, startingPlayer } from '../src/engine/state';
import { toPlayerView } from '../src/engine/view';

/** The one piece of Node this script uses; declared here so no @types/node is needed. */
declare const process: { argv: string[] };

// ---------------------------------------------------------------------------
// The förberedelserundan model
// ---------------------------------------------------------------------------

/** One plats: one or more öppna bordskort of one rank, over a dolt bordskort. */
type Plats = Card[];

type Table = {
  state: GameState;
  /** platser[playerId] is that player's three platser. */
  platser: Plats[][];
};

type FörberedelseView = {
  me: PlayerId;
  hand: Card[];
  platser: Plats[];
  opponents: { id: PlayerId; handCount: number; platser: Plats[] }[];
  dragstapelnCount: number;
};

type FörberedelseAction =
  /** Swap a hand card with the single card on one of your own platser. */
  | { type: 'byt'; card: Card; plats: number }
  /** Take cards from one of your own platser up into your hand. */
  | { type: 'ta-upp'; plats: number; count: number }
  /** Lay a hand card on an opponent's plats of the same rank, then draw up to 3. */
  | { type: 'lägg-på'; card: Card; target: PlayerId; plats: number };

type RuleVariant = {
  /** May a player take every card off a plats, leaving its dolt bordskort bare? (F-2 decided: no.) */
  emptyPlatserAllowed: boolean;
  /** Is the starting player decided on the hands after förberedelserundan (true) or as dealt? */
  startAfterFörberedelse: boolean;
};

const RULES: RuleVariant = { emptyPlatserAllowed: false, startAfterFörberedelse: true };

function förberedelseView(table: Table, me: PlayerId): FörberedelseView {
  const p = table.state.players[me];
  return {
    me,
    hand: [...p.hand],
    platser: table.platser[me].map((pl) => [...pl]),
    opponents: table.state.players
      .filter((o) => o.id !== me)
      .map((o) => ({ id: o.id, handCount: o.hand.length, platser: table.platser[o.id].map((pl) => [...pl]) })),
    dragstapelnCount: table.state.dragstapeln.length,
  };
}

function removeCard(cards: Card[], card: Card): Card[] {
  const id = cardId(card);
  const i = cards.findIndex((c) => cardId(c) === id);
  if (i < 0) throw new Error(`card ${id} not there`);
  return [...cards.slice(0, i), ...cards.slice(i + 1)];
}

type FörberedelseStats = {
  /** laid[from][to]: cards laid by one player on another's platser. */
  laid: number[][];
  actions: number;
  /** 'rundor': rounds in which anybody acted. 'F-1': steps (human, bots, answer) in which anybody acted. */
  rounds: number;
  /** 'F-1' only: seat 0 was laid on by a bot and got its one answer. */
  humanAnswered: boolean;
};

function applyFörberedelse(table: Table, me: PlayerId, action: FörberedelseAction, rules: RuleVariant, stats: FörberedelseStats): void {
  const player = table.state.players[me];
  const platser = table.platser[me];

  switch (action.type) {
    case 'byt': {
      const plats = platser[action.plats];
      if (plats.length !== 1) throw new Error('byt needs a plats with exactly one card');
      player.hand = removeCard(player.hand, action.card);
      player.hand.push(plats[0]);
      platser[action.plats] = [action.card];
      break;
    }
    case 'ta-upp': {
      const plats = platser[action.plats];
      const max = rules.emptyPlatserAllowed ? plats.length : plats.length - 1;
      if (action.count < 1 || action.count > max) throw new Error('ta-upp: illegal count');
      player.hand.push(...plats.splice(plats.length - action.count, action.count));
      break;
    }
    case 'lägg-på': {
      if (action.target === me) throw new Error('lägg-på needs an opponent');
      const plats = table.platser[action.target][action.plats];
      if (plats.length === 0 || plats[0].rank !== action.card.rank) throw new Error('lägg-på: Q-8 same rank only');
      player.hand = removeCard(player.hand, action.card);
      plats.push(action.card);
      // Draw back up, but never past 3 from dragstapeln.
      while (player.hand.length < 3 && table.state.dragstapeln.length > 0) {
        player.hand.push(table.state.dragstapeln.pop()!);
      }
      stats.laid[me][action.target]++;
      break;
    }
  }
  stats.actions++;
}

// ---------------------------------------------------------------------------
// Strategies in förberedelserundan
// ---------------------------------------------------------------------------

type Arrange = 'none' | 'best' | 'worst' | 'takeAll';
type LäggStil = 'never' | 'sloppy' | 'low' | 'tactical' | 'any';

type FörberedelsePolicy = {
  arrange: Arrange;
  lägg: LäggStil;
  /** Take up the extra cards an opponent laid on your platser, leaving one. */
  takeExtras: boolean;
  /** Chance, decided once per game, that the player does not arrange at all. */
  skipArrangeChance: number;
  /** At most this many cards laid on seat 0 (the human) per game. */
  maxOnHuman: number;
};

const NONE: FörberedelsePolicy = { arrange: 'none', lägg: 'never', takeExtras: false, skipArrangeChance: 0, maxOnHuman: 0 };
const BEST: FörberedelsePolicy = { ...NONE, arrange: 'best' };

/** The per-level policies in the design note, section 2 (approved as Q-24). */
const LEVEL_POLICY: Record<BotLevel, FörberedelsePolicy> = {
  1: { arrange: 'best', lägg: 'sloppy', takeExtras: false, skipArrangeChance: 0.25, maxOnHuman: 1 },
  2: { arrange: 'best', lägg: 'low', takeExtras: true, skipArrangeChance: 0, maxOnHuman: 1 },
  3: { arrange: 'best', lägg: 'low', takeExtras: true, skipArrangeChance: 0, maxOnHuman: 1 },
  4: { arrange: 'best', lägg: 'tactical', takeExtras: true, skipArrangeChance: 0, maxOnHuman: 2 },
  5: { arrange: 'best', lägg: 'tactical', takeExtras: true, skipArrangeChance: 0, maxOnHuman: 2 },
};

type Memo = {
  skipArrange: boolean;
  /** Cards this player has already decided about laying on someone (sloppy level 1 decides once). */
  considered: Set<string>;
  onHuman: number;
};

const LOW_MAX = value('9');

/** Is this card one the player is willing to give away? */
function willLay(style: LäggStil, card: Card, rng: Rng, memo: Memo): boolean {
  switch (style) {
    case 'never':
      return false;
    case 'any':
      return true;
    case 'sloppy': {
      // Level 1 notices a match half the time, and does not stop to ask
      // whether the card was worth keeping: it will hand over an ace or a 2.
      const key = cardId(card);
      if (memo.considered.has(key)) return false;
      memo.considered.add(key);
      return rng() < 0.5;
    }
    case 'low':
    case 'tactical':
      return value(card.rank) <= LOW_MAX;
  }
}

/** Is this plats one the player is willing to lay on? */
function willLayOn(style: LäggStil, target: Plats): boolean {
  // Never give anyone three cards on one plats: three of a rank is one card
  // short of fyra lika.
  return style !== 'tactical' || target.length < 2;
}

function nextAction(view: FörberedelseView, policy: FörberedelsePolicy, rules: RuleVariant, rng: Rng, memo: Memo): FörberedelseAction | null {
  // 1. Answer what was laid on me.
  if (policy.takeExtras) {
    for (let i = 0; i < view.platser.length; i++) {
      const plats = view.platser[i];
      if (plats.length > 1 && !isSpecialkort(plats[0].rank)) return { type: 'ta-upp', plats: i, count: plats.length - 1 };
    }
  }

  // 2. Arrange my own cards.
  if (!memo.skipArrange) {
    if (policy.arrange === 'takeAll' && rules.emptyPlatserAllowed) {
      for (let i = 0; i < view.platser.length; i++) {
        if (view.platser[i].length > 0) return { type: 'ta-upp', plats: i, count: view.platser[i].length };
      }
    }
    if (policy.arrange === 'best' || policy.arrange === 'worst') {
      const sign = policy.arrange === 'best' ? 1 : -1;
      const singles = view.platser
        .map((plats, i) => ({ plats, i }))
        .filter(({ plats }) => plats.length === 1)
        .sort((a, b) => sign * (value(a.plats[0].rank) - value(b.plats[0].rank)));
      const hand = [...view.hand].sort((a, b) => sign * (value(b.rank) - value(a.rank)));
      if (singles.length > 0 && hand.length > 0) {
        const weakest = singles[0];
        const strongest = hand[0];
        if (sign * (value(strongest.rank) - value(weakest.plats[0].rank)) > 0) {
          return { type: 'byt', card: strongest, plats: weakest.i };
        }
      }
    }
  }

  // 3. Lay a card on an opponent: the lowest card that matches somewhere, on
  // a target picked at random among the matches, so no seat is favoured.
  if (policy.lägg !== 'never') {
    const hand = [...view.hand].sort((a, b) => value(a.rank) - value(b.rank));
    for (const card of hand) {
      const targets: { id: PlayerId; plats: number }[] = [];
      for (const opp of view.opponents) {
        if (opp.id === 0 && memo.onHuman >= policy.maxOnHuman) continue;
        opp.platser.forEach((plats, i) => {
          if (plats.length > 0 && plats[0].rank === card.rank && willLayOn(policy.lägg, plats)) {
            targets.push({ id: opp.id, plats: i });
          }
        });
      }
      if (targets.length === 0 || !willLay(policy.lägg, card, rng, memo)) continue;
      const target = targets[Math.floor(rng() * targets.length)];
      if (target.id === 0) memo.onHuman++;
      return { type: 'lägg-på', card, target: target.id, plats: target.plats };
    }
  }

  return null;
}

const MAX_ROUNDS = 4;
const MAX_ACTIONS_PER_TURN = 12;

type Procedure = 'rundor' | 'F-1';

/** One player's turn: act until the strategy has nothing left to do. Returns whether anything happened. */
function turn(table: Table, seat: PlayerId, policy: FörberedelsePolicy, rules: RuleVariant, rng: Rng, memo: Memo, stats: FörberedelseStats): boolean {
  let acted = false;
  for (let k = 0; k < MAX_ACTIONS_PER_TURN; k++) {
    const action = nextAction(förberedelseView(table, seat), policy, rules, rng, memo);
    if (!action) break;
    applyFörberedelse(table, seat, action, rules, stats);
    acted = true;
  }
  return acted;
}

function laidOnSeat0(stats: FörberedelseStats): number {
  return stats.laid.reduce((sum, row) => sum + row[0], 0);
}

/**
 * Förberedelserundan, by one of two procedures.
 *
 * 'rundor', the design note's first recommendation (superseded by F-1): rounds
 * around the table, each player acting as long as they like on their turn,
 * until a whole round passes with nobody doing anything, or MAX_ROUNDS have
 * been played.
 *
 * 'F-1', decided by the product owner (Q-15): seat 0, the human, acts and says
 * Klar; every bot then acts once, in seat order; if any bot laid a card on
 * seat 0, seat 0 answers once. Nobody acts after that.
 */
function förbered(table: Table, policies: FörberedelsePolicy[], rules: RuleVariant, rng: Rng, procedure: Procedure): FörberedelseStats {
  const n = table.state.players.length;
  const stats: FörberedelseStats = { laid: Array.from({ length: n }, () => Array(n).fill(0)), actions: 0, rounds: 0, humanAnswered: false };
  const memos: Memo[] = policies.map((p) => ({ skipArrange: rng() < p.skipArrangeChance, considered: new Set(), onHuman: 0 }));
  const act = (seat: PlayerId) => turn(table, seat, policies[seat], rules, rng, memos[seat], stats);

  if (procedure === 'F-1') {
    if (act(0)) stats.rounds++;
    const before = laidOnSeat0(stats);
    let botsActed = false;
    for (let seat = 1; seat < n; seat++) botsActed = act(seat) || botsActed;
    if (botsActed) stats.rounds++;
    if (laidOnSeat0(stats) > before) {
      stats.humanAnswered = true;
      if (act(0)) stats.rounds++;
    }
    return stats;
  }

  for (let round = 0; round < MAX_ROUNDS; round++) {
    let acted = false;
    for (let seat = 0; seat < n; seat++) acted = act(seat) || acted;
    if (!acted) break;
    stats.rounds = round + 1;
  }
  return stats;
}

// ---------------------------------------------------------------------------
// Playing a game
// ---------------------------------------------------------------------------

type GameResult = {
  skitgubbe: PlayerId | null;
  firstOut: PlayerId | null;
  starter: PlayerId;
  moves: number;
  stalled: boolean;
  förberedelse: FörberedelseStats | null;
  dragstapelnAtStart: number;
};

/** A real game lasts a few hundred moves; one that reaches this is livelocked. */
const MAX_MOVES = 3000;

function totalCards(state: GameState): number {
  return (
    state.högen.length +
    state.dragstapeln.length +
    state.removed.length +
    state.players.reduce((s, p) => s + p.hand.length + p.öppnaBordskort.length + p.doldaBordskort.length, 0)
  );
}

function playGame(seed: number, levels: BotLevel[], policies: FörberedelsePolicy[] | null, rules: RuleVariant, procedure: Procedure): GameResult {
  let state = createGame({ playerNames: levels.map((_, i) => `P${i}`), seed });
  const förberedelseRng = seededRng(seed * 31 + 7);
  const playRng = seededRng(seed * 7919 + 1);

  let förberedelse: FörberedelseStats | null = null;
  if (policies) {
    const table: Table = { state, platser: state.players.map((p) => p.öppnaBordskort.map((c) => [c])) };
    förberedelse = förbered(table, policies, rules, förberedelseRng, procedure);
    for (const p of state.players) p.öppnaBordskort = table.platser[p.id].flat();
    if (rules.startAfterFörberedelse) state.turn = startingPlayer(state.players);
  }
  if (totalCards(state) !== 52) throw new Error(`seed ${seed}: förberedelserundan lost a card`);

  const starter = state.turn;
  const dragstapelnAtStart = state.dragstapeln.length;

  let moves = 0;
  while (!gameIsOver(state) && moves < MAX_MOVES) {
    const move = decideMove(toPlayerView(state, state.turn), levels[state.turn], playRng);
    state = applyMove(state, move).state;
    moves++;
  }
  if (totalCards(state) !== 52) throw new Error(`seed ${seed}: play lost a card`);

  return {
    skitgubbe: skitgubbe(state),
    firstOut: state.finishOrder[0] ?? null,
    starter,
    moves,
    stalled: !gameIsOver(state),
    förberedelse,
    dragstapelnAtStart,
  };
}

// ---------------------------------------------------------------------------
// Scenarios and reporting
// ---------------------------------------------------------------------------

type Scenario = {
  name: string;
  players: number;
  /** Seat levels for game i. */
  levels: (i: number) => BotLevel[];
  /** Seat policies for game i, or null for no förberedelserundan at all. */
  policies: (i: number) => FörberedelsePolicy[] | null;
  /** The seat whose skitgubbe rate is the point of the scenario, if any. */
  focal?: (i: number) => PlayerId;
  rules?: RuleVariant;
  /** Defaults to 'rundor', the procedure every published number before the EF scenarios used. */
  procedure?: Procedure;
};

function rotate<T>(items: T[], by: number): T[] {
  const k = ((by % items.length) + items.length) % items.length;
  return [...items.slice(items.length - k), ...items.slice(0, items.length - k)];
}

const LEVELS: BotLevel[] = [1, 2, 3, 4, 5];

function same<T>(n: number, x: T): T[] {
  return Array.from({ length: n }, () => x);
}

function focalTable(players: number, level: BotLevel, focal: FörberedelsePolicy, others: FörberedelsePolicy, name: string, rules?: RuleVariant): Scenario {
  return {
    name,
    players,
    levels: () => same(players, level),
    policies: (i) => {
      const seat = i % players;
      return Array.from({ length: players }, (_, s) => (s === seat ? focal : others));
    },
    focal: (i) => i % players,
    rules,
  };
}

const SCENARIOS: Scenario[] = [
  // A: homogeneous four-player tables, the size of the largest table in the UI.
  ...LEVELS.flatMap((level): Scenario[] => [
    { name: `A${level}-none   4p L${level}, no förberedelserunda`, players: 4, levels: () => same(4, level), policies: () => null },
    { name: `A${level}-förb   4p L${level}, level policy for all`, players: 4, levels: () => same(4, level), policies: () => same(4, LEVEL_POLICY[level]) },
  ]),
  // The starting rule. Same as A3-förb, but the dealt starter keeps the start.
  { name: 'A3-dealt 4p L3, level policy, start as dealt', players: 4, levels: () => same(4, 3), policies: () => same(4, LEVEL_POLICY[3]), rules: { ...RULES, startAfterFörberedelse: false } },
  // B: the ladder head to head, one bot of each level, seats rotated.
  { name: 'B-none   5p L1-L5, no förberedelserunda', players: 5, levels: (i) => rotate(LEVELS, i), policies: () => null },
  { name: 'B-förb   5p L1-L5, level policies', players: 5, levels: (i) => rotate(LEVELS, i), policies: (i) => rotate(LEVELS, i).map((l) => LEVEL_POLICY[l]) },
  { name: 'B-best   5p L1-L5, everyone arranges best, nobody lays', players: 5, levels: (i) => rotate(LEVELS, i), policies: () => same(5, BEST) },
  // C: one focal seat against three level 3 players who arrange best and do not lay.
  focalTable(4, 3, BEST, BEST, 'C-best    focal arranges best (control)'),
  focalTable(4, 3, NONE, BEST, 'C-none    focal keeps the deal'),
  focalTable(4, 3, { ...NONE, arrange: 'worst' }, BEST, 'C-worst   focal puts its worst cards out'),
  focalTable(4, 3, { ...BEST, lägg: 'low', maxOnHuman: 99 }, BEST, 'C-lowlay  focal arranges best, lays low cards'),
  focalTable(4, 3, { ...BEST, lägg: 'any', maxOnHuman: 99 }, BEST, 'C-anylay  focal arranges best, lays any match'),
  focalTable(4, 3, { ...NONE, arrange: 'takeAll' }, BEST, 'C-takeAll focal takes every öppet up (empty platser allowed)', { ...RULES, emptyPlatserAllowed: true }),
  // D: being laid on. Three players lay low cards on anyone; the focal seat keeps or takes up.
  focalTable(4, 3, BEST, { ...BEST, lägg: 'low', maxOnHuman: 99 }, 'D-keep    others lay low; focal keeps what is laid on it'),
  focalTable(4, 3, { ...BEST, takeExtras: true }, { ...BEST, lägg: 'low', maxOnHuman: 99 }, 'D-take    others lay low; focal takes extras up'),
  // E: a stand-in for a new human in seat 0 (level 2 play, arranges best, never
  // lays, keeps whatever is laid on it) against three bots of one level, with
  // the bots' proposed policy, and with the same policy minus laying on seat 0.
  ...([2, 4] as BotLevel[]).flatMap((level): Scenario[] => [
    {
      name: `E${level}-lay   human stand-in vs 3×L${level}, bots lay on it (cap ${LEVEL_POLICY[level].maxOnHuman} each)`,
      players: 4,
      levels: () => [2, level, level, level],
      policies: () => [BEST, LEVEL_POLICY[level], LEVEL_POLICY[level], LEVEL_POLICY[level]],
      focal: () => 0,
    },
    {
      name: `E${level}-spare human stand-in vs 3×L${level}, bots never lay on it`,
      players: 4,
      levels: () => [2, level, level, level],
      policies: () => [BEST, ...same(3, { ...LEVEL_POLICY[level], maxOnHuman: 0 })],
      focal: () => 0,
    },
    {
      name: `E${level}-take  human stand-in takes extras up, bots lay on it`,
      players: 4,
      levels: () => [2, level, level, level],
      policies: () => [{ ...BEST, takeExtras: true }, LEVEL_POLICY[level], LEVEL_POLICY[level], LEVEL_POLICY[level]],
      focal: () => 0,
    },
  ]),
  // EF: the E scenarios again, under the procedure the product owner decided (F-1, Q-15).
  ...([2, 4] as BotLevel[]).flatMap((level): Scenario[] => [
    {
      name: `EF${level}-lay   F-1: human stand-in vs 3×L${level}, bots lay on it (cap ${LEVEL_POLICY[level].maxOnHuman} each)`,
      players: 4,
      levels: () => [2, level, level, level],
      policies: () => [BEST, LEVEL_POLICY[level], LEVEL_POLICY[level], LEVEL_POLICY[level]],
      focal: () => 0,
      procedure: 'F-1',
    },
    {
      name: `EF${level}-spare F-1: human stand-in vs 3×L${level}, bots never lay on it`,
      players: 4,
      levels: () => [2, level, level, level],
      policies: () => [BEST, ...same(3, { ...LEVEL_POLICY[level], maxOnHuman: 0 })],
      focal: () => 0,
      procedure: 'F-1',
    },
    {
      name: `EF${level}-take  F-1: human stand-in takes extras up, bots lay on it`,
      players: 4,
      levels: () => [2, level, level, level],
      policies: () => [{ ...BEST, takeExtras: true }, LEVEL_POLICY[level], LEVEL_POLICY[level], LEVEL_POLICY[level]],
      focal: () => 0,
      procedure: 'F-1',
    },
  ]),
];

type Tally = { n: number; k: number };
const tally = (): Tally => ({ n: 0, k: 0 });

function pct(t: Tally): string {
  if (t.n === 0) return '   -  ';
  const p = t.k / t.n;
  const half = 1.96 * Math.sqrt((p * (1 - p)) / t.n);
  return `${(100 * p).toFixed(1).padStart(5)}% ±${(100 * half).toFixed(1)}`;
}

function quantile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

function runScenario(sc: Scenario, games: number, baseSeed: number): void {
  const rules = sc.rules ?? RULES;
  const sgByLevel = new Map<BotLevel, Tally>();
  const firstByLevel = new Map<BotLevel, Tally>();
  const starterSg = tally();
  const focalSg = tally();
  const receivedSg = tally();
  const notReceivedSg = tally();
  const humanReceives = tally();
  const moves: number[] = [];
  let stalls = 0;
  let laid = 0;
  let rounds = 0;
  let humanAnswered = 0;
  let dragstapeln = 0;

  for (let i = 0; i < games; i++) {
    const seed = baseSeed + i;
    const levels = sc.levels(i);
    const r = playGame(seed, levels, sc.policies(i), rules, sc.procedure ?? 'rundor');
    if (r.stalled) {
      stalls++;
      continue;
    }
    moves.push(r.moves);
    dragstapeln += r.dragstapelnAtStart;

    for (let seat = 0; seat < sc.players; seat++) {
      const level = levels[seat];
      if (!sgByLevel.has(level)) {
        sgByLevel.set(level, tally());
        firstByLevel.set(level, tally());
      }
      const sg = sgByLevel.get(level)!;
      sg.n++;
      if (r.skitgubbe === seat) sg.k++;
      const fo = firstByLevel.get(level)!;
      fo.n++;
      if (r.firstOut === seat) fo.k++;
    }
    starterSg.n++;
    if (r.skitgubbe === r.starter) starterSg.k++;
    if (sc.focal) {
      focalSg.n++;
      if (r.skitgubbe === sc.focal(i)) focalSg.k++;
    }
    if (r.förberedelse) {
      rounds += r.förberedelse.rounds;
      if (r.förberedelse.humanAnswered) humanAnswered++;
      for (let to = 0; to < sc.players; to++) {
        let got = 0;
        for (let from = 0; from < sc.players; from++) got += r.förberedelse.laid[from][to];
        laid += got;
        const t = got > 0 ? receivedSg : notReceivedSg;
        t.n++;
        if (r.skitgubbe === to) t.k++;
        if (to === 0) {
          humanReceives.n++;
          if (got > 0) humanReceives.k++;
        }
      }
    }
  }

  const done = moves.length;
  const mean = moves.reduce((a, b) => a + b, 0) / Math.max(1, done);
  console.log(`\n${sc.name}`);
  console.log(`  games ${games}, stalled ${stalls}, fair share ${(100 / sc.players).toFixed(1)}%`);
  console.log(`  moves: mean ${mean.toFixed(1)}, median ${quantile(moves, 0.5)}, p90 ${quantile(moves, 0.9)}, max ${quantile(moves, 1)}; dragstapeln at first move ${(dragstapeln / Math.max(1, done)).toFixed(1)}`);
  console.log(`  starter is skitgubbe   ${pct(starterSg)}`);
  if (sgByLevel.size > 1) {
    for (const level of [...sgByLevel.keys()].sort()) {
      console.log(`  L${level}: skitgubbe ${pct(sgByLevel.get(level)!)}   first out ${pct(firstByLevel.get(level)!)}`);
    }
  }
  if (sc.focal) console.log(`  focal seat is skitgubbe ${pct(focalSg)}`);
  if (receivedSg.n > 0) {
    const unit = sc.procedure === 'F-1' ? 'steps' : 'rounds';
    console.log(`  per game: ${(laid / done).toFixed(2)} cards laid on opponents, ${(rounds / done).toFixed(2)} ${unit} with action`);
    if (sc.procedure === 'F-1') console.log(`  seat 0 answered (F-1) in ${((100 * humanAnswered) / done).toFixed(1)}% of games`);
    console.log(`  seat 0 (the human's seat) is laid on in ${pct(humanReceives)} of games`);
    console.log(`  skitgubbe if laid on ${pct(receivedSg)}, if not ${pct(notReceivedSg)}`);
  }
}

const games = Number(process.argv[2] ?? 4000);
const baseSeed = Number(process.argv[3] ?? 20261224);
const only = process.argv[4]?.split(',');

console.log(`förberedelserundan simulation: ${games} games per scenario, base seed ${baseSeed}`);
console.log('Percentages are given with a 95% confidence half-width (normal approximation).');
for (const sc of SCENARIOS) {
  if (only && !only.some((prefix) => sc.name.startsWith(prefix))) continue;
  runScenario(sc, games, baseSeed);
}
