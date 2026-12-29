/**
 * What a tap means in förberedelserundan, worked out from the human's
 * PlayerView at the moment of the tap (F-5), never from a remembered table.
 *
 * Legality comes from the engine's own list (`förberedelseMovesForView`); this
 * file only maps two taps onto one of those moves, and when there is none,
 * says why (D-4). Pure, so every criterion of sections C and D is tested here.
 */
import { Card, Rank, cardId } from '../engine/cards';
import { FörberedelseMove } from '../engine/forberedelse';
import { HAND_SIZE, PlayerId } from '../engine/state';
import { PlayerView } from '../engine/view';
import { förberedelseMovesForView } from '../engine/viewMoves';

/** Tap, then tap: a hand card first, or one of the human's own platser first. */
export type PrepSelection = { zone: 'hand'; card: Card } | { zone: 'plats'; plats: number } | null;

export type PrepTap =
  | { type: 'hand'; card: Card }
  | { type: 'own'; plats: number }
  | { type: 'opponent'; player: PlayerId; plats: number }
  /** The take-up button under an own plats (C-4). */
  | { type: 'take-up'; plats: number }
  | { type: 'klar' };

/** Why a tap changes nothing (D-4, F-7a, and the guarantees the prototype did not need). */
export type Refusal =
  /** Q-8: a bot's plats of another rank. */
  | { type: 'rank'; card: Card; player: PlayerId; rank: Rank }
  /** Q-17: an own plats with several cards, a hand card of another rank selected. */
  | { type: 'multi'; count: number }
  /** Q-17: an own plats with several cards, nothing selected. */
  | { type: 'multi-unselected'; count: number }
  /** Q-8: a bot's plats, nothing selected. */
  | { type: 'pick-first'; player: PlayerId }
  /** Q-17: a bot's plats, an own plats selected. */
  | { type: 'own-only' }
  /** Q-31: Klar while an own plats is empty. */
  | { type: 'klar-blocked' }
  /** Q-26: any tap after Klar, before someone lays on the human. */
  | { type: 'is-klar' }
  /**
   * Techlead guarantee: a lay on a plats that is not empty would leave fewer
   * hand cards, after the draw, than the human has empty platser.
   */
  | { type: 'too-few-left'; handAfter: number; empty: number; dragstapelnCount: number }
  /** The engine's cap on lays on others this round (LAYS_PER_PLAYER) is reached. */
  | { type: 'cap-reached' }
  /** C-4b: an opponent's empty plats has no rank to match. */
  | { type: 'opponent-empty'; player: PlayerId }
  /** Any tap once the round is over. */
  | { type: 'over' };

/** The element that shakes with a refusal. */
export type ShakeTarget = { zone: 'own'; plats: number } | { zone: 'opponent'; player: PlayerId; plats: number };

export type LayOnOpponent = Extract<FörberedelseMove, { type: 'lägg-på' }>;

export type TapOutcome =
  /** A new selection, or none. Nothing in the game changes. */
  | { type: 'select'; selection: PrepSelection }
  /** Moves to apply now, in order: one, or every extra for "Ta upp N". */
  | { type: 'moves'; moves: FörberedelseMove[] }
  /** The first lay on an opponent in this game: ask first (E-1). */
  | { type: 'confirm'; move: LayOnOpponent }
  | { type: 'refuse'; refusal: Refusal; shake: ShakeTarget | null };

const sameCard = (a: Card, b: Card) => a.rank === b.rank && a.suit === b.suit;

function sameMove(a: FörberedelseMove, b: FörberedelseMove): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'klar') return true;
  if (a.type === 'lägg-på' && b.type === 'lägg-på') {
    return sameCard(a.card, b.card) && a.player === b.player && a.plats === b.plats;
  }
  if ((a.type === 'byt' || a.type === 'ta-upp') && (b.type === 'byt' || b.type === 'ta-upp')) {
    return sameCard(a.card, b.card) && a.plats === b.plats;
  }
  return false;
}

const refuse = (refusal: Refusal, shake: ShakeTarget | null = null): TapOutcome => ({ type: 'refuse', refusal, shake });
const select = (selection: PrepSelection): TapOutcome => ({ type: 'select', selection });

/** The hand after laying one card on a plats that is not empty, and drawing up to 3. */
function tooFewLeft(view: PlayerView): Refusal {
  const left = view.hand.length - 1;
  const handAfter = left + Math.min(Math.max(0, HAND_SIZE - left), view.dragstapelnCount);
  const empty = view.platser.filter((p) => p.öppna.length === 0).length;
  return { type: 'too-few-left', handAfter, empty, dragstapelnCount: view.dragstapelnCount };
}

export function resolveTap(view: PlayerView, selection: PrepSelection, tap: PrepTap): TapOutcome {
  const round = view.förberedelse;
  if (view.phase !== 'förberedelserundan' || !round) return refuse({ type: 'over' });
  if (round.klar[view.me]) return refuse({ type: 'is-klar' });

  const legal = förberedelseMovesForView(view);
  const isLegal = (move: FörberedelseMove) => legal.some((m) => sameMove(m, move));
  // A hand card that is no longer in the hand is no selection at all.
  if (selection?.zone === 'hand') {
    const held = selection.card;
    if (!view.hand.some((c) => sameCard(c, held))) selection = null;
  }

  switch (tap.type) {
    case 'klar':
      return isLegal({ type: 'klar' }) ? { type: 'moves', moves: [{ type: 'klar' }] } : refuse({ type: 'klar-blocked' });

    case 'take-up': {
      const öppna = view.platser[tap.plats].öppna;
      if (öppna.length === 0) return select(selection);
      // Q-31: the extras, top first; a single card is the last one.
      const cards = öppna.length > 1 ? öppna.slice(1).reverse() : [öppna[0]];
      return { type: 'moves', moves: cards.map((card) => ({ type: 'ta-upp', card, plats: tap.plats })) };
    }

    case 'hand': {
      if (selection?.zone === 'plats') {
        const plats = selection.plats;
        const öppna = view.platser[plats].öppna;
        const shake: ShakeTarget = { zone: 'own', plats };
        if (öppna.length > 1) return refuse({ type: 'multi-unselected', count: öppna.length }, shake);
        // Plats first always swaps (design choice 5); an empty plats takes any card (Q-31).
        const move: FörberedelseMove =
          öppna.length === 0
            ? { type: 'lägg-på', card: tap.card, player: view.me, plats }
            : { type: 'byt', card: tap.card, plats };
        return isLegal(move) ? { type: 'moves', moves: [move] } : refuse(tooFewLeft(view), shake);
      }
      if (selection?.zone === 'hand' && sameCard(selection.card, tap.card)) return select(null);
      return select({ zone: 'hand', card: tap.card });
    }

    case 'own': {
      const plats = tap.plats;
      const öppna = view.platser[plats].öppna;
      const shake: ShakeTarget = { zone: 'own', plats };
      if (selection?.zone === 'hand') {
        const card = selection.card;
        // Hand first on a same-rank plats means lay on, never swap (design choice 5).
        if (öppna.length === 0 || öppna[0].rank === card.rank) {
          const move: FörberedelseMove = { type: 'lägg-på', card, player: view.me, plats };
          return isLegal(move) ? { type: 'moves', moves: [move] } : refuse(tooFewLeft(view), shake);
        }
        if (öppna.length === 1) return { type: 'moves', moves: [{ type: 'byt', card, plats }] };
        return refuse({ type: 'multi', count: öppna.length }, shake);
      }
      if (selection?.zone === 'plats' && selection.plats === plats) return select(null);
      if (öppna.length > 1) return refuse({ type: 'multi-unselected', count: öppna.length }, shake);
      return select({ zone: 'plats', plats });
    }

    case 'opponent': {
      const shake: ShakeTarget = { zone: 'opponent', player: tap.player, plats: tap.plats };
      if (selection?.zone === 'plats') return refuse({ type: 'own-only' }, shake);
      if (!selection) return refuse({ type: 'pick-first', player: tap.player }, shake);
      const opponent = view.opponents.find((o) => o.id === tap.player);
      const öppna = opponent?.platser[tap.plats]?.öppna ?? [];
      const card = selection.card;
      if (öppna.length === 0) return refuse({ type: 'opponent-empty', player: tap.player }, shake);
      if (öppna[0].rank !== card.rank) {
        return refuse({ type: 'rank', card, player: tap.player, rank: öppna[0].rank }, shake);
      }
      const move = { type: 'lägg-på' as const, card, player: tap.player, plats: tap.plats };
      if (!isLegal(move)) return refuse(round.laysLeft <= 0 ? { type: 'cap-reached' } : tooFewLeft(view), shake);
      return firstLayConfirmed(view) ? { type: 'moves', moves: [move] } : { type: 'confirm', move };
    }
  }
}

/** How an own plats answers the current selection (D-1): the chip it carries, or null when it is not a target. */
export type OwnTarget = 'swap' | 'lay' | 'here' | null;

export type PrepTargets = {
  /** By own plats. */
  own: OwnTarget[];
  /** By opponent id, by plats: framed, no chip (design choice 6). */
  opponents: Record<PlayerId, boolean[]>;
  /** D-2: every hand card is a target while an own plats is selected. */
  hand: boolean;
};

/** The targets are exactly the taps that would make a move or ask (D-1), so they are worked out by tapping. */
export function prepTargets(view: PlayerView, selection: PrepSelection): PrepTargets {
  const none: PrepTargets = {
    own: view.platser.map(() => null),
    opponents: Object.fromEntries(view.opponents.map((o) => [o.id, o.platser.map(() => false)])),
    hand: false,
  };
  const active = view.phase === 'förberedelserundan' && view.förberedelse && !view.förberedelse.klar[view.me];
  if (!active || !selection) return none;
  if (selection.zone === 'plats') return { ...none, hand: true };

  return {
    own: view.platser.map((p, plats) => {
      const outcome = resolveTap(view, selection, { type: 'own', plats });
      if (outcome.type !== 'moves') return null;
      if (p.öppna.length === 0) return 'here';
      return outcome.moves[0].type === 'byt' ? 'swap' : 'lay';
    }),
    opponents: Object.fromEntries(
      view.opponents.map((o) => [
        o.id,
        o.platser.map((_, plats) => {
          const outcome = resolveTap(view, selection, { type: 'opponent', player: o.id, plats });
          return outcome.type === 'moves' || outcome.type === 'confirm';
        }),
      ]),
    ),
    hand: false,
  };
}

/**
 * Whether the first-lay sheet has been answered in this game (E-3): the
 * human has laid on someone. Read from the round's public record, so it
 * survives a reload.
 */
export function firstLayConfirmed(view: PlayerView): boolean {
  return (view.förberedelse?.lays ?? []).some((lay) => lay.from === view.me);
}

/**
 * F-6: by own plats, the bot whose card lies there now, from the round's
 * record. Null where no bot's card is still on the plats.
 */
export function fromBotTags(view: PlayerView): (PlayerId | null)[] {
  const lays = view.förberedelse?.lays ?? [];
  return view.platser.map((p, plats) => {
    for (let i = lays.length - 1; i >= 0; i--) {
      const lay = lays[i];
      if (lay.to !== view.me || lay.from === view.me || lay.plats !== plats) continue;
      if (p.öppna.some((c) => cardId(c) === cardId(lay.card))) return lay.from;
    }
    return null;
  });
}

/**
 * F-5: a selection after a bot's move. A hand card stays selected; an own
 * plats selected for a swap that a bot has laid on is let go (`lost`).
 */
export function selectionAfterBotMove(
  selection: PrepSelection,
  view: PlayerView,
): { selection: PrepSelection; lost: boolean } {
  if (selection?.zone === 'plats' && view.platser[selection.plats].öppna.length > 1) {
    return { selection: null, lost: true };
  }
  if (selection?.zone === 'hand' && !view.hand.some((c) => sameCard(c, selection.card))) {
    return { selection: null, lost: false };
  }
  return { selection, lost: false };
}
