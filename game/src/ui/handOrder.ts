/**
 * The order the human's hand is drawn in.
 *
 * With seventeen cards in hand a player should see at a glance that they hold
 * three 5s and four Ks, so the hand is shown sorted by the game's rank order,
 * lowest to highest: 3 4 5 6 7 8 9 J Q K A 2 10. Within a rank the suits sit in
 * a fixed order, so the row never jumps around when cards come and go.
 *
 * Display only: the engine's `hand` is never reordered, and selection still
 * goes by card id and rank.
 */

import { Card, Suit, value } from '../engine/cards';

/**
 * Suits within one rank: ♠ ♥ ♣ ♦, alternating black and red so neighbouring
 * cards of the same rank are easy to tell apart. Suits carry no power in
 * Skitgubbe; this order is for the eye only.
 */
export const DISPLAY_SUIT_ORDER: readonly Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];

/** A new array with the same cards, sorted for display. The input is left as it is. */
export function sortHandForDisplay(cards: readonly Card[]): Card[] {
  // Array.prototype.sort is stable, so cards that compare equal keep their order.
  return [...cards].sort(
    (a, b) => value(a.rank) - value(b.rank) || DISPLAY_SUIT_ORDER.indexOf(a.suit) - DISPLAY_SUIT_ORDER.indexOf(b.suit),
  );
}
