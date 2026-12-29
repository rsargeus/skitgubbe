import { describe, expect, it } from 'vitest';
import { Card, Rank, Suit, createDeck } from '../engine/cards';
import { seededRng, shuffle } from '../engine/random';
import { sortHandForDisplay } from './handOrder';

const SYMBOL: Record<string, Suit> = { '♠': 'spades', '♥': 'hearts', '♣': 'clubs', '♦': 'diamonds' };

/** `c('5♥')` is the five of hearts. Keeps the expected orders readable. */
function c(label: string): Card {
  return { rank: label.slice(0, -1) as Rank, suit: SYMBOL[label.slice(-1)] };
}

function cards(labels: string): Card[] {
  return labels.split(' ').map(c);
}

function labels(hand: Card[]): string {
  const symbol = Object.fromEntries(Object.entries(SYMBOL).map(([k, v]) => [v, k]));
  return hand.map((card) => `${card.rank}${symbol[card.suit]}`).join(' ');
}

describe('sortHandForDisplay', () => {
  it('orders ranks as the game does, lowest first, with the 2 and the 10 last', () => {
    const hand = cards('10♠ A♠ 2♠ 3♠ K♠ 9♠ J♠ 4♠ Q♠ 8♠ 5♠ 7♠ 6♠');
    expect(labels(sortHandForDisplay(hand))).toBe('3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ J♠ Q♠ K♠ A♠ 2♠ 10♠');
  });

  it('never sorts the 2 low or the 10 between the 9 and the J', () => {
    const hand = cards('3♥ 2♥ 10♥ 9♥ J♥');
    expect(labels(sortHandForDisplay(hand))).toBe('3♥ 9♥ J♥ 2♥ 10♥');
  });

  it('puts cards of the same rank next to each other, so three 5s and four Ks show at a glance', () => {
    // Seventeen cards, the kind of hand a player holds after taking högen.
    const hand = cards('K♠ 5♥ 10♦ K♥ 3♣ 5♣ A♠ K♣ 7♦ 5♦ 2♥ 9♠ K♦ J♣ Q♥ 4♠ 8♣');
    const sorted = sortHandForDisplay(hand);

    expect(sorted).toHaveLength(17);
    const ranks = sorted.map((card) => card.rank);
    // Each rank forms one unbroken run.
    for (const rank of new Set(ranks)) {
      const first = ranks.indexOf(rank);
      const last = ranks.lastIndexOf(rank);
      expect(ranks.slice(first, last + 1).every((r) => r === rank), `${rank}s are split`).toBe(true);
    }
    expect(ranks.join(' ')).toBe('3 4 5 5 5 7 8 9 J Q K K K K A 2 10');
  });

  it('orders the suits within a rank as ♠ ♥ ♣ ♦', () => {
    expect(labels(sortHandForDisplay(cards('K♦ K♣ K♥ K♠')))).toBe('K♠ K♥ K♣ K♦');
    expect(labels(sortHandForDisplay(cards('5♣ 5♦ 5♠')))).toBe('5♠ 5♣ 5♦');
    expect(labels(sortHandForDisplay(cards('10♥ 10♦')))).toBe('10♥ 10♦');
  });

  it('ranks before suits: a low card of a late suit still comes before a high card of an early one', () => {
    expect(labels(sortHandForDisplay(cards('4♠ 3♦')))).toBe('3♦ 4♠');
  });

  it('gives the same row whatever order the engine holds the cards in', () => {
    // The display must not jump around just because the engine's hand order changed.
    const deck = createDeck();
    const expected = labels(sortHandForDisplay(deck));
    for (const seed of [1, 2, 3, 42, 2026]) {
      expect(labels(sortHandForDisplay(shuffle(deck, seededRng(seed))))).toBe(expected);
    }
    expect(expected.split(' ').slice(0, 5).join(' ')).toBe('3♠ 3♥ 3♣ 3♦ 4♠');
    expect(expected.split(' ').slice(-4).join(' ')).toBe('10♠ 10♥ 10♣ 10♦');
  });

  it('is stable: cards that compare equal keep the order they came in', () => {
    // A real deck has no two equal cards, but the sort must still never swap
    // equal ones, or the row could flicker between renders.
    const first = c('7♥');
    const second = c('7♥');
    const third = c('7♥');
    const sorted = sortHandForDisplay([c('A♠'), first, second, c('3♣'), third]);
    expect(sorted[1]).toBe(first);
    expect(sorted[2]).toBe(second);
    expect(sorted[3]).toBe(third);
  });

  it('puts new cards in their sorted place without moving the others out of order', () => {
    // After taking högen or drawing, the new cards slot in among the old ones.
    const before = sortHandForDisplay(cards('9♣ 4♥ K♠'));
    const högen = cards('2♦ 4♠ 9♥ 3♣');
    const after = sortHandForDisplay([...cards('9♣ 4♥ K♠'), ...högen]);

    expect(labels(after)).toBe('3♣ 4♠ 4♥ 9♥ 9♣ K♠ 2♦');
    const kept = after.filter((card) => labels(before).split(' ').includes(labels([card])));
    expect(labels(kept)).toBe(labels(before));
  });

  it('does not touch the array it is given', () => {
    const hand = cards('K♠ 3♥ 10♦ 5♣');
    const snapshot = labels(hand);
    const frozen = Object.freeze([...hand]);

    const sorted = sortHandForDisplay(hand);
    expect(labels(hand)).toBe(snapshot);
    expect(sorted).not.toBe(hand);
    expect(() => sortHandForDisplay(frozen)).not.toThrow();
  });

  it('returns the very same card objects, so selection by card id keeps working', () => {
    const hand = cards('K♠ 3♥ 10♦');
    const sorted = sortHandForDisplay(hand);
    expect(sorted).toHaveLength(hand.length);
    for (const card of hand) expect(sorted).toContain(card);
    expect(sorted[0]).toBe(hand[1]);
  });

  it('handles an empty hand and a single card', () => {
    expect(sortHandForDisplay([])).toEqual([]);
    expect(labels(sortHandForDisplay(cards('A♣')))).toBe('A♣');
  });
});
