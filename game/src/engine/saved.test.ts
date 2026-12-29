import { describe, expect, it } from 'vitest';
import { Card, Rank, Suit } from './cards';
import { applyFörberedelseMove } from './forberedelse';
import { applyMove, legalMoves } from './moves';
import { createGame } from './state';
import { restoreGame } from './saved';

const c = (rank: Rank, suit: Suit = 'spades'): Card => ({ rank, suit });

/**
 * A game as the version before förberedelserundan saved it under
 * `skitgubbe:game:v1`: no phase, no förberedelse, no platser. Mid-game: player
 * 0 has played two of their öppna bordskort, player 1 one dolt bordskort.
 */
function v1Save() {
  return {
    players: [
      {
        id: 0,
        name: 'Du',
        isBot: false,
        hand: [c('5'), c('9')],
        öppnaBordskort: [c('K')],
        doldaBordskort: [c('3'), c('4'), c('6')],
        finishedAt: null,
      },
      {
        id: 1,
        name: 'Bot 1',
        isBot: true,
        hand: [],
        öppnaBordskort: [],
        doldaBordskort: [c('7', 'hearts'), c('8', 'hearts')],
        finishedAt: null,
      },
    ],
    högen: [c('4', 'hearts')],
    dragstapeln: [],
    removed: [],
    seddaKort: [c('4', 'hearts')],
    turn: 0,
    hasChansatThisTurn: false,
    finishOrder: [],
    seed: 42,
  };
}

describe('restoring a saved game', () => {
  it('migrates a game saved before förberedelserundan existed, which is always in play', () => {
    const raw = v1Save();
    const state = restoreGame(JSON.parse(JSON.stringify(raw)));
    expect(state).not.toBeNull();
    expect(state!.phase).toBe('play');
    expect(state!.förberedelse).toBeNull();
    expect(state!.players[0].platsOfÖppna).toEqual([0]);
    expect(state!.players[0].platsOfDolda).toEqual([0, 1, 2]);
    expect(state!.players[1].platsOfÖppna).toEqual([]);
    expect(state!.players[1].platsOfDolda).toEqual([0, 1]);

    // Nothing else changes.
    expect(state!.players.map((p) => p.hand)).toEqual(raw.players.map((p) => p.hand));
    expect(state!.players.map((p) => p.öppnaBordskort)).toEqual(raw.players.map((p) => p.öppnaBordskort));
    expect(state!.players.map((p) => p.doldaBordskort)).toEqual(raw.players.map((p) => p.doldaBordskort));
    expect(state!.högen).toEqual(raw.högen);
    expect(state!.turn).toBe(0);
  });

  it('lets a migrated game go on being played', () => {
    const state = restoreGame(v1Save())!;
    expect(legalMoves(state, 0)).toContainEqual({ type: 'play', rank: '5', count: 1 });
    const next = applyMove(state, { type: 'play', rank: '9', count: 1 }).state;
    expect(next.turn).toBe(1);
    expect(applyMove(next, { type: 'vänd', index: 1 }).state.players[1].platsOfDolda).toEqual([0]);
  });

  it('resumes a game saved during förberedelserundan exactly where it was', () => {
    let state = createGame({ playerNames: ['Du', 'Bot 1', 'Bot 2'], seed: 9, förberedelserundan: true });
    state = applyFörberedelseMove(state, { type: 'klar' }).state;
    const card = state.players[1].hand[0];
    state = applyFörberedelseMove(state, { type: 'byt', card, plats: 2 }).state;

    const restored = restoreGame(JSON.parse(JSON.stringify(state)));
    expect(restored).toEqual(state);
    expect(applyFörberedelseMove(restored!, { type: 'klar' }).state.turn).toBe(2);
  });

  it('resumes a game saved during förberedelserundan with an empty plats (Q-31)', () => {
    let state = createGame({ playerNames: ['Du', 'Bot 1'], seed: 9, förberedelserundan: true });
    const card = state.players[0].öppnaBordskort[1];
    state = applyFörberedelseMove(state, { type: 'ta-upp', card, plats: 1 }).state;
    expect(state.players[0].platsOfÖppna).toEqual([0, 2]);

    const restored = restoreGame(JSON.parse(JSON.stringify(state)));
    expect(restored).toEqual(state);
    const filled = applyFörberedelseMove(restored!, { type: 'lägg-på', card: restored!.players[0].hand[0], player: 0, plats: 1 }).state;
    expect(filled.players[0].platsOfÖppna).toEqual([0, 1, 2]);
  });

  it('resumes a game saved in play after förberedelserundan', () => {
    let state = createGame({ playerNames: ['Du', 'Bot 1'], seed: 10, förberedelserundan: true });
    state = applyFörberedelseMove(state, { type: 'klar' }).state;
    state = applyFörberedelseMove(state, { type: 'klar' }).state;
    expect(restoreGame(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it.each([
    ['nothing', null],
    ['undefined', undefined],
    ['a number', 42],
    ['a string', 'skitgubbe'],
    ['an empty object', {}],
    ['no players', { ...v1Save(), players: [] }],
    ['a player without cards', { ...v1Save(), players: [{ id: 0 }] }],
    ['a hand that is not a list', { ...v1Save(), players: [{ ...v1Save().players[0], hand: 'K' }, v1Save().players[1]] }],
    [
      'platser that do not match the öppna bordskort',
      {
        ...v1Save(),
        phase: 'play',
        förberedelse: null,
        players: v1Save().players.map((p) => ({ ...p, platsOfÖppna: [0, 1, 2], platsOfDolda: [0, 1, 2] })),
      },
    ],
    ['an unknown phase', { ...v1Save(), phase: 'later', förberedelse: null }],
  ])('discards %s instead of crashing', (_, raw) => {
    expect(restoreGame(raw)).toBeNull();
  });

  it('does not change what it was given', () => {
    const raw = v1Save();
    const copy = JSON.parse(JSON.stringify(raw));
    restoreGame(raw);
    expect(raw).toEqual(copy);
  });
});
