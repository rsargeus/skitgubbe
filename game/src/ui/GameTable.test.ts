import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Card, Rank, Suit, cardId } from '../engine/cards';
import { GameState, createGame } from '../engine/state';
import { translator } from '../i18n/strings';
import { GameTable } from './GameTable';
import { GameController, HUMAN, Selection } from './useGame';

/**
 * The hand as the human actually sees it: GameTable rendered to markup with a
 * stand-in controller. No DOM library is needed; the order of the hand cards'
 * aria-labels in the `my-hand` row is the order they are drawn in.
 */

const SYMBOL: Record<string, Suit> = { '♠': 'spades', '♥': 'hearts', '♣': 'clubs', '♦': 'diamonds' };

function cards(labels: string): Card[] {
  return labels.split(' ').map((label) => ({ rank: label.slice(0, -1) as Rank, suit: SYMBOL[label.slice(-1)] }));
}

function stateWithHand(hand: Card[]): GameState {
  const state = createGame({ playerNames: ['Du', 'Bot 1'], seed: 7 });
  const players = state.players.map((p) => (p.id === HUMAN ? { ...p, hand } : p));
  return { ...state, players, turn: HUMAN };
}

function controller(state: GameState, selection: Selection | null = null): GameController {
  const noop = () => {};
  const fake = {
    state,
    lastEvents: [],
    reveal: null,
    selection,
    selectedCards: [],
    canPlaySelection: false,
    myMoves: [],
    isMyTurn: true,
    humanIsOut: false,
    toggleCard: noop,
    playSelection: noop,
    selectedDoltIndex: null,
    selectDolt: noop,
    turnSelectedDolt: noop,
    commit: noop,
    reset: noop,
  };
  return fake as unknown as GameController;
}

function renderTable(game: GameController): string {
  return renderToStaticMarkup(
    createElement(GameTable, { game, t: translator('sv'), skipAnimations: false, onToggleSkip: () => {} }),
  );
}

/** The markup of the human's hand row only. */
function handRow(markup: string): string {
  const start = markup.indexOf('class="my-hand');
  const end = markup.indexOf('class="actions"', start);
  expect(start, 'the hand row is drawn').toBeGreaterThan(-1);
  return markup.slice(start, end);
}

/** The hand row's cards, left to right, as "rank symbol". */
function drawnHand(markup: string): string[] {
  return [...handRow(markup).matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]);
}

describe('GameTable draws the hand sorted', () => {
  it('shows the hand in game order with ranks grouped, whatever the engine order', () => {
    const hand = cards('10♦ K♠ 5♥ 2♥ K♦ 3♣ 5♣ A♠ K♥');
    const markup = renderTable(controller(stateWithHand(hand)));
    expect(drawnHand(markup)).toEqual(['3 ♣', '5 ♥', '5 ♣', 'K ♠', 'K ♥', 'K ♦', 'A ♠', '2 ♥', '10 ♦']);
  });

  it('starts the fan with the lowest card', () => {
    // The fan's first card is the one with no negative margin (handLayout, B-002).
    const hand = cards('A♠ 9♥ 3♦');
    const row = handRow(renderTable(controller(stateWithHand(hand))));
    const firstCard = row.slice(row.indexOf('<div class="card'));
    expect(firstCard).toMatch(/^<div class="card[^"]*" style="margin-left:0(px)?"[^>]*aria-label="3 ♦"/);
  });

  it('leaves the engine hand in the order the engine keeps it', () => {
    const hand = cards('K♠ 3♥ 10♦ 5♣');
    const state = stateWithHand(hand);
    renderTable(controller(state));
    expect(state.players[HUMAN].hand.map(cardId)).toEqual(['K-spades', '3-hearts', '10-diamonds', '5-clubs']);
  });

  it('marks the selected cards, by id, wherever sorting put them', () => {
    const hand = cards('K♠ 5♥ 3♣ 5♣');
    const selection: Selection = { zone: 'hand', ids: ['5-hearts', '5-clubs'] };
    const row = handRow(renderTable(controller(stateWithHand(hand), selection)));
    const drawn = [...row.matchAll(/<div class="([^"]*)"[^>]*aria-label="([^"]+)"/g)].map((m) => ({
      label: m[2],
      selected: m[1].split(' ').includes('card-selected'),
    }));
    expect(drawn).toEqual([
      { label: '3 ♣', selected: false },
      { label: '5 ♥', selected: true },
      { label: '5 ♣', selected: true },
      { label: 'K ♠', selected: false },
    ]);
  });
});
