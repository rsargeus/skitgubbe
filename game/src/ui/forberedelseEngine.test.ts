import { describe, expect, it } from 'vitest';
import { decideFörberedelseMove } from '../bots/forberedelse';
import { FörberedelseMove } from '../engine/forberedelse';
import { GameState } from '../engine/state';
import { toPlayerView } from '../engine/view';
import { förberedelseMovesForView } from '../engine/viewMoves';
import { applyPrepMove, prepMovesFor, prepViewFor } from './forberedelseEngine';
import { card, prepState } from './forberedelseFixtures';

/**
 * Q-30: every player acts at the same time in förberedelserundan. These
 * tests pin the API the UI needs from the engine (S-016.10), through the
 * UI's adapter. Nothing here changes a rule of the round; only who may act,
 * and when.
 */

function table(over: Partial<Parameters<typeof prepState>[0]> = {}): GameState {
  return prepState({
    human: { hand: 'K♥ 7♣ 4♦', platser: ['7♠', '5♥', 'Q♦'] },
    bots: [
      { hand: 'A♥ 3♦ 5♠', platser: ['4♠', 'J♣', '8♥'] },
      { hand: '7♦ 5♦ 4♣', platser: ['9♦', 'J♠', 'A♠'] },
    ],
    dragstapeln: 12,
    ...over,
  });
}

const swap = (label: string, plats: number): FörberedelseMove => ({ type: 'byt', card: card(label), plats });

describe('who may act (Q-30)', () => {
  it('lets a bot act while seat order would give the turn to the human', () => {
    const state = table({ turn: 0 });
    expect(prepMovesFor(state, 1)).toContainEqual(swap('A♥', 0));
    const { state: next } = applyPrepMove(state, 1, swap('A♥', 0));
    expect(next.players[1].öppnaBordskort[0]).toEqual(card('A♥'));
  });

  it('lets the human act while seat order would give the turn to a bot', () => {
    const state = table({ turn: 2 });
    expect(prepMovesFor(state, 0)).toContainEqual(swap('K♥', 1));
    const { state: next } = applyPrepMove(state, 0, swap('K♥', 1));
    expect(next.players[0].öppnaBordskort[1]).toEqual(card('K♥'));
  });

  it('gives a player who is Klar no moves, and refuses theirs', () => {
    const state = table({ klar: [false, true, false] });
    expect(prepMovesFor(state, 1)).toEqual([]);
    expect(() => applyPrepMove(state, 1, swap('A♥', 0))).toThrow();
  });

  it('offers a player who is not Klar the same moves from the state as from their view', () => {
    const state = table({ turn: 1 });
    for (const id of [0, 1, 2]) {
      expect(prepMovesFor(state, id)).toEqual(förberedelseMovesForView(prepViewFor(state, id)));
    }
  });
});

describe('Klar and the end of the round (Q-26, Q-28, Q-30)', () => {
  it('lifts the Klar of a player laid on, who may then act again', () => {
    const state = table({ klar: [false, true, false] });
    const { state: next, events } = applyPrepMove(state, 0, {
      type: 'lägg-på',
      card: card('4♦'),
      player: 1,
      plats: 0,
    });
    expect(events).toContainEqual({ type: 'klar-hävt', player: 1, by: 0 });
    expect(next.förberedelse!.klar[1]).toBe(false);
    expect(prepMovesFor(next, 1).length).toBeGreaterThan(0);
  });

  it('goes on after the human presses Klar while a bot is not Klar', () => {
    const { state: next } = applyPrepMove(table(), 0, { type: 'klar' });
    expect(next.phase).toBe('förberedelserundan');
    expect(prepMovesFor(next, 1).length).toBeGreaterThan(0);
    expect(prepMovesFor(next, 2).length).toBeGreaterThan(0);
  });

  it('ends when the last player presses Klar, whoever that is, with the refill before the starter', () => {
    const state = table({ klar: [false, true, false], human: { hand: '7♣', platser: ['7♠', '5♥', 'Q♦'] } });
    const afterHuman = applyPrepMove(state, 0, { type: 'klar' }).state;
    expect(afterHuman.phase).toBe('förberedelserundan');
    const { state: end, events } = applyPrepMove(afterHuman, 2, { type: 'klar' });
    expect(end.phase).toBe('play');
    const types = events.map((e) => e.type);
    expect(types).toContain('fyllde-på');
    expect(types[types.length - 1]).toBe('förberedelserundan-slut');
    expect(types.indexOf('fyllde-på')).toBeLessThan(types.indexOf('förberedelserundan-slut'));
  });

  it("counts each player's actions on their own: the human's moves never force a bot's Klar", () => {
    let state = table();
    for (let i = 0; i < 30; i++) {
      const plats = 1;
      const out = state.players[0].öppnaBordskort.find((_, j) => state.players[0].platsOfÖppna[j] === plats)!;
      const inHand = state.players[0].hand.find((c) => c.rank !== out.rank)!;
      state = applyPrepMove(state, 0, { type: 'byt', card: inHand, plats }).state;
    }
    const { state: next, events } = applyPrepMove(state, 1, swap('A♥', 0));
    expect(events.some((e) => e.type === 'sa-klar')).toBe(false);
    expect(next.förberedelse!.klar[1]).toBe(false);
  });
});

describe('a bot decides from its PlayerView (ADR 0002, Q-30)', () => {
  it('can decide while another player is acting', () => {
    const state = table({ turn: 0 });
    const move = decideFörberedelseMove(prepViewFor(state, 2), 2, () => 0.5);
    expect(prepMovesFor(state, 2)).toContainEqual(move);
  });

  it('is given the PlayerView, which holds no hidden card', () => {
    const state = table({ turn: 0 });
    const { isMyTurn: _a, ...view } = prepViewFor(state, 1);
    const { isMyTurn: _b, ...plain } = toPlayerView(state, 1);
    void _a;
    void _b;
    expect(view).toEqual(plain);
  });
});
