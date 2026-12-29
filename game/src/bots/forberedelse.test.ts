import { describe, expect, expectTypeOf, it } from 'vitest';
import { Card, RANK_ORDER, Rank, SUITS, Suit, value } from '../engine/cards';
import {
  BOT_ACTIONS_PER_TURN,
  FörberedelseEvent,
  FörberedelseMove,
  applyFörberedelseMove,
  layCap,
} from '../engine/forberedelse';
import { Rng, seededRng } from '../engine/random';
import { GameState, Lay, PlayerId, TakenUp, createGame, platserOf } from '../engine/state';
import { OpponentView, PlayerView, toPlayerView } from '../engine/view';
import { förberedelseMovesForView } from '../engine/viewMoves';
import { BotLevel } from './bot';
import { MAX_LAYS_ON_BOTS, MAX_LAYS_ON_HUMAN, decideFörberedelseMove } from './forberedelse';

const c = (rank: Rank, suit: Suit = 'spades'): Card => ({ rank, suit });
const LEVELS: BotLevel[] = [1, 2, 3, 4, 5];
const SKILLED: BotLevel[] = [2, 3, 4, 5];

// ---------------------------------------------------------------------------
// Hand-written views
// ---------------------------------------------------------------------------

type Opp = { id: PlayerId; platser: Card[][]; isBot?: boolean; handCount?: number };

/**
 * A PlayerView in förberedelserundan, written by hand: exactly what the bot is
 * allowed to know. Opponents are bots unless they say otherwise.
 */
function fview(o: {
  me?: PlayerId;
  hand: Card[];
  platser: Card[][];
  opponents: Opp[];
  lays?: Lay[];
  takenUp?: TakenUp[];
  laysLeft?: number;
}): PlayerView {
  const me = o.me ?? 1;
  const opponents: OpponentView[] = o.opponents.map((opp) => ({
    id: opp.id,
    name: `P${opp.id}`,
    isBot: opp.isBot ?? true,
    handCount: opp.handCount ?? 3,
    öppnaBordskort: opp.platser.flat(),
    platser: opp.platser.map((öppna) => ({ öppna: [...öppna], harDoltBordskort: true })),
    doldaBordskortCount: 3,
    finished: false,
  }));
  return {
    phase: 'förberedelserundan',
    förberedelse: {
      klar: Array.from({ length: opponents.length + 1 }, () => false),
      lays: o.lays ?? [],
      takenUp: o.takenUp ?? [],
      laysLeft: o.laysLeft ?? 4 * (opponents.length + 1),
    },
    me,
    hand: [...o.hand],
    öppnaBordskort: o.platser.flat(),
    platser: o.platser.map((öppna) => ({ öppna: [...öppna], harDoltBordskort: true })),
    doldaBordskortCount: 3,
    activeZone: 'hand',
    opponents,
    högen: [],
    dragstapelnCount: 10,
    seddaKort: [],
    hasChansatThisTurn: false,
    isMyTurn: true,
  };
}

/** Own platser a bot has no reason to touch: a pair of 2s it keeps, and two 10s. */
const STRONG_OWN: Card[][] = [[c('2', 'hearts'), c('2', 'diamonds')], [c('10', 'hearts')], [c('10', 'diamonds')]];

const key = (m: FörberedelseMove): string =>
  m.type === 'klar'
    ? 'klar'
    : `${m.type}|${m.card.rank}-${m.card.suit}|${m.type === 'lägg-på' ? m.player : '-'}|${m.plats}`;

/** Ask the bot, and check that what it asks for is a move the engine offers. */
function decide(view: PlayerView, level: BotLevel, rng: Rng): FörberedelseMove {
  const move = decideFörberedelseMove(view, level, rng);
  const offered = förberedelseMovesForView(view).map(key);
  expect(offered, `level ${level} asked for ${key(move)}, which is not offered`).toContain(key(move));
  return move;
}

const lay = (card: Card, player: PlayerId, plats: number): FörberedelseMove => ({ type: 'lägg-på', card, player, plats });
const KLAR: FörberedelseMove = { type: 'klar' };

// ---------------------------------------------------------------------------
// Hand-written tables, for a bot's whole turn
// ---------------------------------------------------------------------------

/** A table in förberedelserundan. `platser[id]` lists player id's platser. */
function table(o: {
  hands: Card[][];
  platser: Card[][][];
  humans?: PlayerId[];
  turn?: PlayerId;
  dragstapeln?: Card[];
  lays?: Lay[];
  takenUp?: TakenUp[];
}): GameState {
  const humans = o.humans ?? [0];
  return {
    phase: 'förberedelserundan',
    förberedelse: {
      klar: o.hands.map(() => false),
      actionsSinceKlar: o.hands.map(() => 0),
      lays: o.lays ?? [],
      takenUp: o.takenUp ?? [],
    },
    players: o.hands.map((hand, id) => {
      const platser = o.platser[id];
      const suit = SUITS[id % SUITS.length];
      // Filler: dolda bordskort never reach a view, so they may repeat cards shown elsewhere.
      const dolda = [c('9', suit), c('J', suit), c('Q', suit)];
      return {
        id,
        name: `P${id}`,
        isBot: !humans.includes(id),
        hand: [...hand],
        öppnaBordskort: platser.flat(),
        platsOfÖppna: platser.flatMap((cards, plats) => cards.map(() => plats)),
        doldaBordskort: dolda,
        platsOfDolda: [0, 1, 2],
        finishedAt: null,
      };
    }),
    högen: [],
    dragstapeln: [...(o.dragstapeln ?? [])],
    removed: [],
    seddaKort: [],
    turn: o.turn ?? 1,
    hasChansatThisTurn: false,
    finishOrder: [],
    seed: 1,
  };
}

/**
 * Let bot `me` act alone until it says Klar (Q-30: nobody else has to wait or
 * go first). Every move must be one the view offers, and the bot must say Klar
 * itself: never by the engine's cap.
 */
function botTurn(state: GameState, level: BotLevel, rng: Rng, me: PlayerId = 1) {
  const moves: FörberedelseMove[] = [];
  const events: FörberedelseEvent[] = [];
  let next = state;
  for (;;) {
    const move = decide(toPlayerView(next, me), level, rng);
    const result = applyFörberedelseMove(next, me, move);
    moves.push(move);
    events.push(...result.events);
    next = result.state;
    expect(
      events.some((e) => e.type === 'sa-klar' && e.forced),
      `level ${level} reached the engine's cap of ${BOT_ACTIONS_PER_TURN} actions`,
    ).toBe(false);
    if (move.type === 'klar') return { state: next, moves, events };
  }
}

const ranksOf = (cards: Card[]) => cards.map((card) => card.rank);
const sortedRanks = (cards: Card[]) => [...cards].sort((a, b) => value(a.rank) - value(b.rank)).map((card) => card.rank);
const platsRanks = (state: GameState, id: PlayerId) => platserOf(state.players[id]).map((p) => ranksOf(p.öppna));

// ---------------------------------------------------------------------------

describe('what a bot is given', () => {
  it('decides from a PlayerView and its level, never from a GameState (ADR 0002)', () => {
    expectTypeOf(decideFörberedelseMove).parameter(0).toEqualTypeOf<PlayerView>();
    expectTypeOf(decideFörberedelseMove).parameter(1).toEqualTypeOf<BotLevel>();
    expectTypeOf(decideFörberedelseMove).returns.toEqualTypeOf<FörberedelseMove>();
  });

  it('can tell from its view which players are bots, and nothing more about them', () => {
    const state = table({
      hands: [[c('4')], [c('5')], [c('6')]],
      platser: [
        [[c('3')], [c('K')], [c('8')]],
        [[c('7')], [c('9')], [c('J')]],
        [[c('Q')], [c('A')], [c('2')]],
      ],
      humans: [2],
    });
    expect(toPlayerView(state, 0).opponents.map((o) => [o.id, o.isBot])).toEqual([[1, true], [2, false]]);
    expect(toPlayerView(state, 2).opponents.map((o) => [o.id, o.isBot])).toEqual([[0, true], [1, true]]);
  });

  it('is never asked while it is Klar, nor outside förberedelserundan', () => {
    const view = fview({ hand: [c('4')], platser: STRONG_OWN, opponents: [{ id: 0, platser: [[c('K')], [c('Q')], [c('J')]] }] });
    for (const level of LEVELS) {
      expect(() => decideFörberedelseMove({ ...view, isMyTurn: false }, level, seededRng(1))).toThrow();
      expect(() => decideFörberedelseMove({ ...view, phase: 'play' }, level, seededRng(1))).toThrow();
    }
  });

  it('is asked whenever it is not Klar, whoever else is acting, and its view says so (Q-30)', () => {
    for (const turn of [0, 1, 2]) {
      const state = table({
        hands: [[c('4')], [c('K'), c('5')], [c('6')]],
        platser: [
          [[c('3', 'hearts')], [c('Q', 'hearts')], [c('8', 'hearts')]],
          [[c('3')], [c('9')], [c('J')]],
          [[c('7', 'diamonds')], [c('A', 'diamonds')], [c('2', 'diamonds')]],
        ],
        turn,
      });
      const view = toPlayerView(state, 1);
      expect(view.isMyTurn, `turn ${turn}`).toBe(true);
      for (const level of LEVELS) {
        const move = decide(view, level, seededRng(1));
        expect(() => applyFörberedelseMove(state, 1, move), `turn ${turn}, level ${level}`).not.toThrow();
      }
    }
  });

  it('is told by its view that it may not act once it is Klar (Q-30)', () => {
    const state = table({
      hands: [[c('4')], [c('K'), c('5')]],
      platser: [
        [[c('3', 'hearts')], [c('Q', 'hearts')], [c('8', 'hearts')]],
        [[c('3')], [c('9')], [c('J')]],
      ],
      turn: 1,
    });
    const klar = applyFörberedelseMove(state, 1, KLAR).state;
    expect(klar.phase).toBe('förberedelserundan');
    const view = toPlayerView(klar, 1);
    expect(view.isMyTurn).toBe(false);
    expect(förberedelseMovesForView(view)).toEqual([]);
    for (const level of LEVELS) expect(() => decideFörberedelseMove(view, level, seededRng(1))).toThrow();
  });
});

describe('the caps per game (Q-24, and the techlead guarantee)', () => {
  it('are 1 card on the human for levels 1 to 3, 2 for levels 4 and 5, and 3 on other bots for every level', () => {
    expect(MAX_LAYS_ON_HUMAN).toEqual({ 1: 1, 2: 1, 3: 1, 4: 2, 5: 2 });
    expect(MAX_LAYS_ON_BOTS).toBe(3);
  });
});

describe('arranging, levels 2 to 5 (Q-24)', () => {
  /** A human opponent whose platser match nothing the bot will hold. */
  const human: Card[][] = [[c('J', 'diamonds')], [c('Q', 'diamonds')], [c('8', 'diamonds')]];

  it('puts the best three cards out: hand 10 4 6 on 3 K 5 ends as 10 K 6 with 3 4 5 in hand', () => {
    for (const level of SKILLED) {
      for (let seed = 1; seed <= 10; seed++) {
        const start = table({
          hands: [[c('7', 'diamonds')], [c('10'), c('4'), c('6')]],
          platser: [human, [[c('3', 'hearts')], [c('K', 'hearts')], [c('5', 'hearts')]]],
        });
        const { state, moves } = botTurn(start, level, seededRng(seed));
        expect(platsRanks(state, 1), `level ${level}`).toEqual([['10'], ['K'], ['6']]);
        expect(sortedRanks(state.players[1].hand), `level ${level}`).toEqual(['3', '4', '5']);
        // The strongest hand card goes onto the weakest single plats first.
        expect(moves[0], `level ${level}`).toEqual({ type: 'byt', card: c('10'), plats: 0 });
        expect(moves).toHaveLength(3);
      }
    }
  });

  it('ranks the 10 above the 2 and the 2 above the A', () => {
    for (const level of SKILLED) {
      const start = table({
        hands: [[c('7', 'diamonds')], [c('A'), c('2'), c('9')]],
        platser: [human, [[c('K', 'hearts')], [c('10', 'hearts')], [c('3', 'hearts')]]],
      });
      const { state } = botTurn(start, level, seededRng(1));
      expect(platsRanks(state, 1), `level ${level}`).toEqual([['A'], ['10'], ['2']]);
      expect(sortedRanks(state.players[1].hand), `level ${level}`).toEqual(['3', '9', 'K']);
    }
  });

  it('never swaps a card for one of the same rank', () => {
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 10; seed++) {
        const view = fview({
          hand: [c('K', 'hearts'), c('4'), c('5')],
          platser: [[c('K')], [c('2')], [c('A')]],
          opponents: [{ id: 0, isBot: false, platser: human }],
        });
        expect(decide(view, level, seededRng(seed)), `level ${level}`).toEqual(KLAR);
      }
    }
  });
});

describe('arranging, level 1 (Q-24)', () => {
  const human: Card[][] = [[c('J', 'diamonds')], [c('Q', 'diamonds')], [c('8', 'diamonds')]];

  /** Over 1,000 seeded turns: how often the platser are left as dealt; otherwise they must end as level 2's. */
  function skipRate(start: () => GameState): number {
    let skipped = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const { state } = botTurn(start(), 1, seededRng(seed));
      const ranks = platsRanks(state, 1);
      if (JSON.stringify(ranks) === JSON.stringify([['3'], ['K'], ['5']])) skipped++;
      else expect(ranks, `seed ${seed}`).toEqual([['10'], ['K'], ['6']]);
    }
    return skipped / 1000;
  }

  it('leaves its cards as dealt in about a quarter of turns, and otherwise arranges as level 2', () => {
    const rate = skipRate(() =>
      table({
        hands: [[c('7', 'diamonds')], [c('10'), c('4'), c('6')]],
        platser: [human, [[c('3', 'hearts')], [c('K', 'hearts')], [c('5', 'hearts')]]],
      }),
    );
    expect(rate).toBeGreaterThanOrEqual(0.18);
    expect(rate).toBeLessThanOrEqual(0.32);
  });

  it('keeps to its choice for the whole turn, also when it lays a card in between', () => {
    // A bot opponent with a 4 on its table: level 1 may lay its 4 there.
    const rate = skipRate(() =>
      table({
        hands: [[c('7', 'diamonds')], [c('10'), c('4'), c('6')], [c('7', 'clubs')]],
        platser: [human, [[c('3', 'hearts')], [c('K', 'hearts')], [c('5', 'hearts')]], [[c('4', 'clubs')], [c('Q', 'clubs')], [c('J', 'clubs')]]],
        dragstapeln: [c('3', 'clubs'), c('3', 'diamonds'), c('4', 'diamonds')],
      }),
    );
    expect(rate).toBeGreaterThanOrEqual(0.18);
    expect(rate).toBeLessThanOrEqual(0.32);
  });
});

describe('laying on others (Q-24)', () => {
  /**
   * The bot holds one card of `rank`; a bot opponent has a single card of the
   * same rank on plats 0, and nothing else matches. The bot's own platser give
   * it no reason to swap or take up.
   */
  function oneMatch(rank: Rank): PlayerView {
    const i = RANK_ORDER.indexOf(rank);
    const other = (k: number) => c(RANK_ORDER[(i + k) % RANK_ORDER.length], 'clubs');
    return fview({
      hand: [c(rank)],
      platser: STRONG_OWN,
      opponents: [{ id: 0, platser: [[c(rank, 'clubs')], [other(1)], [other(2)]] }],
    });
  }

  it('levels 2 to 5 lay only 3 to 9, never a J, Q, K, A, 2 or 10', () => {
    for (const rank of RANK_ORDER) {
      for (const level of SKILLED) {
        for (let seed = 1; seed <= 10; seed++) {
          const move = decide(oneMatch(rank), level, seededRng(seed));
          const expected = value(rank) <= value('9') ? lay(c(rank), 0, 0) : KLAR;
          expect(move, `level ${level}, ${rank}`).toEqual(expected);
        }
      }
    }
  });

  it('level 1 may lay any matching card, the A, the 2 and the 10 included', () => {
    for (const rank of RANK_ORDER) {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 100; seed++) seen.add(key(decide(oneMatch(rank), 1, seededRng(seed))));
      expect([...seen].sort(), rank).toEqual([key(lay(c(rank), 0, 0)), 'klar'].sort());
    }
  });

  it('level 1 misses about half its chances to lay', () => {
    let laid = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      if (decide(oneMatch('5'), 1, seededRng(seed)).type === 'lägg-på') laid++;
    }
    expect(laid).toBeGreaterThanOrEqual(400);
    expect(laid).toBeLessThanOrEqual(600);
  });

  it('lays the lowest card that matches first', () => {
    const view = fview({
      hand: [c('7'), c('4'), c('9')],
      platser: STRONG_OWN,
      opponents: [{ id: 0, platser: [[c('7', 'clubs')], [c('4', 'clubs')], [c('9', 'clubs')]] }],
    });
    for (const level of SKILLED) {
      expect(decide(view, level, seededRng(1)), `level ${level}`).toEqual(lay(c('4'), 0, 1));
    }
  });

  it('never lays on its own plats', () => {
    const view = fview({
      hand: [c('5'), c('4')],
      platser: [[c('5', 'hearts')], [c('10', 'hearts')], [c('10', 'diamonds')]],
      opponents: [{ id: 0, platser: [[c('K', 'clubs')], [c('Q', 'clubs')], [c('J', 'clubs')]] }],
    });
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 20; seed++) expect(decide(view, level, seededRng(seed)), `level ${level}`).toEqual(KLAR);
    }
  });

  it('does not ask to lay once the engine allows no more lays this round', () => {
    const view = { ...oneMatch('5'), förberedelse: { ...oneMatch('5').förberedelse!, laysLeft: 0 } };
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 20; seed++) expect(decide(view, level, seededRng(seed)), `level ${level}`).toEqual(KLAR);
    }
  });

  describe('never three cards on one plats, levels 4 and 5', () => {
    const pair: Card[][] = [[c('6', 'clubs'), c('6', 'diamonds')], [c('J', 'clubs')], [c('Q', 'clubs')]];

    it('do not lay on a plats that already holds two cards; levels 2 and 3 do', () => {
      const view = fview({ hand: [c('6')], platser: STRONG_OWN, opponents: [{ id: 0, platser: pair }] });
      for (let seed = 1; seed <= 10; seed++) {
        for (const level of [4, 5] as BotLevel[]) expect(decide(view, level, seededRng(seed)), `level ${level}`).toEqual(KLAR);
        for (const level of [2, 3] as BotLevel[]) expect(decide(view, level, seededRng(seed)), `level ${level}`).toEqual(lay(c('6'), 0, 0));
      }
    });

    it('lay on a single card instead, when one matches', () => {
      const view = fview({
        hand: [c('6')],
        platser: STRONG_OWN,
        opponents: [
          { id: 0, platser: pair },
          { id: 2, platser: [[c('6', 'hearts')], [c('K', 'clubs')], [c('A', 'clubs')]] },
        ],
      });
      for (const level of [4, 5] as BotLevel[]) {
        for (let seed = 1; seed <= 20; seed++) expect(decide(view, level, seededRng(seed)), `level ${level}`).toEqual(lay(c('6'), 2, 0));
      }
    });
  });

  describe('no favourite target', () => {
    function shares(view: PlayerView, level: BotLevel): Map<PlayerId, number> {
      const counts = new Map<PlayerId, number>();
      for (let seed = 1; seed <= 1000; seed++) {
        const move = decide(view, level, seededRng(seed));
        expect(move.type).toBe('lägg-på');
        if (move.type === 'lägg-på') counts.set(move.player, (counts.get(move.player) ?? 0) + 1);
      }
      return counts;
    }

    it('picks each of three matching opponents, the human among them, in 28% to 39% of 1,000 seeded choices', () => {
      const view = fview({
        hand: [c('5')],
        platser: STRONG_OWN,
        opponents: [
          { id: 0, isBot: false, platser: [[c('5', 'hearts')], [c('J', 'diamonds')], [c('Q', 'diamonds')]] },
          { id: 2, platser: [[c('K', 'clubs')], [c('5', 'diamonds')], [c('A', 'clubs')]] },
          { id: 3, platser: [[c('8', 'clubs')], [c('9', 'clubs')], [c('5', 'clubs')]] },
        ],
      });
      for (const level of SKILLED) {
        const counts = shares(view, level);
        for (const id of [0, 2, 3]) {
          expect(counts.get(id) ?? 0, `level ${level}, opponent ${id}`).toBeGreaterThanOrEqual(280);
          expect(counts.get(id) ?? 0, `level ${level}, opponent ${id}`).toBeLessThanOrEqual(390);
        }
      }
    });

    it('picks among opponents, not among platser: two matching platser on one opponent do not double its share', () => {
      const view = fview({
        hand: [c('5')],
        platser: STRONG_OWN,
        opponents: [
          { id: 0, isBot: false, platser: [[c('5', 'hearts')], [c('J', 'diamonds')], [c('Q', 'diamonds')]] },
          { id: 2, platser: [[c('5', 'diamonds')], [c('5', 'clubs')], [c('A', 'clubs')]] },
        ],
      });
      for (const level of SKILLED) {
        const counts = shares(view, level);
        for (const id of [0, 2]) {
          expect(counts.get(id) ?? 0, `level ${level}, opponent ${id}`).toBeGreaterThanOrEqual(420);
          expect(counts.get(id) ?? 0, `level ${level}, opponent ${id}`).toBeLessThanOrEqual(580);
        }
      }
    });
  });
});

describe('the cap on laying on the human (Q-10, Q-24)', () => {
  /** The human, in seat `human`, has a 5 on plats 0; `already` cards this bot laid on them earlier lie on platser 1 and 2. */
  function onHuman(already: number, human: PlayerId = 0, others: Lay[] = [], botHasFive = false): PlayerView {
    const laid = [c('J'), c('Q')].slice(0, already);
    const platser: Card[][] = [[c('5', 'clubs')], [c('J', 'clubs'), ...laid.slice(0, 1)], [c('Q', 'clubs'), ...laid.slice(1)]];
    const lays: Lay[] = laid.map((card, i) => ({ from: 1, to: human, plats: i + 1, card }));
    const bot = human === 0 ? 2 : 0;
    return fview({
      hand: [c('5')],
      platser: STRONG_OWN,
      opponents: [
        { id: human, isBot: false, platser },
        { id: bot, platser: [[c('K', 'diamonds')], [botHasFive ? c('5', 'diamonds') : c('8', 'diamonds')], [c('9', 'diamonds')]] },
      ].sort((a, b) => a.id - b.id),
      lays: [...lays, ...others],
    });
  }

  it('lays on the human on every level, while under the cap', () => {
    for (const level of SKILLED) expect(decide(onHuman(0), level, seededRng(1)), `level ${level}`).toEqual(lay(c('5'), 0, 0));
    const seen = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) seen.add(key(decide(onHuman(0), 1, seededRng(seed))));
    expect(seen).toContain(key(lay(c('5'), 0, 0)));
  });

  it('levels 1 to 3 lay at most 1 card on the human per game', () => {
    for (const level of [1, 2, 3] as BotLevel[]) {
      for (let seed = 1; seed <= 20; seed++) expect(decide(onHuman(1), level, seededRng(seed)), `level ${level}`).toEqual(KLAR);
    }
  });

  it('levels 4 and 5 lay a second card on the human, and no third', () => {
    for (const level of [4, 5] as BotLevel[]) {
      expect(decide(onHuman(1), level, seededRng(1)), `level ${level}`).toEqual(lay(c('5'), 0, 0));
      for (let seed = 1; seed <= 20; seed++) expect(decide(onHuman(2), level, seededRng(seed)), `level ${level}`).toEqual(KLAR);
    }
  });

  it('counts only its own lays on the human, not other bots\'', () => {
    const others: Lay[] = [
      { from: 2, to: 0, plats: 1, card: c('J', 'hearts') },
      { from: 2, to: 0, plats: 2, card: c('Q', 'hearts') },
    ];
    for (const level of SKILLED) expect(decide(onHuman(0, 0, others), level, seededRng(1)), `level ${level}`).toEqual(lay(c('5'), 0, 0));
  });

  it('may still lay on a bot after reaching the cap on the human', () => {
    for (const level of SKILLED) {
      const full = MAX_LAYS_ON_HUMAN[level];
      expect(decide(onHuman(full, 0, [], true), level, seededRng(1)), `level ${level}`).toEqual(lay(c('5'), 2, 1));
    }
  });

  it('knows the human by isBot, not by seat', () => {
    for (const level of [1, 2, 3] as BotLevel[]) {
      for (let seed = 1; seed <= 20; seed++) expect(decide(onHuman(1, 2), level, seededRng(seed)), `level ${level}`).toEqual(KLAR);
    }
    for (const level of SKILLED) expect(decide(onHuman(0, 2), level, seededRng(1)), `level ${level}`).toEqual(lay(c('5'), 2, 0));
  });
});

describe('the cap on laying on other bots', () => {
  /** This bot laid `already` cards on bots 2 and 3 earlier; bot 2 has a 5 on plats 0. */
  function onBots(already: number, humanHasFive = false): PlayerView {
    const mine: Lay[] = [
      { from: 1, to: 2, plats: 1, card: c('J') },
      { from: 1, to: 2, plats: 2, card: c('Q') },
      { from: 1, to: 3, plats: 0, card: c('K') },
    ].slice(0, already);
    const on = (to: PlayerId, plats: number) => mine.filter((l) => l.to === to && l.plats === plats).map((l) => l.card);
    return fview({
      hand: [c('5')],
      platser: STRONG_OWN,
      opponents: [
        { id: 0, isBot: false, platser: [[humanHasFive ? c('5', 'hearts') : c('8', 'hearts')], [c('J', 'hearts')], [c('Q', 'hearts')]] },
        { id: 2, platser: [[humanHasFive ? c('9', 'clubs') : c('5', 'clubs')], [c('J', 'clubs'), ...on(2, 1)], [c('Q', 'clubs'), ...on(2, 2)]] },
        { id: 3, platser: [[c('K', 'diamonds'), ...on(3, 0)], [c('8', 'diamonds')], [c('9', 'diamonds')]] },
      ],
      lays: [
        ...mine,
        // Lays by another bot on bots do not count towards this bot's cap.
        { from: 3, to: 2, plats: 1, card: c('J', 'diamonds') },
        { from: 3, to: 2, plats: 2, card: c('Q', 'diamonds') },
        { from: 3, to: 2, plats: 2, card: c('Q', 'hearts') },
      ],
    });
  }

  it(`lays on bots while it has laid fewer than ${MAX_LAYS_ON_BOTS} cards on them this game`, () => {
    for (const level of SKILLED) expect(decide(onBots(2), level, seededRng(1)), `level ${level}`).toEqual(lay(c('5'), 2, 0));
  });

  it(`stops laying on bots after ${MAX_LAYS_ON_BOTS}, on every level`, () => {
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 20; seed++) expect(decide(onBots(3), level, seededRng(seed)), `level ${level}`).toEqual(KLAR);
    }
  });

  it('may still lay on the human after reaching the cap on bots', () => {
    for (const level of SKILLED) expect(decide(onBots(3, true), level, seededRng(1)), `level ${level}`).toEqual(lay(c('5'), 0, 0));
  });
});

describe('answering what is laid on it (Q-24)', () => {
  const human: Card[][] = [[c('J', 'diamonds')], [c('Q', 'diamonds')], [c('8', 'diamonds')]];

  it('levels 2 to 5 take the extras up first, then arrange', () => {
    for (const level of SKILLED) {
      const start = table({
        hands: [[c('7', 'diamonds')], [c('3'), c('4'), c('6')]],
        platser: [human, [[c('5', 'hearts'), c('5', 'clubs'), c('5', 'diamonds')], [c('K', 'hearts')], [c('A', 'hearts')]]],
      });
      const { state, moves } = botTurn(start, level, seededRng(1));
      expect(moves.slice(0, 2).map((m) => m.type), `level ${level}`).toEqual(['ta-upp', 'ta-upp']);
      expect(platsRanks(state, 1), `level ${level}`).toEqual([['6'], ['K'], ['A']]);
      expect(sortedRanks(state.players[1].hand), `level ${level}`).toEqual(['3', '4', '5', '5', '5']);
    }
  });

  it('levels 2 to 5 take up an A too, but keep several 2s or 10s on one plats', () => {
    for (const level of SKILLED) {
      const aces = botTurn(
        table({
          hands: [[c('7', 'diamonds')], [c('4'), c('6'), c('9')]],
          platser: [human, [[c('A', 'hearts'), c('A', 'clubs')], [c('K', 'hearts')], [c('3', 'hearts')]]],
        }),
        level,
        seededRng(1),
      );
      expect(aces.moves[0], `level ${level}`).toEqual({ type: 'ta-upp', card: c('A', 'clubs'), plats: 0 });
      expect(platsRanks(aces.state, 1), `level ${level}`).toEqual([['A'], ['K'], ['A']]);

      const specials = botTurn(
        table({
          hands: [[c('7', 'diamonds')], [c('4'), c('6'), c('K')]],
          platser: [human, [[c('2', 'hearts'), c('2', 'clubs')], [c('10', 'hearts'), c('10', 'clubs')], [c('3', 'hearts')]]],
        }),
        level,
        seededRng(1),
      );
      expect(specials.moves.some((m) => m.type === 'ta-upp'), `level ${level}`).toBe(false);
      expect(platsRanks(specials.state, 1), `level ${level}`).toEqual([['2', '2'], ['10', '10'], ['K']]);
    }
  });

  it('level 1 never takes anything up', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const view = fview({
        hand: [c('3'), c('4'), c('6')],
        platser: [[c('5', 'hearts'), c('5', 'clubs'), c('5', 'diamonds')], [c('K', 'hearts')], [c('A', 'hearts')]],
        opponents: [{ id: 0, isBot: false, platser: human }],
      });
      expect(decide(view, 1, seededRng(seed))).toEqual(KLAR);
    }
  });
});

describe('Klar', () => {
  it('says Klar at once when there is nothing useful to do', () => {
    const view = fview({
      hand: [c('3'), c('4'), c('5')],
      platser: [[c('10', 'hearts')], [c('2', 'hearts')], [c('A', 'hearts')]],
      opponents: [{ id: 0, isBot: false, platser: [[c('J', 'diamonds')], [c('Q', 'diamonds')], [c('8', 'diamonds')]] }],
    });
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 20; seed++) expect(decide(view, level, seededRng(seed)), `level ${level}`).toEqual(KLAR);
    }
  });
});

// ---------------------------------------------------------------------------
// Whole rounds, every seat a bot or a stand-in for the human
// ---------------------------------------------------------------------------

/**
 * A stand-in for the human: it lays up to two random cards on others over the
 * round, then says Klar whenever it acts. It gives the bots something to
 * answer.
 */
function standInMove(state: GameState, me: PlayerId, rng: Rng): FörberedelseMove {
  const view = toPlayerView(state, me);
  const lays = förberedelseMovesForView(view).filter((m) => m.type === 'lägg-på' && m.player !== view.me);
  const laidSoFar = view.förberedelse!.lays.filter((l) => l.from === view.me).length;
  if (lays.length === 0 || laidSoFar >= 2 || rng() < 0.5) return KLAR;
  return lays[Math.floor(rng() * lays.length)];
}

const ranked = (cards: Card[]) => cards.map((card) => value(card.rank));

/**
 * Who acts next in a whole round (Q-30: everyone who is not Klar acts at the
 * same time). The engine imposes no order, so the test chooses one that is
 * like the table's: one action each in turn, in seat order from the seat after
 * the last to act, skipping players who are Klar.
 */
function nextNotKlar(state: GameState, last: PlayerId): PlayerId {
  const count = state.players.length;
  for (let step = 1; step <= count; step++) {
    const candidate = (last + step) % count;
    if (!state.förberedelse!.klar[candidate]) return candidate;
  }
  throw new Error('Everyone is Klar, yet the round goes on');
}

describe('whole rounds over seeded deals', () => {
  it('end with every bot saying Klar itself, within the caps, never by the engine\'s cap, with everyone acting at once', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const players = 2 + (seed % 3);
      const humanIndex = seed % 2 === 0 ? -1 : 0;
      const levels = Array.from({ length: players }, (_, seat) => (((seed + seat) % 5) + 1) as BotLevel);
      const rng = seededRng(seed);
      let state = createGame({ playerNames: Array.from({ length: players }, (_, i) => `P${i}`), seed, humanIndex, förberedelserundan: true });
      const isHuman = (id: PlayerId) => !state.players[id].isBot;

      let me = players - 1;
      for (let step = 0; state.phase === 'förberedelserundan'; step++) {
        expect(step, `seed ${seed}: the round did not end`).toBeLessThan(1000);
        me = nextNotKlar(state, me);
        if (isHuman(me)) {
          state = applyFörberedelseMove(state, me, standInMove(state, me, rng)).state;
          continue;
        }

        const level = levels[me];
        const view = toPlayerView(state, me);
        const move = decide(view, level, rng);
        const tag = `seed ${seed}, seat ${me}, level ${level}`;

        if (move.type === 'lägg-på') {
          expect(move.player, `${tag}: laid on its own plats`).not.toBe(me);
          const target = view.opponents.find((o) => o.id === move.player)!;
          if (level >= 4) expect(target.platser[move.plats].öppna.length, `${tag}: made three on one plats`).toBeLessThan(2);
          if (level >= 2) expect(value(move.card.rank), `${tag}: laid a ${move.card.rank}`).toBeLessThanOrEqual(value('9'));
        }
        if (move.type === 'ta-upp') expect(level, `${tag}: level 1 took a card up`).toBeGreaterThan(1);

        if (move.type === 'klar' && level >= 2) {
          // Arranged: no hand card above the weakest single card on its table.
          const singles = view.platser.filter((p) => p.öppna.length === 1).map((p) => value(p.öppna[0].rank));
          if (singles.length > 0) {
            expect(Math.max(-1, ...ranked(view.hand)), `${tag}: Klar with a better card in hand`).toBeLessThanOrEqual(Math.min(...singles));
          }
          // Answered: extras kept only on a plats of 2s or 10s.
          for (const plats of view.platser) {
            if (plats.öppna.length > 1) expect(['2', '10'], `${tag}: Klar with extras left`).toContain(plats.öppna[0].rank);
          }
        }

        const result = applyFörberedelseMove(state, me, move);
        expect(result.events.some((e) => e.type === 'sa-klar' && e.forced), `${tag}: the engine had to press Klar`).toBe(false);
        state = result.state;
      }

      const lays = state.förberedelse!.lays;
      expect(lays.length, `seed ${seed}: the engine's cap on lays was reached`).toBeLessThan(layCap(state));
      for (const bot of state.players.filter((p) => p.isBot)) {
        const mine = lays.filter((l) => l.from === bot.id);
        const onHuman = mine.filter((l) => isHuman(l.to)).length;
        const onBots = mine.filter((l) => !isHuman(l.to)).length;
        expect(onHuman, `seed ${seed}, seat ${bot.id}`).toBeLessThanOrEqual(MAX_LAYS_ON_HUMAN[levels[bot.id]]);
        expect(onBots, `seed ${seed}, seat ${bot.id}`).toBeLessThanOrEqual(MAX_LAYS_ON_BOTS);
      }
    }
  });
});
