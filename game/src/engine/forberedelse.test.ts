import { describe, expect, it } from 'vitest';
import { BotLevel, decideMove } from '../bots/bot';
import { Card, Rank, SUITS, Suit, cardId } from './cards';
import {
  BOT_ACTIONS_PER_TURN,
  FörberedelseEvent,
  FörberedelseMove,
  LAYS_PER_PLAYER,
  applyFörberedelseMove,
  förberedelseMoves,
  layCap,
} from './forberedelse';
import { applyMove, legalMoves } from './moves';
import { Rng, seededRng } from './random';
import {
  GameState,
  Lay,
  PlayerId,
  TakenUp,
  createGame,
  gameIsOver,
  platserOf,
  skitgubbe,
  startingPlayer,
} from './state';
import { toPlayerView } from './view';
import { förberedelseMovesForView, legalMovesForView } from './viewMoves';

const c = (rank: Rank, suit: Suit = 'spades'): Card => ({ rank, suit });

/**
 * A table written by hand. `platser[id]` lists player id's three platser, each
 * with its open cards. Players in `humans` are human; everyone else is a bot.
 * `turn` means nothing to the engine during the round (Q-30); these tests use
 * it only as the default actor of `act`.
 */
function prep(o: {
  hands: Card[][];
  platser: Card[][][];
  dolda?: Card[][];
  dragstapeln?: Card[];
  högen?: Card[];
  turn?: PlayerId;
  klar?: boolean[];
  humans?: PlayerId[];
  lays?: Lay[];
  takenUp?: TakenUp[];
  actionsSinceKlar?: number[];
  phase?: GameState['phase'];
}): GameState {
  const humans = o.humans ?? [0];
  return {
    phase: o.phase ?? 'förberedelserundan',
    förberedelse: {
      klar: o.klar ?? o.hands.map(() => false),
      actionsSinceKlar: o.actionsSinceKlar ?? o.hands.map(() => 0),
      lays: o.lays ?? [],
      takenUp: o.takenUp ?? [],
    },
    players: o.hands.map((hand, id) => {
      const platser = o.platser[id];
      const suit = SUITS[id % SUITS.length];
      const dolda = o.dolda?.[id] ?? [c('9', suit), c('J', suit), c('Q', suit)];
      return {
        id,
        name: `P${id}`,
        isBot: !humans.includes(id),
        hand: [...hand],
        öppnaBordskort: platser.flat(),
        platsOfÖppna: platser.flatMap((cards, plats) => cards.map(() => plats)),
        doldaBordskort: [...dolda],
        platsOfDolda: dolda.map((_, i) => i),
        finishedAt: null,
      };
    }),
    högen: [...(o.högen ?? [])],
    dragstapeln: [...(o.dragstapeln ?? [])],
    removed: [],
    seddaKort: [],
    turn: o.turn ?? 0,
    hasChansatThisTurn: false,
    finishOrder: [],
    seed: 1,
  };
}

/** `player` makes `move`; by default the seat the fixture names in `turn`. */
const act = (state: GameState, move: FörberedelseMove, player: PlayerId = state.turn) =>
  applyFörberedelseMove(state, player, move);

/** The open cards on each of a player's platser. */
const platserCards = (state: GameState, id: PlayerId) => platserOf(state.players[id]).map((p) => p.öppna);

const hasMove = (moves: FörberedelseMove[], move: FörberedelseMove) =>
  moves.some((m) => JSON.stringify(m) === JSON.stringify(move));

/** An illegal move is neither offered nor accepted. */
function expectRejected(state: GameState, move: FörberedelseMove, player: PlayerId = state.turn) {
  expect(hasMove(förberedelseMoves(state, player), move), `${JSON.stringify(move)} is offered`).toBe(false);
  expect(() => act(state, move, player)).toThrow();
}

const sortedJson = (items: unknown[]) => items.map((m) => JSON.stringify(m)).sort();

function cardCount(state: GameState): number {
  return (
    state.högen.length +
    state.dragstapeln.length +
    state.removed.length +
    state.players.reduce(
      (sum, p) => sum + p.hand.length + p.öppnaBordskort.length + p.doldaBordskort.length,
      0,
    )
  );
}

function names(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `P${i}`);
}

/** Klar for everyone, in seat order, until play starts. */
function everyoneKlar(state: GameState): GameState {
  let next = state;
  for (const player of state.players) {
    if (next.phase === 'förberedelserundan') next = act(next, { type: 'klar' }, player.id).state;
  }
  return next;
}

/**
 * Who acts next in a simulation (Q-30: anyone who is not Klar may act). The
 * engine imposes no order, so the tests choose one: a seeded pick among the
 * players who are not Klar, which mixes their actions as freely as possible.
 */
function anyoneNotKlar(state: GameState, rng: Rng): PlayerId {
  const free = state.players.filter((p) => !state.förberedelse!.klar[p.id]).map((p) => p.id);
  return free[Math.floor(rng() * free.length)];
}

/**
 * A bot that wants to act: it picks a random move other than Klar whenever
 * there is one, preferring lays on others, and presses Klar only one time in
 * `klarOneIn`, and only when Klar is offered (Q-31: not with an empty plats).
 * It sees only its PlayerView.
 */
function restlessMove(state: GameState, me: PlayerId, rng: Rng, klarOneIn: number): FörberedelseMove {
  const moves = förberedelseMovesForView(toPlayerView(state, me));
  const others = moves.filter((m) => m.type !== 'klar');
  const canKlar = moves.some((m) => m.type === 'klar');
  if (canKlar && (others.length === 0 || Math.floor(rng() * klarOneIn) === 0)) return { type: 'klar' };
  const lays = others.filter((m) => m.type === 'lägg-på' && m.player !== me);
  const pool = lays.length > 0 && rng() < 0.5 ? lays : others;
  return pool[Math.floor(rng() * pool.length)];
}

/** One step of a restless round: a seeded actor among those not Klar makes a restless move. */
function restlessStep(state: GameState, rng: Rng, klarOneIn: number) {
  const me = anyoneNotKlar(state, rng);
  return act(state, restlessMove(state, me, rng, klarOneIn), me);
}

/** Every structural rule of the round, checked on one state. */
function expectWellFormed(state: GameState, dealt: GameState) {
  expect(cardCount(state), 'lost or invented a card').toBe(52);
  for (const player of state.players) {
    expect(player.platsOfÖppna).toHaveLength(player.öppnaBordskort.length);
    expect(player.platsOfDolda).toHaveLength(player.doldaBordskort.length);
    // The flat list is ordered by plats.
    expect([...player.platsOfÖppna].sort((a, b) => a - b)).toEqual(player.platsOfÖppna);

    const platser = platserOf(player);
    expect(platser).toHaveLength(3);
    expect(platser.flatMap((p) => p.öppna)).toEqual(player.öppnaBordskort);
    const empty = platser.filter((plats) => plats.öppna.length === 0).length;
    // Q-31: a plats may be empty, but never while its owner is Klar, nor once play starts.
    if (state.phase === 'play' || state.förberedelse!.klar[player.id]) {
      expect(empty, 'an empty plats while Klar or in play').toBe(0);
    }
    // The engine's guarantee: the player can always fill their empty platser from the hand.
    expect(player.hand.length, 'fewer hand cards than empty platser').toBeGreaterThanOrEqual(empty);
    for (const plats of platser) {
      if (plats.öppna.length === 0) continue;
      expect(new Set(plats.öppna.map((card) => card.rank)).size, 'two ranks on one plats').toBe(1);
    }

    // Dolda bordskort are never touched.
    expect(player.doldaBordskort).toEqual(dealt.players[player.id].doldaBordskort);
    expect(player.platsOfDolda).toEqual([0, 1, 2]);
  }
}

describe('starting förberedelserundan', () => {
  it('is off by default: the game starts in play exactly as before', () => {
    const state = createGame({ playerNames: names(3), seed: 11 });
    expect(state.phase).toBe('play');
    expect(state.förberedelse).toBeNull();
    expect(state.turn).toBe(startingPlayer(state.players));
  });

  it('deals the same cards with or without it, one öppet bordskort over one dolt on each plats', () => {
    const without = createGame({ playerNames: names(4), seed: 12 });
    const withRound = createGame({ playerNames: names(4), seed: 12, förberedelserundan: true });

    expect(withRound.dragstapeln).toEqual(without.dragstapeln);
    for (const player of withRound.players) {
      const other = without.players[player.id];
      expect(player.hand).toEqual(other.hand);
      expect(player.öppnaBordskort).toEqual(other.öppnaBordskort);
      expect(player.doldaBordskort).toEqual(other.doldaBordskort);
      expect(player.platsOfÖppna).toEqual([0, 1, 2]);
      expect(player.platsOfDolda).toEqual([0, 1, 2]);
      expect(platserOf(player)).toEqual([0, 1, 2].map((i) => ({
        öppna: [player.öppnaBordskort[i]],
        dolt: player.doldaBordskort[i],
      })));
    }
  });

  it('starts in förberedelserundan with nobody Klar, no actions counted, and every player free to act (Q-30)', () => {
    const state = createGame({ playerNames: names(3), seed: 13, humanIndex: 2, förberedelserundan: true });
    expect(state.phase).toBe('förberedelserundan');
    expect(state.förberedelse).toEqual({ klar: [false, false, false], actionsSinceKlar: [0, 0, 0], lays: [], takenUp: [] });
    for (const id of [0, 1, 2]) {
      expect(hasMove(förberedelseMoves(state, id), { type: 'klar' }), `player ${id}`).toBe(true);
      expect(toPlayerView(state, id).isMyTurn, `player ${id}`).toBe(true);
    }
  });

  it('starts at seat 0 when no human is at the table', () => {
    const state = createGame({ playerNames: names(3), seed: 13, humanIndex: -1, förberedelserundan: true });
    expect(state.players.every((p) => p.isBot)).toBe(true);
    expect(state.turn).toBe(0);
  });

  it('allows no move of play until the round is over', () => {
    const state = createGame({ playerNames: names(2), seed: 14, förberedelserundan: true });
    expect(legalMoves(state, 0)).toEqual([]);
    expect(legalMoves(state, 1)).toEqual([]);
    const rank = state.players[0].hand[0].rank;
    expect(() => applyMove(state, { type: 'play', rank, count: 1 })).toThrow();
    expect(() => applyMove(state, { type: 'chansa' })).toThrow();
    expect(() => applyMove(state, { type: 'stå-över' })).toThrow();
    expect(legalMovesForView(toPlayerView(state, 0))).toEqual([]);
  });

  it('allows no move of the round once play has started', () => {
    const state = createGame({ playerNames: names(2), seed: 14 });
    expect(förberedelseMoves(state, state.turn)).toEqual([]);
    expect(förberedelseMovesForView(toPlayerView(state, state.turn))).toEqual([]);
    expectRejected(state, { type: 'klar' });
  });
});

describe('swapping a hand card with an öppet bordskort (Q-17)', () => {
  const base = () =>
    prep({
      hands: [[c('4'), c('A'), c('6')], [c('5', 'hearts')]],
      platser: [
        [[c('K')], [c('8'), c('8', 'hearts')], [c('3')]],
        [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      dragstapeln: [c('Q', 'clubs')],
    });

  it('trades places with the single card on the plats, any rank, and draws nothing', () => {
    const { state, events } = act(base(), { type: 'byt', card: c('A'), plats: 2 });
    // The plats card takes the hand card's place in the hand.
    expect(state.players[0].hand).toEqual([c('4'), c('3'), c('6')]);
    expect(platserCards(state, 0)).toEqual([[c('K')], [c('8'), c('8', 'hearts')], [c('A')]]);
    expect(state.dragstapeln).toHaveLength(1);
    expect(state.turn).toBe(0);
    expect(events).toContainEqual({ type: 'bytte', player: 0, plats: 2, gave: c('A'), took: c('3') });
  });

  it('is offered for every hand card on every plats with one card, and only those', () => {
    const moves = förberedelseMoves(base(), 0).filter((m) => m.type === 'byt');
    expect(sortedJson(moves)).toEqual(
      sortedJson(
        [c('4'), c('A'), c('6')].flatMap((card) => [0, 2].map((plats) => ({ type: 'byt', card, plats }))),
      ),
    );
  });

  it('is rejected on a plats that holds several cards', () => {
    expectRejected(base(), { type: 'byt', card: c('A'), plats: 1 });
  });

  it('is rejected for a card not in the hand, or a plats that does not exist', () => {
    expectRejected(base(), { type: 'byt', card: c('2'), plats: 0 });
    expectRejected(base(), { type: 'byt', card: c('A'), plats: 3 });
    expectRejected(base(), { type: 'byt', card: c('A'), plats: -1 });
  });

  it('makes the card taken from the plats a sedda kort, recording who took it from where (F-8)', () => {
    const { state } = act(base(), { type: 'byt', card: c('A'), plats: 2 });
    expect(state.seddaKort).toEqual([c('3')]);
    expect(state.förberedelse!.takenUp).toEqual([{ player: 0, plats: 2, card: c('3') }]);
  });

  it('can be undone by swapping back (F-10)', () => {
    const before = base();
    const once = act(before, { type: 'byt', card: c('A'), plats: 2 }).state;
    const back = act(once, { type: 'byt', card: c('3'), plats: 2 }).state;
    expect(back.players).toEqual(before.players);
  });
});

describe('laying a hand card on your own plats (Q-17, Q-29)', () => {
  const base = () =>
    prep({
      hands: [[c('8', 'clubs'), c('4')], [c('5', 'hearts')]],
      platser: [
        [[c('8')], [c('K')], [c('3')]],
        [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      dragstapeln: [c('Q', 'clubs'), c('Q', 'hearts')],
    });

  it('stacks a card of the same rank on the plats', () => {
    const { state } = act(base(), { type: 'lägg-på', card: c('8', 'clubs'), player: 0, plats: 0 });
    expect(platserCards(state, 0)[0]).toEqual([c('8'), c('8', 'clubs')]);
    expect(state.players[0].hand).not.toContainEqual(c('8', 'clubs'));
  });

  it('is rejected for a different rank, and not offered', () => {
    expectRejected(base(), { type: 'lägg-på', card: c('4'), player: 0, plats: 0 });
    const own = förberedelseMoves(base(), 0).filter((m) => m.type === 'lägg-på' && m.player === 0);
    expect(own).toEqual([{ type: 'lägg-på', card: c('8', 'clubs'), player: 0, plats: 0 }]);
  });

  it('is not a lay on others: it is not recorded and does not count towards the cap', () => {
    const { state } = act(base(), { type: 'lägg-på', card: c('8', 'clubs'), player: 0, plats: 0 });
    expect(state.förberedelse!.lays).toEqual([]);
    expect(toPlayerView(state, 0).förberedelse!.laysLeft).toBe(layCap(state));
  });

  it('at the cap of lays on others, is still allowed, still draws, and still is not recorded (Q-29)', () => {
    const atCap = prep({
      hands: [[c('8', 'clubs'), c('4')], [c('5', 'hearts')]],
      platser: [
        [[c('8')], [c('K')], [c('3')]],
        [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      dragstapeln: [c('Q', 'clubs'), c('Q', 'hearts')],
      lays: Array.from({ length: 8 }, () => ({ from: 1, to: 0, plats: 1, card: c('K', 'diamonds') })),
    });
    const { state } = act(atCap, { type: 'lägg-på', card: c('8', 'clubs'), player: 0, plats: 0 });
    expect(state.players[0].hand).toHaveLength(3);
    expect(state.förberedelse!.lays).toHaveLength(8);
    expect(toPlayerView(state, 0).förberedelse!.laysLeft).toBe(0);
  });

  it('taken up again, restores the plats, but the cards drawn stay in the hand (F-10, Q-29)', () => {
    const before = base();
    const laid = act(before, { type: 'lägg-på', card: c('8', 'clubs'), player: 0, plats: 0 }).state;
    const back = act(laid, { type: 'ta-upp', card: c('8', 'clubs'), plats: 0 }).state;
    expect(platserCards(back, 0)).toEqual(platserCards(before, 0));
    expect(sortedJson(back.players[0].hand)).toEqual(
      sortedJson([...before.players[0].hand, c('Q', 'hearts'), c('Q', 'clubs')]),
    );
    expect(back.dragstapeln).toEqual([]);
  });
});

describe('drawing after a lay on your own plats (Q-29)', () => {
  function layOwn(hand: Card[], dragstapeln: Card[]) {
    const state = prep({
      hands: [hand, [c('5', 'hearts')]],
      platser: [
        [[c('7', 'diamonds')], [c('K')], [c('3')]],
        [[c('8', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      dragstapeln,
    });
    return act(state, { type: 'lägg-på', card: c('7'), player: 0, plats: 0 });
  }
  const pile = [c('4', 'clubs'), c('6', 'clubs'), c('8', 'clubs'), c('5', 'clubs')];
  const filler = [c('4'), c('5'), c('6'), c('8')];

  it('holding 3 before the lay (2 left), draws 1 back up to 3, from the top of dragstapeln', () => {
    const { state, events } = layOwn([c('7'), c('4'), c('5')], pile);
    expect(state.players[0].hand).toEqual([c('4'), c('5'), c('5', 'clubs')]);
    expect(state.dragstapeln).toEqual(pile.slice(0, 3));
    expect(events).toContainEqual({ type: 'lade-på', player: 0, to: 0, plats: 0, card: c('7'), drew: 1 });
  });

  it('holding 2 before the lay (1 left), draws 2', () => {
    const { state, events } = layOwn([c('7'), c('4')], pile);
    expect(state.players[0].hand).toEqual([c('4'), c('5', 'clubs'), c('8', 'clubs')]);
    expect(state.dragstapeln).toEqual(pile.slice(0, 2));
    expect(events).toContainEqual(expect.objectContaining({ type: 'lade-på', to: 0, drew: 2 }));
  });

  it('holding 1 before the lay (the hand emptied), draws 3', () => {
    const { state, events } = layOwn([c('7')], pile);
    expect(state.players[0].hand).toEqual([c('5', 'clubs'), c('8', 'clubs'), c('6', 'clubs')]);
    expect(state.dragstapeln).toEqual(pile.slice(0, 1));
    expect(events).toContainEqual(expect.objectContaining({ type: 'lade-på', to: 0, drew: 3 }));
  });

  it('holding 4 before the lay (3 left), draws nothing', () => {
    const { state, events } = layOwn([c('7'), ...filler.slice(0, 3)], pile);
    expect(state.players[0].hand).toHaveLength(3);
    expect(state.dragstapeln).toEqual(pile);
    expect(events).toContainEqual(expect.objectContaining({ type: 'lade-på', to: 0, drew: 0 }));
  });

  it('holding 5 before the lay, draws nothing and keeps 4', () => {
    const { state } = layOwn([c('7'), ...filler], pile);
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.dragstapeln).toEqual(pile);
  });

  it('draws only what dragstapeln has left', () => {
    const { state } = layOwn([c('7')], [c('5', 'clubs')]);
    expect(state.players[0].hand).toEqual([c('5', 'clubs')]);
    expect(state.dragstapeln).toEqual([]);
  });

  it('with dragstapeln empty, the lay still stands and nothing is drawn, even when the hand empties', () => {
    const one = layOwn([c('7')], []);
    expect(one.state.players[0].hand).toEqual([]);
    expect(platserCards(one.state, 0)[0]).toEqual([c('7', 'diamonds'), c('7')]);
    expect(one.events).toContainEqual(expect.objectContaining({ type: 'lade-på', to: 0, drew: 0 }));

    const three = layOwn([c('7'), c('4'), c('5')], []);
    expect(three.state.players[0].hand).toEqual([c('4'), c('5')]);
    expect(platserCards(three.state, 0)[0]).toEqual([c('7', 'diamonds'), c('7')]);
  });

  it('keeps the drawn cards secret: not sedda kort, in no other view, and only a count in the event', () => {
    const before = prep({
      hands: [[c('7'), c('4')], [c('5', 'hearts')], [c('6', 'diamonds')]],
      platser: [
        [[c('7', 'diamonds')], [c('K')], [c('3')]],
        [[c('8', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
        [[c('8', 'diamonds')], [c('9', 'diamonds')], [c('J', 'diamonds')]],
      ],
      dragstapeln: [c('2', 'clubs'), c('A', 'clubs'), c('K', 'clubs')],
    });
    const { state, events } = act(before, { type: 'lägg-på', card: c('7'), player: 0, plats: 0 });
    const drawn = [c('K', 'clubs'), c('A', 'clubs')];
    expect(state.seddaKort).toEqual([]);
    expect(events).toContainEqual({ type: 'lade-på', player: 0, to: 0, plats: 0, card: c('7'), drew: 2 });
    for (const card of drawn) {
      expect(state.players[0].hand).toContainEqual(card);
      expect(JSON.stringify(events)).not.toContain(JSON.stringify(card));
      for (const viewer of [1, 2]) {
        expect(JSON.stringify(toPlayerView(state, viewer))).not.toContain(JSON.stringify(card));
      }
    }
  });

  it('lifts nobody\'s Klar and keeps the turn', () => {
    const state = prep({
      hands: [[c('5')], [c('7'), c('4')]],
      platser: [
        [[c('6')], [c('K')], [c('3')]],
        [[c('7', 'diamonds')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      dragstapeln: [c('Q', 'clubs'), c('Q', 'hearts')],
      klar: [true, false],
      turn: 1,
    });
    const { state: next, events } = act(state, { type: 'lägg-på', card: c('7'), player: 1, plats: 0 });
    expect(next.förberedelse!.klar).toEqual([true, false]);
    expect(next.turn).toBe(1);
    expect(events.some((e) => e.type === 'klar-hävt')).toBe(false);
  });
});

describe('taking cards up from your own plats (Q-17, Q-31)', () => {
  const base = () =>
    prep({
      hands: [[c('4'), c('5'), c('6')], [c('5', 'hearts')]],
      platser: [
        [[c('8'), c('8', 'hearts'), c('8', 'clubs')], [c('K')], [c('3')]],
        [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      dragstapeln: [c('Q', 'clubs')],
    });

  // A plats lists its cards bottom first: the last card is the top one.
  it('moves the top card into the hand, past 3, and draws nothing', () => {
    const once = act(base(), { type: 'ta-upp', card: c('8', 'clubs'), plats: 0 });
    expect(once.state.players[0].hand).toEqual([c('4'), c('5'), c('6'), c('8', 'clubs')]);
    expect(platserCards(once.state, 0)[0]).toEqual([c('8'), c('8', 'hearts')]);
    expect(once.events).toContainEqual({ type: 'tog-upp', player: 0, plats: 0, card: c('8', 'clubs') });

    const twice = act(once.state, { type: 'ta-upp', card: c('8', 'hearts'), plats: 0 }).state;
    expect(twice.players[0].hand).toHaveLength(5);
    expect(platserCards(twice, 0)[0]).toEqual([c('8')]);
    expect(twice.dragstapeln).toHaveLength(1);
  });

  it('takes only the top card of a plats, never one from beneath it', () => {
    const moves = förberedelseMoves(base(), 0).filter((m) => m.type === 'ta-upp');
    expect(moves).toEqual([
      { type: 'ta-upp', card: c('8', 'clubs'), plats: 0 },
      { type: 'ta-upp', card: c('K'), plats: 1 },
      { type: 'ta-upp', card: c('3'), plats: 2 },
    ]);
    expectRejected(base(), { type: 'ta-upp', card: c('8', 'hearts'), plats: 0 });
    expectRejected(base(), { type: 'ta-upp', card: c('8'), plats: 0 });
  });

  it('takes the last card of a plats too, leaving it empty over its dolt bordskort (Q-31)', () => {
    let state = base();
    for (const card of [c('8', 'clubs'), c('8', 'hearts'), c('8')]) {
      state = act(state, { type: 'ta-upp', card, plats: 0 }).state;
    }
    expect(state.players[0].hand).toEqual([c('4'), c('5'), c('6'), c('8', 'clubs'), c('8', 'hearts'), c('8')]);
    expect(platserOf(state.players[0])[0]).toEqual({ öppna: [], dolt: c('9', 'hearts') });
    expect(förberedelseMoves(state, 0).some((m) => m.type === 'ta-upp' && m.plats === 0)).toBe(false);
    expectRejected(state, { type: 'ta-upp', card: c('8'), plats: 0 });
  });

  it('is rejected for a card that is not on that plats', () => {
    expectRejected(base(), { type: 'ta-upp', card: c('8', 'clubs'), plats: 1 });
    expectRejected(base(), { type: 'ta-upp', card: c('7', 'hearts'), plats: 0 });
  });

  it('makes the card a sedda kort, recording who took it from where (F-8)', () => {
    const { state } = act(base(), { type: 'ta-upp', card: c('8', 'clubs'), plats: 0 });
    expect(state.seddaKort).toEqual([c('8', 'clubs')]);
    expect(state.förberedelse!.takenUp).toEqual([{ player: 0, plats: 0, card: c('8', 'clubs') }]);
  });
});

describe('an empty plats (Q-31)', () => {
  /** Player 0 is the human; plats 1 of theirs is empty. Player 1 is a bot. */
  const withEmpty = (o: { hand?: Card[]; dragstapeln?: Card[]; lays?: Lay[] } = {}) =>
    prep({
      hands: [o.hand ?? [c('4'), c('2'), c('10'), c('K', 'clubs')], [c('5', 'hearts')]],
      platser: [
        [[c('K')], [], [c('3')]],
        [[c('7', 'diamonds')], [c('4', 'diamonds')], [c('J', 'diamonds')]],
      ],
      dragstapeln: o.dragstapeln ?? [],
      lays: o.lays,
    });

  it('keeps the bookkeeping of the öppna bordskort when a plats is emptied, and shows the dolt beneath', () => {
    const before = prep({
      hands: [[c('4')], [c('5', 'hearts')]],
      platser: [
        [[c('K')], [c('8')], [c('3')]],
        [[c('7', 'diamonds')], [c('9', 'diamonds')], [c('J', 'diamonds')]],
      ],
    });
    const { state, events } = act(before, { type: 'ta-upp', card: c('8'), plats: 1 });
    const player = state.players[0];
    expect(player.hand).toEqual([c('4'), c('8')]);
    expect(player.öppnaBordskort).toEqual([c('K'), c('3')]);
    expect(player.platsOfÖppna).toEqual([0, 2]);
    expect(player.doldaBordskort).toEqual(before.players[0].doldaBordskort);
    expect(platserOf(player)[1]).toEqual({ öppna: [], dolt: c('J', 'hearts') });
    expect(toPlayerView(state, 0).platser[1]).toEqual({ öppna: [], harDoltBordskort: true });
    expect(toPlayerView(state, 1).opponents[0].platser[1]).toEqual({ öppna: [], harDoltBordskort: true });
    expect(state.seddaKort).toEqual([c('8')]);
    expect(state.förberedelse!.takenUp).toEqual([{ player: 0, plats: 1, card: c('8') }]);
    expect(events).toContainEqual({ type: 'tog-upp', player: 0, plats: 1, card: c('8') });
    expect(state.turn).toBe(0);
  });

  it('may leave every plats empty', () => {
    let state = prep({
      hands: [[c('4')], [c('5', 'hearts')]],
      platser: [
        [[c('K')], [c('8')], [c('3')]],
        [[c('7', 'diamonds')], [c('9', 'diamonds')], [c('J', 'diamonds')]],
      ],
    });
    for (const [card, plats] of [[c('K'), 0], [c('8'), 1], [c('3'), 2]] as [Card, number][]) {
      state = act(state, { type: 'ta-upp', card, plats }).state;
    }
    expect(platserCards(state, 0)).toEqual([[], [], []]);
    expect(state.players[0].öppnaBordskort).toEqual([]);
    expect(state.players[0].platsOfÖppna).toEqual([]);
    expect(state.players[0].hand).toEqual([c('4'), c('K'), c('8'), c('3')]);
  });

  it('takes any hand card of any rank, offered for every hand card', () => {
    const own = förberedelseMoves(withEmpty(), 0).filter((m) => m.type === 'lägg-på' && m.player === 0 && m.plats === 1);
    expect(sortedJson(own)).toEqual(
      sortedJson([c('4'), c('2'), c('10'), c('K', 'clubs')].map((card) => ({ type: 'lägg-på', card, player: 0, plats: 1 }))),
    );
    for (const card of [c('4'), c('2'), c('10'), c('K', 'clubs')]) {
      const { state } = act(withEmpty(), { type: 'lägg-på', card, player: 0, plats: 1 });
      expect(platserCards(state, 0)).toEqual([[c('K')], [card], [c('3')]]);
      expect(state.players[0].platsOfÖppna).toEqual([0, 1, 2]);
      expect(state.players[0].hand).not.toContainEqual(card);
    }
  });

  it('counts a card put on it as a lay on your own plats: it draws up to 3, and is not recorded (Q-29)', () => {
    const state = withEmpty({ hand: [c('4'), c('2')], dragstapeln: [c('Q', 'clubs'), c('A', 'clubs')] });
    const { state: next, events } = act(state, { type: 'lägg-på', card: c('4'), player: 0, plats: 1 });
    expect(next.players[0].hand).toEqual([c('2'), c('A', 'clubs'), c('Q', 'clubs')]);
    expect(next.dragstapeln).toEqual([]);
    expect(events).toContainEqual({ type: 'lade-på', player: 0, to: 0, plats: 1, card: c('4'), drew: 2 });
    expect(next.förberedelse!.lays).toEqual([]);
    expect(next.seddaKort).toEqual([]);
    expect(next.turn).toBe(0);
  });

  it('can be filled at the cap of lays on others', () => {
    const atCap = withEmpty({
      lays: Array.from({ length: 8 }, () => ({ from: 1, to: 0, plats: 0, card: c('K', 'diamonds') })),
    });
    const next = act(atCap, { type: 'lägg-på', card: c('4'), player: 0, plats: 1 }).state;
    expect(platserCards(next, 0)[1]).toEqual([c('4')]);
  });

  it('has no card to swap or take up', () => {
    const onIt = förberedelseMoves(withEmpty(), 0).filter((m) => (m.type === 'byt' || m.type === 'ta-upp') && m.plats === 1);
    expect(onIt).toEqual([]);
    expectRejected(withEmpty(), { type: 'byt', card: c('4'), plats: 1 });
    expectRejected(withEmpty(), { type: 'ta-upp', card: c('4'), plats: 1 });
  });

  it('takes no lay from an opponent, whatever the rank', () => {
    const state = prep({
      hands: [[c('4')], [c('3', 'hearts'), c('8', 'hearts'), c('2', 'hearts')]],
      platser: [
        [[c('K')], [], [c('3')]],
        [[c('7', 'diamonds')], [c('4', 'diamonds')], [c('J', 'diamonds')]],
      ],
      turn: 1,
    });
    const onEmpty = (m: FörberedelseMove) => m.type === 'lägg-på' && m.player === 0 && m.plats === 1;
    expect(förberedelseMoves(state, 1).some(onEmpty)).toBe(false);
    expect(förberedelseMovesForView(toPlayerView(state, 1)).some(onEmpty)).toBe(false);
    for (const card of [c('3', 'hearts'), c('8', 'hearts'), c('2', 'hearts')]) {
      expectRejected(state, { type: 'lägg-på', card, player: 0, plats: 1 });
    }
    // The plats beside it still takes a matching card.
    expect(hasMove(förberedelseMoves(state, 1), { type: 'lägg-på', card: c('3', 'hearts'), player: 0, plats: 2 })).toBe(true);
  });

  it('stops the human from saying Klar until it is filled', () => {
    const state = withEmpty();
    expect(hasMove(förberedelseMoves(state, 0), { type: 'klar' })).toBe(false);
    expect(hasMove(förberedelseMovesForView(toPlayerView(state, 0)), { type: 'klar' })).toBe(false);
    expectRejected(state, { type: 'klar' });

    const filled = act(state, { type: 'lägg-på', card: c('K', 'clubs'), player: 0, plats: 1 }).state;
    expect(hasMove(förberedelseMoves(filled, 0), { type: 'klar' })).toBe(true);
    expect(act(filled, { type: 'klar' }).state.förberedelse!.klar).toEqual([true, false]);
  });

  it('stops a bot from saying Klar until it is filled', () => {
    const state = prep({
      hands: [[c('4')], [c('5', 'hearts'), c('6', 'hearts')]],
      platser: [
        [[c('K')], [c('8')], [c('3')]],
        [[c('7', 'diamonds')], [], [c('J', 'diamonds')]],
      ],
      turn: 1,
    });
    expect(hasMove(förberedelseMoves(state, 1), { type: 'klar' })).toBe(false);
    expect(hasMove(förberedelseMovesForView(toPlayerView(state, 1)), { type: 'klar' })).toBe(false);
    expectRejected(state, { type: 'klar' });
  });

  it('cannot reach play: the last player to say Klar must fill it first', () => {
    const state = prep({
      hands: [[c('4'), c('5')], [c('5', 'hearts')]],
      platser: [
        [[c('K')], [], [c('3')]],
        [[c('7', 'diamonds')], [c('9', 'diamonds')], [c('J', 'diamonds')]],
      ],
      klar: [false, true],
    });
    expectRejected(state, { type: 'klar' });
    const filled = act(state, { type: 'lägg-på', card: c('5'), player: 0, plats: 1 }).state;
    const { state: after } = act(filled, { type: 'klar' });
    expect(after.phase).toBe('play');
    expect(platserOf(after.players[0]).map((p) => p.öppna)).toEqual([[c('K')], [c('5')], [c('3')]]);
  });
});

describe('never fewer hand cards than empty platser (Q-31, engine guarantee)', () => {
  /** Player 0, the human, has plats 1 empty unless `own` says otherwise; the opponent's plats 0 is a 7. */
  const short = (hand: Card[], dragstapeln: Card[], own: Card[][] = [[c('7', 'diamonds')], [], [c('3')]]) =>
    prep({
      hands: [hand, [c('5', 'hearts')]],
      platser: [own, [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]]],
      dragstapeln,
    });

  /** Neither offered from the state or the view, nor accepted. */
  function expectRefused(state: GameState, move: FörberedelseMove) {
    expectRejected(state, move);
    expect(hasMove(förberedelseMovesForView(toPlayerView(state, state.turn)), move)).toBe(false);
  }

  it('refuses a lay on an opponent that would leave fewer hand cards than empty platser', () => {
    expectRefused(short([c('7')], []), { type: 'lägg-på', card: c('7'), player: 1, plats: 0 });
  });

  it('allows that lay when the draw afterwards makes up for it', () => {
    const state = short([c('7')], [c('Q', 'clubs')]);
    const move: FörberedelseMove = { type: 'lägg-på', card: c('7'), player: 1, plats: 0 };
    expect(hasMove(förberedelseMovesForView(toPlayerView(state, 0)), move)).toBe(true);
    expect(act(state, move).state.players[0].hand).toEqual([c('Q', 'clubs')]);
  });

  it('allows a lay that leaves exactly as many hand cards as empty platser', () => {
    const next = act(short([c('7'), c('4')], []), { type: 'lägg-på', card: c('7'), player: 1, plats: 0 }).state;
    expect(next.players[0].hand).toEqual([c('4')]);
  });

  it('refuses a lay on your own plats that is not empty, on the same terms', () => {
    expectRefused(short([c('7')], []), { type: 'lägg-på', card: c('7'), player: 0, plats: 0 });
    expectRefused(short([c('7'), c('4')], [], [[c('7', 'diamonds')], [], []]), {
      type: 'lägg-på',
      card: c('7'),
      player: 0,
      plats: 0,
    });
  });

  it('always allows a card onto an empty plats', () => {
    const next = act(short([c('7')], []), { type: 'lägg-på', card: c('7'), player: 0, plats: 1 }).state;
    expect(platserCards(next, 0)).toEqual([[c('7', 'diamonds')], [c('7')], [c('3')]]);
    expect(next.players[0].hand).toEqual([]);
    expect(hasMove(förberedelseMoves(next, 0), { type: 'klar' })).toBe(true);
  });
});

describe('laying a hand card on an opponent (Q-8, Q-19)', () => {
  const base = (hand: Card[], opponentPlats: Card[]) =>
    prep({
      hands: [hand, [c('5', 'hearts')]],
      platser: [
        [[c('K')], [c('Q')], [c('3')]],
        [opponentPlats, [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      dragstapeln: [c('4', 'clubs'), c('6', 'clubs'), c('8', 'clubs')],
    });

  it.each(['7', '2', '10', 'A'] as Rank[])('accepts a %s on a plats of the same rank and records it', (rank) => {
    const { state, events } = act(base([c(rank), c('4'), c('5')], [c(rank, 'hearts')]), {
      type: 'lägg-på',
      card: c(rank),
      player: 1,
      plats: 0,
    });
    expect(platserCards(state, 1)[0]).toEqual([c(rank, 'hearts'), c(rank)]);
    expect(state.förberedelse!.lays).toEqual([{ from: 0, to: 1, plats: 0, card: c(rank) }]);
    expect(events).toContainEqual({ type: 'lade-på', player: 0, to: 1, plats: 0, card: c(rank), drew: 1 });
    expect(state.turn).toBe(0);
  });

  it('accepts a fourth card of a rank on one plats (F-5)', () => {
    const state = base([c('7'), c('4'), c('5')], [c('7', 'hearts'), c('7', 'clubs'), c('7', 'diamonds')]);
    const next = act(state, { type: 'lägg-på', card: c('7'), player: 1, plats: 0 }).state;
    expect(platserCards(next, 1)[0]).toHaveLength(4);
  });

  it('is rejected for a different rank, and only matching platser are offered', () => {
    const state = base([c('7'), c('4'), c('9')], [c('7', 'hearts')]);
    expectRejected(state, { type: 'lägg-på', card: c('4'), player: 1, plats: 0 });
    const onOthers = förberedelseMoves(state, 0).filter((m) => m.type === 'lägg-på' && m.player !== 0);
    expect(sortedJson(onOthers)).toEqual(
      sortedJson([
        { type: 'lägg-på', card: c('7'), player: 1, plats: 0 },
        { type: 'lägg-på', card: c('9'), player: 1, plats: 1 },
      ]),
    );
  });

  it('is rejected for a player or a plats that does not exist, or a card not in the hand', () => {
    const state = base([c('7'), c('4'), c('5')], [c('7', 'hearts')]);
    expectRejected(state, { type: 'lägg-på', card: c('7'), player: 2, plats: 0 });
    expectRejected(state, { type: 'lägg-på', card: c('7'), player: 1, plats: 3 });
    expectRejected(state, { type: 'lägg-på', card: c('7', 'diamonds'), player: 1, plats: 0 });
  });
});

describe('drawing after a lay on an opponent (Q-20)', () => {
  function lay(hand: Card[], dragstapeln: Card[]) {
    const state = prep({
      hands: [hand, [c('5', 'hearts')]],
      platser: [
        [[c('K')], [c('Q')], [c('3')]],
        [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      dragstapeln,
    });
    return act(state, { type: 'lägg-på', card: c('7'), player: 1, plats: 0 });
  }
  const pile = [c('4', 'clubs'), c('6', 'clubs'), c('8', 'clubs'), c('5', 'clubs')];
  const filler = [c('4'), c('5'), c('6'), c('8')];

  it('holding 3, draws 1 back up to 3, from the top of dragstapeln', () => {
    const { state, events } = lay([c('7'), c('4'), c('5')], pile);
    expect(state.players[0].hand).toEqual([c('4'), c('5'), c('5', 'clubs')]);
    expect(state.dragstapeln).toEqual(pile.slice(0, 3));
    expect(events).toContainEqual(expect.objectContaining({ type: 'lade-på', drew: 1 }));
  });

  it('holding 1, draws 3', () => {
    const { state } = lay([c('7')], pile);
    expect(state.players[0].hand).toHaveLength(3);
    expect(state.dragstapeln).toHaveLength(1);
  });

  it('holding 4, draws nothing', () => {
    const { state, events } = lay([c('7'), ...filler.slice(0, 3)], pile);
    expect(state.players[0].hand).toHaveLength(3);
    expect(state.dragstapeln).toHaveLength(4);
    expect(events).toContainEqual(expect.objectContaining({ type: 'lade-på', drew: 0 }));
  });

  it('holding 5, draws nothing and keeps 4', () => {
    const { state } = lay([c('7'), ...filler], pile);
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.dragstapeln).toHaveLength(4);
  });

  it('draws only what dragstapeln has left', () => {
    const { state } = lay([c('7')], [c('5', 'clubs')]);
    expect(state.players[0].hand).toEqual([c('5', 'clubs')]);
    expect(state.dragstapeln).toEqual([]);
  });

  it('with dragstapeln empty, the lay still stands', () => {
    const { state } = lay([c('7'), c('4'), c('5')], []);
    expect(state.players[0].hand).toEqual([c('4'), c('5')]);
    expect(platserCards(state, 1)[0]).toEqual([c('7', 'hearts'), c('7')]);
  });

  it('keeps the drawn card secret: it is not a sedda kort', () => {
    const { state } = lay([c('7'), c('4'), c('5')], pile);
    expect(state.seddaKort).toEqual([]);
  });
});

describe('Klar, and Klar lifted by a lay (Q-26, Q-30)', () => {
  /** Three players; 0 is the human. Each can lay a card on the next player's plats 0. */
  const base = (klar: boolean[], turn: PlayerId = 0) =>
    prep({
      hands: [
        [c('7', 'hearts'), c('4')],
        [c('8', 'hearts'), c('5', 'hearts')],
        [c('6', 'diamonds'), c('A', 'diamonds')],
      ],
      platser: [
        [[c('6')], [c('K')], [c('3')]],
        [[c('7')], [c('9', 'hearts')], [c('J', 'hearts')]],
        [[c('8')], [c('Q', 'diamonds')], [c('3', 'diamonds')]],
      ],
      dragstapeln: [c('4', 'clubs'), c('5', 'clubs'), c('6', 'clubs')],
      klar,
      turn,
    });

  it('lets every player who is not Klar act, whatever seat order or state.turn says (Q-30)', () => {
    for (const turn of [0, 1, 2]) {
      const state = base([false, false, false], turn);
      // Bot 2, the human, then bot 1: an order seat order would never give.
      let next = act(state, { type: 'byt', card: c('A', 'diamonds'), plats: 1 }, 2).state;
      next = act(next, { type: 'byt', card: c('4'), plats: 1 }, 0).state;
      next = act(next, { type: 'byt', card: c('5', 'hearts'), plats: 2 }, 1).state;
      expect(platserCards(next, 0)[1], `turn ${turn}`).toEqual([c('4')]);
      expect(platserCards(next, 1)[2], `turn ${turn}`).toEqual([c('5', 'hearts')]);
      expect(platserCards(next, 2)[1], `turn ${turn}`).toEqual([c('A', 'diamonds')]);
    }
  });

  it('offers a player who is Klar no moves at all, Klar included, and rejects theirs (Q-30)', () => {
    const state = base([false, true, false]);
    expect(förberedelseMoves(state, 1)).toEqual([]);
    expect(förberedelseMovesForView(toPlayerView(state, 1))).toEqual([]);
    expectRejected(state, { type: 'klar' }, 1);
    expectRejected(state, { type: 'byt', card: c('5', 'hearts'), plats: 2 }, 1);
    expectRejected(state, { type: 'lägg-på', card: c('8', 'hearts'), player: 2, plats: 0 }, 1);
    // Even when state.turn names them.
    expectRejected(base([false, true, false], 1), { type: 'klar' }, 1);
  });

  it('rejects a move by a player who does not exist', () => {
    expect(() => act(base([false, false, false]), { type: 'klar' }, 3)).toThrow();
    expect(() => act(base([false, false, false]), { type: 'klar' }, -1)).toThrow();
  });

  it('marks only the player who presses it, and passes no turn (Q-30)', () => {
    const swapped = act(base([false, false, false]), { type: 'byt', card: c('4'), plats: 1 }, 0).state;
    const { state, events } = act(swapped, { type: 'klar' }, 0);
    expect(events).toEqual([{ type: 'sa-klar', player: 0, forced: false }]);
    expect(state.förberedelse!.klar).toEqual([true, false, false]);
    expect(state.turn).toBe(swapped.turn);
    expect(state.phase).toBe('förberedelserundan');
    expect(förberedelseMoves(state, 0)).toEqual([]);
    expect(förberedelseMoves(state, 1).length).toBeGreaterThan(0);
    expect(förberedelseMoves(state, 2).length).toBeGreaterThan(0);
  });

  it('lifts nothing when the player laid on is not Klar', () => {
    // Player 1 lays on player 2, who has not said Klar yet.
    const { state, events } = act(
      base([true, false, false]),
      { type: 'lägg-på', card: c('8', 'hearts'), player: 2, plats: 0 },
      1,
    );
    expect(events.some((e) => e.type === 'klar-hävt')).toBe(false);
    expect(state.förberedelse!.klar).toEqual([true, false, false]);
  });

  it('lifts the Klar of a player who is laid on, who may act again at once with every move allowed', () => {
    // Player 2, not Klar, lays on player 0, who is.
    const laid = act(base([true, true, false]), { type: 'lägg-på', card: c('6', 'diamonds'), player: 0, plats: 0 }, 2);
    expect(laid.events).toContainEqual({ type: 'klar-hävt', player: 0, by: 2 });
    expect(laid.state.förberedelse!.klar).toEqual([false, true, false]);
    expect(laid.state.phase).toBe('förberedelserundan');

    // Player 0 may now do anything, laying on others included, while player 2 is still acting.
    const moves = förberedelseMoves(laid.state, 0);
    expect(hasMove(moves, { type: 'lägg-på', card: c('7', 'hearts'), player: 1, plats: 0 })).toBe(true);
    expect(hasMove(moves, { type: 'ta-upp', card: c('6', 'diamonds'), plats: 0 })).toBe(true);
    const back = act(laid.state, { type: 'ta-upp', card: c('6', 'diamonds'), plats: 0 }, 0).state;
    expect(back.players[0].hand).toContainEqual(c('6', 'diamonds'));

    // A lay by player 0 on player 1 lifts player 1's Klar in turn.
    const answered = act(back, { type: 'lägg-på', card: c('7', 'hearts'), player: 1, plats: 0 }, 0);
    expect(answered.events).toContainEqual({ type: 'klar-hävt', player: 1, by: 0 });
    expect(answered.state.förberedelse!.klar).toEqual([false, false, false]);
  });

  it('is not lifted by moves among a player\'s own cards', () => {
    const state = prep({
      hands: [[c('4')], [c('7', 'hearts'), c('5', 'hearts')]],
      platser: [
        [[c('6')], [c('K')], [c('3')]],
        [[c('7'), c('7', 'clubs')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      klar: [true, false],
    });
    let next = act(state, { type: 'lägg-på', card: c('7', 'hearts'), player: 1, plats: 0 }, 1).state;
    next = act(next, { type: 'ta-upp', card: c('7', 'hearts'), plats: 0 }, 1).state;
    next = act(next, { type: 'byt', card: c('5', 'hearts'), plats: 1 }, 1).state;
    expect(next.förberedelse!.klar).toEqual([true, false]);
  });

  it('follows Q-26 and Q-30 with everyone acting at once: the human, the bots, the human again, then play', () => {
    let state = base([false, false, false]);
    state = act(state, { type: 'lägg-på', card: c('8', 'hearts'), player: 2, plats: 0 }, 1).state; // bot 1 on bot 2
    state = act(state, { type: 'klar' }, 0).state; // the human, while both bots are still acting
    state = act(state, { type: 'lägg-på', card: c('6', 'diamonds'), player: 0, plats: 0 }, 2).state; // bot 2 on the human
    expect(state.förberedelse!.klar).toEqual([false, false, false]);
    state = act(state, { type: 'klar' }, 1).state; // bot 1
    state = act(state, { type: 'klar' }, 2).state; // bot 2
    expect(state.phase).toBe('förberedelserundan');
    expect(state.förberedelse!.klar).toEqual([false, true, true]);
    const { state: end, events } = act(state, { type: 'klar' }, 0); // the human, last
    expect(end.phase).toBe('play');
    expect(events[events.length - 1]).toEqual({ type: 'förberedelserundan-slut', starter: end.turn });
  });

  it('ends on whichever Klar makes everyone Klar, the human\'s or a bot\'s, and not before (Q-30)', () => {
    const notYet = act(base([false, false, false]), { type: 'klar' }, 1).state;
    expect(notYet.phase).toBe('förberedelserundan');

    for (const last of [0, 1, 2]) {
      const klar = [true, true, true];
      klar[last] = false;
      // state.turn names someone else: it decides nothing.
      const { state, events } = act(base(klar, (last + 1) % 3), { type: 'klar' }, last);
      expect(state.phase, `last ${last}`).toBe('play');
      expect(state.förberedelse!.klar).toEqual([true, true, true]);
      expect(events[0]).toEqual({ type: 'sa-klar', player: last, forced: false });
      expect(events[events.length - 1]).toEqual({ type: 'förberedelserundan-slut', starter: state.turn });
      expect(state.turn).toBe(startingPlayer(state.players));
      expect(state.hasChansatThisTurn).toBe(false);
    }
  });
});

describe('the caps that make the round end', () => {
  it('allows 4 lays on others per player at the table, for everyone together', () => {
    expect(LAYS_PER_PLAYER).toBe(4);
    expect(layCap(createGame({ playerNames: names(2), seed: 1 }))).toBe(8);
    expect(layCap(createGame({ playerNames: names(4), seed: 1 }))).toBe(16);
  });

  const atLays = (count: number) =>
    prep({
      hands: [[c('7'), c('8', 'clubs')], [c('5', 'hearts')]],
      platser: [
        [[c('8')], [c('K')], [c('3')]],
        [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      lays: Array.from({ length: count }, () => ({ from: 1, to: 0, plats: 1, card: c('K', 'diamonds') })),
    });

  it('accepts the last lay below the cap', () => {
    const state = atLays(7);
    expect(toPlayerView(state, 0).förberedelse!.laysLeft).toBe(1);
    expect(hasMove(förberedelseMoves(state, 0), { type: 'lägg-på', card: c('7'), player: 1, plats: 0 })).toBe(true);
    const next = act(state, { type: 'lägg-på', card: c('7'), player: 1, plats: 0 }).state;
    expect(next.förberedelse!.lays).toHaveLength(8);
    expect(toPlayerView(next, 1).förberedelse!.laysLeft).toBe(0);
  });

  it('at the cap, rejects lays on others but still allows own moves and Klar', () => {
    const state = atLays(8);
    const moves = förberedelseMoves(state, 0);
    expect(moves.some((m) => m.type === 'lägg-på' && m.player !== 0)).toBe(false);
    expect(hasMove(moves, { type: 'lägg-på', card: c('8', 'clubs'), player: 0, plats: 0 })).toBe(true);
    expect(hasMove(moves, { type: 'klar' })).toBe(true);
    expectRejected(state, { type: 'lägg-på', card: c('7'), player: 1, plats: 0 });
  });

  /** Swap the same two cards back and forth, `times` times. */
  function swapBackAndForth(state: GameState, times: number) {
    let next = state;
    let events: FörberedelseEvent[] = [];
    for (let i = 0; i < times; i++) {
      const card = i % 2 === 0 ? c('4', 'hearts') : c('K', 'hearts');
      ({ state: next, events } = act(next, { type: 'byt', card, plats: 1 }));
    }
    return { state: next, events };
  }
  const restless = (humans: PlayerId[]) =>
    prep({
      hands: [[c('5')], [c('4', 'hearts'), c('6', 'hearts')]],
      platser: [
        [[c('8')], [c('K')], [c('3')]],
        [[c('7', 'hearts')], [c('K', 'hearts')], [c('J', 'hearts')]],
      ],
      turn: 1,
      humans,
    });

  it(`lets a bot make ${BOT_ACTIONS_PER_TURN - 1} actions since its Klar and act on`, () => {
    expect(BOT_ACTIONS_PER_TURN).toBe(20);
    const { state } = swapBackAndForth(restless([0]), BOT_ACTIONS_PER_TURN - 1);
    expect(state.förberedelse!.klar).toEqual([false, false]);
    expect(state.förberedelse!.actionsSinceKlar).toEqual([0, BOT_ACTIONS_PER_TURN - 1]);
    expect(förberedelseMoves(state, 1).length).toBeGreaterThan(0);
  });

  it('presses Klar for a bot on its last allowed action since its Klar, and starts its count again', () => {
    const { state, events } = swapBackAndForth(restless([0]), BOT_ACTIONS_PER_TURN);
    expect(events).toContainEqual(expect.objectContaining({ type: 'bytte', player: 1 }));
    expect(events).toContainEqual({ type: 'sa-klar', player: 1, forced: true });
    expect(state.förberedelse!.klar).toEqual([false, true]);
    expect(state.förberedelse!.actionsSinceKlar).toEqual([0, 0]);
    expect(state.phase).toBe('förberedelserundan');
  });

  it('never limits the human (Q-15)', () => {
    const { state } = swapBackAndForth(restless([1]), BOT_ACTIONS_PER_TURN * 3);
    expect(state.förberedelse!.klar).toEqual([false, false]);
    expect(förberedelseMoves(state, 1).length).toBeGreaterThan(0);
  });

  /**
   * Three players, each able to swap the same two cards on plats 1 back and
   * forth: the human 5 and K, bot 1 4♥ and K♥, bot 2 4♦ and K♦. The human also
   * holds a 7 that fits bot 1's plats 0.
   */
  const threeRestless = () =>
    prep({
      hands: [[c('5'), c('7', 'clubs')], [c('4', 'hearts'), c('6', 'hearts')], [c('4', 'diamonds')]],
      platser: [
        [[c('8')], [c('K')], [c('3')]],
        [[c('7', 'hearts')], [c('K', 'hearts')], [c('J', 'hearts')]],
        [[c('7', 'diamonds')], [c('K', 'diamonds')], [c('J', 'diamonds')]],
      ],
    });
  const pairs: Record<PlayerId, [Card, Card]> = {
    0: [c('5'), c('K')],
    1: [c('4', 'hearts'), c('K', 'hearts')],
    2: [c('4', 'diamonds'), c('K', 'diamonds')],
  };
  /** One swap on plats 1 by `player`: out with whichever of their pair is in the hand. */
  function swapOnce(state: GameState, player: PlayerId) {
    const [a, b] = pairs[player];
    const card = state.players[player].hand.some((h) => h.rank === a.rank && h.suit === a.suit) ? a : b;
    return act(state, { type: 'byt', card, plats: 1 }, player);
  }

  it("counts each player's actions on their own: nobody's moves use up a bot's allowance (Q-30)", () => {
    let state = threeRestless();
    for (let i = 0; i < BOT_ACTIONS_PER_TURN - 1; i++) {
      for (const player of [1, 0, 2, 0]) {
        const { state: next, events } = swapOnce(state, player);
        expect(events.some((e) => e.type === 'sa-klar'), `step ${i}, player ${player}`).toBe(false);
        state = next;
      }
    }
    expect(state.förberedelse!.klar).toEqual([false, false, false]);
    expect(state.förberedelse!.actionsSinceKlar.slice(1)).toEqual([BOT_ACTIONS_PER_TURN - 1, BOT_ACTIONS_PER_TURN - 1]);

    // Bot 2's next action is its last: the engine presses Klar for bot 2 only.
    const two = swapOnce(state, 2);
    expect(two.events).toContainEqual({ type: 'sa-klar', player: 2, forced: true });
    expect(two.events.some((e) => e.type === 'sa-klar' && e.player !== 2)).toBe(false);
    expect(two.state.förberedelse!.klar).toEqual([false, false, true]);
    expect(two.state.förberedelse!.actionsSinceKlar[1]).toBe(BOT_ACTIONS_PER_TURN - 1);

    const one = swapOnce(two.state, 1);
    expect(one.events).toContainEqual({ type: 'sa-klar', player: 1, forced: true });
    expect(one.state.förberedelse!.klar).toEqual([false, true, true]);
    expect(one.state.phase).toBe('förberedelserundan');
  });

  it("starts a bot's count again at its own Klar, and a lifted Klar gives it a full allowance", () => {
    let state = threeRestless();
    for (let i = 0; i < 10; i++) state = swapOnce(state, 1).state;
    expect(state.förberedelse!.actionsSinceKlar[1]).toBe(10);
    state = act(state, { type: 'klar' }, 1).state;
    expect(state.förberedelse!.actionsSinceKlar[1]).toBe(0);

    // The human lays on bot 1: its Klar is lifted, its count still 0.
    const lifted = act(state, { type: 'lägg-på', card: c('7', 'clubs'), player: 1, plats: 0 }, 0);
    expect(lifted.events).toContainEqual({ type: 'klar-hävt', player: 1, by: 0 });
    state = lifted.state;
    expect(state.förberedelse!.actionsSinceKlar[1]).toBe(0);

    for (let i = 0; i < BOT_ACTIONS_PER_TURN - 1; i++) {
      const { state: next, events } = swapOnce(state, 1);
      expect(events.some((e) => e.type === 'sa-klar'), `action ${i + 1}`).toBe(false);
      state = next;
    }
    expect(swapOnce(state, 1).events).toContainEqual({ type: 'sa-klar', player: 1, forced: true });
  });

  it("leaves a bot's count alone when someone lays on it while it is not Klar", () => {
    let state = threeRestless();
    for (let i = 0; i < 10; i++) state = swapOnce(state, 1).state;
    state = act(state, { type: 'lägg-på', card: c('7', 'clubs'), player: 1, plats: 0 }, 0).state;
    expect(state.förberedelse!.actionsSinceKlar[1]).toBe(10);
  });

  /** Bot 1 on its last allowed action; `platser` are its own. */
  const lastAction = (o: { hand: Card[]; platser: Card[][]; dragstapeln?: Card[]; klar?: boolean[]; humans?: PlayerId[] }) =>
    prep({
      hands: [[c('5')], o.hand],
      platser: [[[c('8')], [c('K')], [c('3')]], o.platser],
      dragstapeln: o.dragstapeln ?? [],
      klar: o.klar,
      humans: o.humans ?? [0],
      turn: 1,
      actionsSinceKlar: [0, BOT_ACTIONS_PER_TURN - 1],
    });

  it('fills an emptied plats with the first hand card before it presses Klar for a bot (Q-31)', () => {
    const before = lastAction({
      hand: [c('4', 'hearts'), c('6', 'hearts')],
      platser: [[c('7', 'hearts')], [c('K', 'hearts')], [c('J', 'hearts')]],
      dragstapeln: [c('Q', 'clubs'), c('Q', 'diamonds')],
    });
    const { state, events } = act(before, { type: 'ta-upp', card: c('J', 'hearts'), plats: 2 });
    expect(events).toEqual([
      { type: 'tog-upp', player: 1, plats: 2, card: c('J', 'hearts') },
      // A lay on its own plats, so it draws up to 3 (Q-29).
      { type: 'lade-på', player: 1, to: 1, plats: 2, card: c('4', 'hearts'), drew: 1 },
      { type: 'sa-klar', player: 1, forced: true },
    ]);
    expect(platserCards(state, 1)).toEqual([[c('7', 'hearts')], [c('K', 'hearts')], [c('4', 'hearts')]]);
    expect(state.players[1].hand).toEqual([c('6', 'hearts'), c('J', 'hearts'), c('Q', 'diamonds')]);
    expect(state.dragstapeln).toEqual([c('Q', 'clubs')]);
    expect(state.förberedelse!.lays).toEqual([]);
    expect(state.förberedelse!.klar).toEqual([false, true]);
  });

  it('fills every empty plats, lowest plats first, each with the hand\'s first card at that moment (Q-31)', () => {
    const before = lastAction({
      hand: [c('4', 'hearts'), c('6', 'hearts'), c('8', 'hearts')],
      platser: [[c('7', 'hearts')], [], [c('J', 'hearts')]],
    });
    const { state, events } = act(before, { type: 'ta-upp', card: c('J', 'hearts'), plats: 2 });
    expect(events).toEqual([
      { type: 'tog-upp', player: 1, plats: 2, card: c('J', 'hearts') },
      { type: 'lade-på', player: 1, to: 1, plats: 1, card: c('4', 'hearts'), drew: 0 },
      { type: 'lade-på', player: 1, to: 1, plats: 2, card: c('6', 'hearts'), drew: 0 },
      { type: 'sa-klar', player: 1, forced: true },
    ]);
    expect(platserCards(state, 1)).toEqual([[c('7', 'hearts')], [c('4', 'hearts')], [c('6', 'hearts')]]);
    expect(state.players[1].hand).toEqual([c('8', 'hearts'), c('J', 'hearts')]);
    expect(state.förberedelse!.klar).toEqual([false, true]);
  });

  it('ends the round with every plats filled when the forced Klar is the last one (Q-31)', () => {
    const before = lastAction({
      hand: [c('4', 'hearts')],
      platser: [[c('7', 'hearts')], [c('K', 'hearts')], [c('J', 'hearts')]],
      klar: [true, false],
    });
    const { state, events } = act(before, { type: 'ta-upp', card: c('K', 'hearts'), plats: 1 });
    expect(platserCards(state, 1)).toEqual([[c('7', 'hearts')], [c('4', 'hearts')], [c('J', 'hearts')]]);
    expect(state.phase).toBe('play');
    expect(events).toContainEqual({ type: 'förberedelserundan-slut', starter: state.turn });
  });

  it('never fills a plats for the human (Q-15)', () => {
    const before = lastAction({
      hand: [c('4', 'hearts')],
      platser: [[c('7', 'hearts')], [c('K', 'hearts')], [c('J', 'hearts')]],
      humans: [1],
    });
    const { state, events } = act(before, { type: 'ta-upp', card: c('K', 'hearts'), plats: 1 });
    expect(events).toEqual([{ type: 'tog-upp', player: 1, plats: 1, card: c('K', 'hearts') }]);
    expect(platserCards(state, 1)[1]).toEqual([]);
    expect(state.förberedelse!.klar).toEqual([false, false]);
  });

  it('ends every round, however restless the bots are and however their actions interleave, and breaks no rule on the way', () => {
    // Steps that leave some plats empty, so the run is known to exercise Q-31.
    let emptied = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const players = 2 + (seed % 3);
      const rng = seededRng(seed);
      const dealt = createGame({ playerNames: names(players), seed, humanIndex: -1, förberedelserundan: true });
      expect(dealt.phase).toBe('förberedelserundan');
      const bound = (players + layCap(dealt)) * BOT_ACTIONS_PER_TURN;
      let state = dealt;
      let steps = 0;

      while (state.phase === 'förberedelserundan') {
        expect(steps, `seed ${seed} did not end within ${bound} moves`).toBeLessThan(bound);
        const before = structuredClone(state);
        const next = restlessStep(state, rng, seed % 2 === 0 ? 1_000_000 : 8).state;
        expect(state, 'the input state was mutated').toEqual(before);
        expectWellFormed(next, dealt);
        expect(next.förberedelse!.lays.length).toBeLessThanOrEqual(layCap(dealt));
        if (next.players.some((p) => platserOf(p).some((plats) => plats.öppna.length === 0))) emptied++;
        state = next;
        steps++;
      }
    }
    expect(emptied, 'no restless bot ever emptied a plats').toBeGreaterThan(0);
  }, 120_000);
});

describe('after förberedelserundan', () => {
  it('lets the lowest hand card start, as the hands are when the round ends (Q-21)', () => {
    // Player 1 holds the lowest card, the 3, and swaps it away before saying Klar.
    const state = prep({
      hands: [
        [c('5'), c('K'), c('A')],
        [c('3', 'hearts'), c('6', 'hearts'), c('7', 'hearts')],
        [c('8', 'diamonds'), c('9', 'diamonds'), c('J', 'diamonds')],
      ],
      platser: [
        [[c('6')], [c('Q')], [c('4')]],
        [[c('K', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
        [[c('8')], [c('Q', 'diamonds')], [c('3', 'diamonds')]],
      ],
      klar: [true, false, true],
      turn: 1,
    });
    expect(startingPlayer(state.players)).toBe(1);
    const swapped = act(state, { type: 'byt', card: c('3', 'hearts'), plats: 0 }).state;
    const { state: after, events } = act(swapped, { type: 'klar' });
    expect(after.phase).toBe('play');
    expect(after.turn).toBe(0);
    expect(events).toContainEqual({ type: 'förberedelserundan-slut', starter: 0 });
  });

  it('breaks a tie on the next lowest card, counting every card in a hand of more than 3', () => {
    const state = prep({
      hands: [
        [c('5'), c('K'), c('A'), c('6')],
        [c('5', 'hearts'), c('7', 'hearts'), c('8', 'hearts')],
      ],
      platser: [
        [[c('6', 'clubs')], [c('Q')], [c('4')]],
        [[c('K', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      klar: [true, false],
      turn: 1,
    });
    expect(act(state, { type: 'klar' }).state.turn).toBe(0);
  });

  /**
   * Q-28: when the round ends, every hand below 3 draws up to 3. Player 1 says
   * the last Klar. Hands: player 0 holds 1 card, player 1 holds 3, player 2
   * holds 2. Without the refill, player 1's 4 would be the lowest hand card.
   */
  const endingShort = (dragstapeln: Card[]) =>
    prep({
      hands: [[c('K')], [c('A', 'hearts'), c('4', 'hearts'), c('K', 'hearts')], [c('8', 'diamonds'), c('K', 'diamonds')]],
      platser: [
        [[c('7')], [c('8')], [c('10')]],
        [[c('7', 'hearts')], [c('8', 'hearts')], [c('10', 'hearts')]],
        [[c('7', 'diamonds')], [c('5', 'diamonds')], [c('10', 'diamonds')]],
      ],
      dragstapeln,
      klar: [true, false, true],
      turn: 1,
    });

  it('refills every hand below 3 when the round ends, in seat order from seat 0, from the end of dragstapeln (Q-28)', () => {
    const { state, events } = act(endingShort([c('2', 'clubs'), c('3', 'clubs'), c('5', 'clubs'), c('6', 'clubs')]), {
      type: 'klar',
    });
    expect(state.phase).toBe('play');
    expect(state.players[0].hand).toEqual([c('K'), c('6', 'clubs'), c('5', 'clubs')]);
    expect(state.players[1].hand).toEqual([c('A', 'hearts'), c('4', 'hearts'), c('K', 'hearts')]);
    expect(state.players[2].hand).toEqual([c('8', 'diamonds'), c('K', 'diamonds'), c('3', 'clubs')]);
    expect(state.dragstapeln).toEqual([c('2', 'clubs')]);
    expect(events.filter((e) => e.type === 'fyllde-på')).toEqual([
      { type: 'fyllde-på', player: 0, drew: 2 },
      { type: 'fyllde-på', player: 2, drew: 1 },
    ]);
  });

  it('refills before the starter is chosen, so the drawn cards count (Q-28)', () => {
    const { state, events } = act(endingShort([c('2', 'clubs'), c('3', 'clubs'), c('5', 'clubs'), c('6', 'clubs')]), {
      type: 'klar',
    });
    // Player 2 drew the 3, the lowest card at the table.
    expect(state.turn).toBe(2);
    expect(events).toContainEqual({ type: 'förberedelserundan-slut', starter: 2 });
  });

  it('refills only as far as dragstapeln lasts (Q-28)', () => {
    const { state, events } = act(endingShort([c('3', 'clubs')]), { type: 'klar' });
    expect(state.players[0].hand).toEqual([c('K'), c('3', 'clubs')]);
    expect(state.players[2].hand).toEqual([c('8', 'diamonds'), c('K', 'diamonds')]);
    expect(state.dragstapeln).toEqual([]);
    expect(events.filter((e) => e.type === 'fyllde-på')).toEqual([{ type: 'fyllde-på', player: 0, drew: 1 }]);
    expect(state.turn).toBe(0);
  });

  it('refills nothing when dragstapeln is empty (Q-28)', () => {
    const { state, events } = act(endingShort([]), { type: 'klar' });
    expect(state.players[0].hand).toEqual([c('K')]);
    expect(events.some((e) => e.type === 'fyllde-på')).toBe(false);
    expect(state.phase).toBe('play');
  });

  it('keeps the refilled cards secret: not sedda kort, in no other view, and only a count in events (Q-28)', () => {
    const { state, events } = act(endingShort([c('2', 'clubs'), c('3', 'clubs'), c('5', 'clubs'), c('6', 'clubs')]), {
      type: 'klar',
    });
    const drawn = { 0: [c('6', 'clubs'), c('5', 'clubs')], 2: [c('3', 'clubs')] } as Record<number, Card[]>;
    expect(state.seddaKort).toEqual([]);
    const serialisedEvents = JSON.stringify(events);
    for (const [owner, cards] of Object.entries(drawn)) {
      for (const card of cards) {
        expect(serialisedEvents).not.toContain(JSON.stringify(card));
        for (const viewer of [0, 1, 2].filter((id) => id !== Number(owner))) {
          expect(JSON.stringify(toPlayerView(state, viewer))).not.toContain(JSON.stringify(card));
        }
      }
    }
  });

  it('leaves the cards exactly as dealt, and the same starter, when everyone says Klar at once', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const players = 2 + (seed % 3);
      const without = createGame({ playerNames: names(players), seed });
      const dealt = createGame({ playerNames: names(players), seed, förberedelserundan: true });
      expect(dealt.phase).toBe('förberedelserundan');
      const after = everyoneKlar(dealt);
      expect(after.phase).toBe('play');
      expect(after.players).toEqual(without.players);
      expect(after.dragstapeln).toEqual(without.dragstapeln);
      expect(after.seddaKort).toEqual([]);
      expect(after.turn).toBe(without.turn);
    }
  });

  const playing = (platser: Card[][], högen: Card[] = []) =>
    prep({
      hands: [[], [c('3', 'hearts')]],
      platser: [platser, [[c('K', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]]],
      dolda: [[c('4', 'clubs'), c('5', 'clubs'), c('6', 'clubs')], [c('4', 'hearts'), c('5', 'hearts'), c('6', 'hearts')]],
      högen,
      klar: [true, true],
      phase: 'play',
    });

  it('plays the cards of several platser like öppna bordskort of one rank: one to all of them (Q-9, Q-18)', () => {
    const state = playing([[c('7'), c('7', 'hearts')], [c('7', 'clubs')], [c('K')]]);
    const sevens = legalMoves(state, 0).filter((m) => m.type === 'play' && m.rank === '7');
    expect(sevens).toEqual([1, 2, 3].map((count) => ({ type: 'play', rank: '7', count })));
  });

  it('burns högen when four öppna bordskort of one rank are played together, and the player plays again', () => {
    const state = playing([[c('7'), c('7', 'hearts')], [c('7', 'clubs')], [c('7', 'diamonds')]], [c('5', 'diamonds')]);
    const { state: next, events } = applyMove(state, { type: 'play', rank: '7', count: 4 });
    expect(events).toContainEqual(expect.objectContaining({ type: 'brände-högen', reason: 'fyra-lika' }));
    expect(next.turn).toBe(0);
  });

  it('takes played cards off the platser they lie on, lowest plats first, and shows the dolt beneath an emptied plats', () => {
    const state = playing([[c('7')], [c('7', 'hearts'), c('7', 'clubs')], [c('K')]]);
    const next = applyMove(state, { type: 'play', rank: '7', count: 2 }).state;
    expect(platserOf(next.players[0])).toEqual([
      { öppna: [], dolt: c('4', 'clubs') },
      { öppna: [c('7', 'clubs')], dolt: c('5', 'clubs') },
      { öppna: [c('K')], dolt: c('6', 'clubs') },
    ]);
    expect(next.players[0].platsOfÖppna).toEqual([1, 2]);
    expect(toPlayerView(next, 1).opponents[0].platser).toEqual([
      { öppna: [], harDoltBordskort: true },
      { öppna: [c('7', 'clubs')], harDoltBordskort: true },
      { öppna: [c('K')], harDoltBordskort: true },
    ]);
  });

  it('removes a turned dolt bordskort from the plats it lay under', () => {
    const state = playing([[], [], []]);
    const next = applyMove(state, { type: 'vänd', index: 1 }).state;
    expect(next.players[0].doldaBordskort).toEqual([c('4', 'clubs'), c('6', 'clubs')]);
    expect(next.players[0].platsOfDolda).toEqual([0, 2]);
    expect(platserOf(next.players[0])[1]).toEqual({ öppna: [], dolt: null });
    expect(toPlayerView(next, 0).platser[1]).toEqual({ öppna: [], harDoltBordskort: false });
  });
});

describe('what a PlayerView shows of förberedelserundan', () => {
  const state = () =>
    prep({
      hands: [[c('4'), c('5')], [c('8', 'hearts'), c('6', 'hearts'), c('Q', 'hearts')]],
      platser: [
        [[c('8'), c('8', 'clubs')], [c('K')], [c('3')]],
        [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
      ],
      dragstapeln: [c('2', 'clubs')],
      klar: [true, false],
      turn: 1,
      lays: [{ from: 1, to: 0, plats: 0, card: c('8', 'clubs') }],
      takenUp: [{ player: 1, plats: 0, card: c('Q', 'hearts') }],
    });

  it('shows the phase, who may act, every plats with every card, Klar, lays and cards taken up', () => {
    const view = toPlayerView(state(), 0);
    expect(view.phase).toBe('förberedelserundan');
    expect(view.isMyTurn).toBe(false);
    expect(view.platser).toEqual([
      { öppna: [c('8'), c('8', 'clubs')], harDoltBordskort: true },
      { öppna: [c('K')], harDoltBordskort: true },
      { öppna: [c('3')], harDoltBordskort: true },
    ]);
    expect(view.opponents[0].platser).toEqual([
      { öppna: [c('7', 'hearts')], harDoltBordskort: true },
      { öppna: [c('9', 'hearts')], harDoltBordskort: true },
      { öppna: [c('J', 'hearts')], harDoltBordskort: true },
    ]);
    expect(view.opponents[0].handCount).toBe(3);
    expect(view.förberedelse).toEqual({
      klar: [true, false],
      lays: [{ from: 1, to: 0, plats: 0, card: c('8', 'clubs') }],
      takenUp: [{ player: 1, plats: 0, card: c('Q', 'hearts') }],
      laysLeft: layCap(state()) - 1,
    });
    expect(toPlayerView(state(), 1).isMyTurn).toBe(true);
  });

  it('sets isMyTurn for every player who is not Klar, whatever state.turn says, and for nobody who is (Q-30)', () => {
    const three = (turn: PlayerId) =>
      prep({
        hands: [[c('4')], [c('5', 'hearts')], [c('6', 'diamonds')]],
        platser: [
          [[c('8')], [c('K')], [c('3')]],
          [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
          [[c('7', 'diamonds')], [c('9', 'diamonds')], [c('J', 'diamonds')]],
        ],
        klar: [false, true, false],
        turn,
      });
    for (const turn of [0, 1, 2]) {
      expect([0, 1, 2].map((id) => toPlayerView(three(turn), id).isMyTurn), `turn ${turn}`).toEqual([true, false, true]);
    }

    // Once play starts, isMyTurn follows the turn again.
    const after = act(three(0), { type: 'klar' }, 0).state;
    const ended = act(after, { type: 'klar' }, 2).state;
    expect(ended.phase).toBe('play');
    expect([0, 1, 2].map((id) => toPlayerView(ended, id).isMyTurn)).toEqual([0, 1, 2].map((id) => id === ended.turn));
  });

  it('keeps the record of cards taken up once play has started (F-8)', () => {
    const after = everyoneKlar(createGame({ playerNames: names(2), seed: 5, förberedelserundan: true }));
    expect(toPlayerView(after, 1).förberedelse).toEqual({ klar: [true, true], lays: [], takenUp: [], laysLeft: 8 });
    expect(toPlayerView(createGame({ playerNames: names(2), seed: 5 }), 1).förberedelse).toBeNull();
  });

  it('keeps the card drawn after a lay secret from everyone but the one who drew it', () => {
    const before = prep({
      hands: [[c('7'), c('4'), c('5')], [c('5', 'hearts')], [c('6', 'diamonds')]],
      platser: [
        [[c('K')], [c('Q')], [c('3')]],
        [[c('7', 'hearts')], [c('9', 'hearts')], [c('J', 'hearts')]],
        [[c('8', 'diamonds')], [c('9', 'diamonds')], [c('J', 'diamonds')]],
      ],
      dragstapeln: [c('2', 'clubs'), c('A', 'clubs')],
    });
    const { state, events } = act(before, { type: 'lägg-på', card: c('7'), player: 1, plats: 0 });
    const drawn = c('A', 'clubs');
    expect(state.players[0].hand).toContainEqual(drawn);
    expect(JSON.stringify(events)).not.toContain(JSON.stringify(drawn));
    for (const viewer of [1, 2]) {
      expect(JSON.stringify(toPlayerView(state, viewer))).not.toContain(JSON.stringify(drawn));
    }
  });

  it('never contains a hidden card, at any point of a round', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const players = 2 + (seed % 3);
      const rng = seededRng(seed);
      let state = createGame({ playerNames: names(players), seed, humanIndex: -1, förberedelserundan: true });
      expect(state.phase).toBe('förberedelserundan');

      for (let step = 0; state.phase === 'förberedelserundan'; step++) {
        if (step % 5 === 0) {
          const public_ = new Set(state.förberedelse!.takenUp.map((t) => cardId(t.card)));
          for (const viewer of state.players) {
            const serialised = JSON.stringify(toPlayerView(state, viewer.id));
            const hidden = [
              ...state.dragstapeln,
              ...state.players.flatMap((p) => p.doldaBordskort),
              ...state.players
                .filter((p) => p.id !== viewer.id)
                .flatMap((p) => p.hand)
                .filter((card) => !public_.has(cardId(card))),
            ];
            for (const card of hidden) {
              expect(serialised, `seed ${seed}, step ${step}: ${cardId(card)} leaked`).not.toContain(JSON.stringify(card));
            }
          }
        }
        state = restlessStep(state, rng, 6).state;
      }
    }
  });

  it('offers the same moves from the view as from the state, whoever is looking, Klar or not', () => {
    let klarSeen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const rng = seededRng(seed);
      let state = createGame({ playerNames: names(3), seed, humanIndex: -1, förberedelserundan: true });
      expect(state.phase).toBe('förberedelserundan');
      for (let step = 0; step < 30 && state.phase === 'förberedelserundan'; step++) {
        for (const player of state.players) {
          const view = toPlayerView(state, player.id);
          expect(sortedJson(förberedelseMovesForView(view))).toEqual(sortedJson(förberedelseMoves(state, player.id)));
          if (state.förberedelse!.klar[player.id]) {
            expect(förberedelseMoves(state, player.id)).toEqual([]);
            klarSeen++;
          }
        }
        state = restlessStep(state, rng, 10).state;
      }
    }
    expect(klarSeen, 'no player was ever Klar during the run').toBeGreaterThan(0);
  });
});

describe('thirty full games with förberedelserundan', () => {
  it('always reach an end, with one skitgubbe and every card accounted for', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const players = 2 + (seed % 3);
      const level = ((seed % 5) + 1) as BotLevel;
      const rng = seededRng(seed);
      let state = createGame({ playerNames: names(players), seed, humanIndex: -1, förberedelserundan: true });
      expect(state.phase).toBe('förberedelserundan');

      while (state.phase === 'förberedelserundan') state = restlessStep(state, rng, 6).state;
      expect(cardCount(state)).toBe(52);

      for (let move = 0; move < 5000 && !gameIsOver(state); move++) {
        state = applyMove(state, decideMove(toPlayerView(state, state.turn), level, rng)).state;
      }

      expect(gameIsOver(state), `seed ${seed} never finished`).toBe(true);
      expect(skitgubbe(state)).not.toBeNull();
      expect(state.finishOrder).toHaveLength(players - 1);
      expect(cardCount(state), `seed ${seed} lost cards`).toBe(52);
    }
  });
});
