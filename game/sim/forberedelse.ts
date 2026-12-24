/**
 * S-016.0: how förberedelserundan changes the game, measured by bot-vs-bot
 * games.
 *
 * Run from game/:
 *
 *   npx vite-node sim/forberedelse.ts                 # 4000 games per scenario, seed 20261224
 *   npx vite-node sim/forberedelse.ts -- 20000 42     # games per scenario, base seed
 *   npx vite-node sim/forberedelse.ts -- 20000 42 C,D # only scenarios whose names start with C or D
 *
 * The engine has no preparation API yet, so this script models
 * förberedelserundan itself, on top of a dealt GameState, and then plays the
 * game out with the existing engine and bots, unchanged. Nothing here is game
 * code: it is a measuring instrument for docs/design/S-016.0-forberedelserundan.md.
 *
 * The engine keeps öppna bordskort as one flat list. Preparation needs to know
 * which cards lie on which of the three places (Q-8: a card may only be laid on
 * a place of the same rank), so this script keeps the places itself and
 * flattens them into öppnaBordskort when play starts.
 *
 * Preparation strategies read a PrepView: the player's own hand and places,
 * the opponents' places and hand counts, and the size of dragstapeln. That is
 * exactly what a player at the table can see, so the strategies obey the
 * spirit of ADR 0002 even though the engine has no such view yet.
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
// The preparation model
// ---------------------------------------------------------------------------

type Place = Card[];

type Table = {
  state: GameState;
  /** places[playerId] is that player's three places, each a stack of one rank. */
  places: Place[][];
};

type PrepView = {
  me: PlayerId;
  hand: Card[];
  places: Place[];
  opponents: { id: PlayerId; handCount: number; places: Place[] }[];
  dragstapelnCount: number;
};

type PrepAction =
  /** Swap a hand card with the single card on one of your own places. */
  | { type: 'byt'; card: Card; place: number }
  /** Take cards from one of your own places up into your hand. */
  | { type: 'ta-upp'; place: number; count: number }
  /** Lay a hand card on an opponent's place of the same rank, then draw up to 3. */
  | { type: 'lägg-på'; card: Card; target: PlayerId; place: number };

type RuleVariant = {
  /** May a player take every card off a place, leaving its dolt bordskort bare? */
  emptyPlacesAllowed: boolean;
  /** Is the starting player decided on the hands after preparation (true) or as dealt? */
  startAfterPrep: boolean;
};

const RULES: RuleVariant = { emptyPlacesAllowed: false, startAfterPrep: true };

function prepView(table: Table, me: PlayerId): PrepView {
  const p = table.state.players[me];
  return {
    me,
    hand: [...p.hand],
    places: table.places[me].map((pl) => [...pl]),
    opponents: table.state.players
      .filter((o) => o.id !== me)
      .map((o) => ({ id: o.id, handCount: o.hand.length, places: table.places[o.id].map((pl) => [...pl]) })),
    dragstapelnCount: table.state.dragstapeln.length,
  };
}

function removeCard(cards: Card[], card: Card): Card[] {
  const id = cardId(card);
  const i = cards.findIndex((c) => cardId(c) === id);
  if (i < 0) throw new Error(`card ${id} not there`);
  return [...cards.slice(0, i), ...cards.slice(i + 1)];
}

type PrepStats = {
  /** placements[from][to] */
  placements: number[][];
  actions: number;
  rounds: number;
};

function applyPrep(table: Table, me: PlayerId, action: PrepAction, rules: RuleVariant, stats: PrepStats): void {
  const player = table.state.players[me];
  const places = table.places[me];

  switch (action.type) {
    case 'byt': {
      const place = places[action.place];
      if (place.length !== 1) throw new Error('byt needs a place with exactly one card');
      player.hand = removeCard(player.hand, action.card);
      player.hand.push(place[0]);
      places[action.place] = [action.card];
      break;
    }
    case 'ta-upp': {
      const place = places[action.place];
      const max = rules.emptyPlacesAllowed ? place.length : place.length - 1;
      if (action.count < 1 || action.count > max) throw new Error('ta-upp: illegal count');
      player.hand.push(...place.splice(place.length - action.count, action.count));
      break;
    }
    case 'lägg-på': {
      if (action.target === me) throw new Error('lägg-på needs an opponent');
      const place = table.places[action.target][action.place];
      if (place.length === 0 || place[0].rank !== action.card.rank) throw new Error('lägg-på: Q-8 same rank only');
      player.hand = removeCard(player.hand, action.card);
      place.push(action.card);
      // Draw back up, but never past 3 from dragstapeln.
      while (player.hand.length < 3 && table.state.dragstapeln.length > 0) {
        player.hand.push(table.state.dragstapeln.pop()!);
      }
      stats.placements[me][action.target]++;
      break;
    }
  }
  stats.actions++;
}

// ---------------------------------------------------------------------------
// Preparation strategies
// ---------------------------------------------------------------------------

type Arrange = 'none' | 'best' | 'worst' | 'takeAll';
type PlaceStyle = 'never' | 'sloppy' | 'low' | 'tactical' | 'any';

type PrepPolicy = {
  arrange: Arrange;
  place: PlaceStyle;
  /** Take up the extra cards an opponent laid on your places, leaving one. */
  takeExtras: boolean;
  /** Chance, decided once per game, that the player does not arrange at all. */
  skipArrangeChance: number;
  /** At most this many cards laid on seat 0 (the human) per preparation. */
  maxOnHuman: number;
};

const NONE: PrepPolicy = { arrange: 'none', place: 'never', takeExtras: false, skipArrangeChance: 0, maxOnHuman: 0 };
const BEST: PrepPolicy = { ...NONE, arrange: 'best' };

/** The per-level policies proposed in the design note, section 2. */
const LEVEL_POLICY: Record<BotLevel, PrepPolicy> = {
  1: { arrange: 'best', place: 'sloppy', takeExtras: false, skipArrangeChance: 0.25, maxOnHuman: 1 },
  2: { arrange: 'best', place: 'low', takeExtras: true, skipArrangeChance: 0, maxOnHuman: 1 },
  3: { arrange: 'best', place: 'low', takeExtras: true, skipArrangeChance: 0, maxOnHuman: 1 },
  4: { arrange: 'best', place: 'tactical', takeExtras: true, skipArrangeChance: 0, maxOnHuman: 2 },
  5: { arrange: 'best', place: 'tactical', takeExtras: true, skipArrangeChance: 0, maxOnHuman: 2 },
};

type Memo = {
  skipArrange: boolean;
  /** Cards this player has already decided about laying on someone (sloppy level 1 decides once). */
  considered: Set<string>;
  onHuman: number;
};

const LOW_MAX = value('9');

/** Is this card one the player is willing to give away? */
function willLay(style: PlaceStyle, card: Card, rng: Rng, memo: Memo): boolean {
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

/** Is this place one the player is willing to lay on? */
function willLayOn(style: PlaceStyle, target: Place): boolean {
  // Never build anyone a stack of three: three of a rank on one place is one
  // card short of fyra lika.
  return style !== 'tactical' || target.length < 2;
}

function nextAction(view: PrepView, policy: PrepPolicy, rules: RuleVariant, rng: Rng, memo: Memo): PrepAction | null {
  // 1. Answer what was laid on me.
  if (policy.takeExtras) {
    for (let i = 0; i < view.places.length; i++) {
      const place = view.places[i];
      if (place.length > 1 && !isSpecialkort(place[0].rank)) return { type: 'ta-upp', place: i, count: place.length - 1 };
    }
  }

  // 2. Arrange my own cards.
  if (!memo.skipArrange) {
    if (policy.arrange === 'takeAll' && rules.emptyPlacesAllowed) {
      for (let i = 0; i < view.places.length; i++) {
        if (view.places[i].length > 0) return { type: 'ta-upp', place: i, count: view.places[i].length };
      }
    }
    if (policy.arrange === 'best' || policy.arrange === 'worst') {
      const sign = policy.arrange === 'best' ? 1 : -1;
      const singles = view.places
        .map((place, i) => ({ place, i }))
        .filter(({ place }) => place.length === 1)
        .sort((a, b) => sign * (value(a.place[0].rank) - value(b.place[0].rank)));
      const hand = [...view.hand].sort((a, b) => sign * (value(b.rank) - value(a.rank)));
      if (singles.length > 0 && hand.length > 0) {
        const weakest = singles[0];
        const strongest = hand[0];
        if (sign * (value(strongest.rank) - value(weakest.place[0].rank)) > 0) {
          return { type: 'byt', card: strongest, place: weakest.i };
        }
      }
    }
  }

  // 3. Lay a card on an opponent: the lowest card that matches somewhere, on
  // a target picked at random among the matches, so no seat is favoured.
  if (policy.place !== 'never') {
    const hand = [...view.hand].sort((a, b) => value(a.rank) - value(b.rank));
    for (const card of hand) {
      const targets: { id: PlayerId; place: number }[] = [];
      for (const opp of view.opponents) {
        if (opp.id === 0 && memo.onHuman >= policy.maxOnHuman) continue;
        opp.places.forEach((place, i) => {
          if (place.length > 0 && place[0].rank === card.rank && willLayOn(policy.place, place)) {
            targets.push({ id: opp.id, place: i });
          }
        });
      }
      if (targets.length === 0 || !willLay(policy.place, card, rng, memo)) continue;
      const target = targets[Math.floor(rng() * targets.length)];
      if (target.id === 0) memo.onHuman++;
      return { type: 'lägg-på', card, target: target.id, place: target.place };
    }
  }

  return null;
}

const MAX_ROUNDS = 4;
const MAX_ACTIONS_PER_TURN = 12;

/**
 * Förberedelserundan as proposed in the design note (Q-1): rounds around the
 * table, each player acting as long as they like on their turn, until a whole
 * round passes with nobody doing anything, or MAX_ROUNDS have been played.
 */
function prepare(table: Table, policies: PrepPolicy[], rules: RuleVariant, rng: Rng): PrepStats {
  const n = table.state.players.length;
  const stats: PrepStats = { placements: Array.from({ length: n }, () => Array(n).fill(0)), actions: 0, rounds: 0 };
  const memos: Memo[] = policies.map((p) => ({ skipArrange: rng() < p.skipArrangeChance, considered: new Set(), onHuman: 0 }));

  for (let round = 0; round < MAX_ROUNDS; round++) {
    let acted = false;
    for (let seat = 0; seat < n; seat++) {
      for (let k = 0; k < MAX_ACTIONS_PER_TURN; k++) {
        const action = nextAction(prepView(table, seat), policies[seat], rules, rng, memos[seat]);
        if (!action) break;
        applyPrep(table, seat, action, rules, stats);
        acted = true;
      }
    }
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
  prep: PrepStats | null;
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

function playGame(seed: number, levels: BotLevel[], policies: PrepPolicy[] | null, rules: RuleVariant): GameResult {
  let state = createGame({ playerNames: levels.map((_, i) => `P${i}`), seed });
  const prepRng = seededRng(seed * 31 + 7);
  const playRng = seededRng(seed * 7919 + 1);

  let prep: PrepStats | null = null;
  if (policies) {
    const table: Table = { state, places: state.players.map((p) => p.öppnaBordskort.map((c) => [c])) };
    prep = prepare(table, policies, rules, prepRng);
    for (const p of state.players) p.öppnaBordskort = table.places[p.id].flat();
    if (rules.startAfterPrep) state.turn = startingPlayer(state.players);
  }
  if (totalCards(state) !== 52) throw new Error(`seed ${seed}: preparation lost a card`);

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
    prep,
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
  policies: (i: number) => PrepPolicy[] | null;
  /** The seat whose skitgubbe rate is the point of the scenario, if any. */
  focal?: (i: number) => PlayerId;
  rules?: RuleVariant;
};

function rotate<T>(items: T[], by: number): T[] {
  const k = ((by % items.length) + items.length) % items.length;
  return [...items.slice(items.length - k), ...items.slice(0, items.length - k)];
}

const LEVELS: BotLevel[] = [1, 2, 3, 4, 5];

function same<T>(n: number, x: T): T[] {
  return Array.from({ length: n }, () => x);
}

function focalTable(players: number, level: BotLevel, focal: PrepPolicy, others: PrepPolicy, name: string, rules?: RuleVariant): Scenario {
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
    { name: `A${level}-prep   4p L${level}, level policy for all`, players: 4, levels: () => same(4, level), policies: () => same(4, LEVEL_POLICY[level]) },
  ]),
  // A0: the starting rule. Same as A3-prep, but the dealt starter keeps the start.
  { name: 'A3-dealt 4p L3, level policy, start as dealt', players: 4, levels: () => same(4, 3), policies: () => same(4, LEVEL_POLICY[3]), rules: { ...RULES, startAfterPrep: false } },
  // B: the ladder head to head, one bot of each level, seats rotated.
  { name: 'B-none   5p L1-L5, no förberedelserunda', players: 5, levels: (i) => rotate(LEVELS, i), policies: () => null },
  { name: 'B-prep   5p L1-L5, level policies', players: 5, levels: (i) => rotate(LEVELS, i), policies: (i) => rotate(LEVELS, i).map((l) => LEVEL_POLICY[l]) },
  { name: 'B-best   5p L1-L5, everyone arranges best, nobody lays', players: 5, levels: (i) => rotate(LEVELS, i), policies: () => same(5, BEST) },
  // C: one focal seat against three level 3 players who arrange best and do not lay.
  focalTable(4, 3, BEST, BEST, 'C-best    focal arranges best (control)'),
  focalTable(4, 3, NONE, BEST, 'C-none    focal keeps the deal'),
  focalTable(4, 3, { ...NONE, arrange: 'worst' }, BEST, 'C-worst   focal puts its worst cards out'),
  focalTable(4, 3, { ...BEST, place: 'low', maxOnHuman: 99 }, BEST, 'C-lowlay  focal arranges best, lays low cards'),
  focalTable(4, 3, { ...BEST, place: 'any', maxOnHuman: 99 }, BEST, 'C-anylay  focal arranges best, lays any match'),
  focalTable(4, 3, { ...NONE, arrange: 'takeAll' }, BEST, 'C-takeAll focal takes every öppet up (empty places allowed)', { ...RULES, emptyPlacesAllowed: true }),
  // D: being laid on. Three players lay low cards on anyone; the focal seat keeps or takes up.
  focalTable(4, 3, BEST, { ...BEST, place: 'low', maxOnHuman: 99 }, 'D-keep    others lay low; focal keeps stacks'),
  focalTable(4, 3, { ...BEST, takeExtras: true }, { ...BEST, place: 'low', maxOnHuman: 99 }, 'D-take    others lay low; focal takes extras up'),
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
  let placements = 0;
  let rounds = 0;
  let dragstapeln = 0;

  for (let i = 0; i < games; i++) {
    const seed = baseSeed + i;
    const levels = sc.levels(i);
    const r = playGame(seed, levels, sc.policies(i), rules);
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
    if (r.prep) {
      rounds += r.prep.rounds;
      for (let to = 0; to < sc.players; to++) {
        let got = 0;
        for (let from = 0; from < sc.players; from++) got += r.prep.placements[from][to];
        placements += got;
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
    console.log(`  per game: ${(placements / done).toFixed(2)} cards laid on opponents, ${(rounds / done).toFixed(2)} rounds with action`);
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
