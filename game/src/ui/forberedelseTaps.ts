/**
 * What a tap means in förberedelserundan, worked out from the human's
 * PlayerView at the moment of the tap (F-5), never from a remembered table.
 *
 * Legality comes from the engine's own list (`förberedelseMovesForView`); this
 * file only maps two taps onto one of those moves, and when there is none,
 * says why (D-4). Pure, so every criterion of sections C and D is tested here.
 */
import { Card, Rank } from '../engine/cards';
import { FörberedelseMove } from '../engine/forberedelse';
import { PlayerId } from '../engine/state';
import { PlayerView } from '../engine/view';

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

export function resolveTap(view: PlayerView, selection: PrepSelection, tap: PrepTap): TapOutcome {
  void view;
  void selection;
  void tap;
  throw new Error('S-016.6: not implemented');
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

export function prepTargets(view: PlayerView, selection: PrepSelection): PrepTargets {
  void view;
  void selection;
  throw new Error('S-016.6: not implemented');
}

/**
 * Whether the first-lay sheet has been answered in this game (E-3): the
 * human has laid on someone. Read from the round's public record, so it
 * survives a reload.
 */
export function firstLayConfirmed(view: PlayerView): boolean {
  void view;
  throw new Error('S-016.6: not implemented');
}

/**
 * F-6: by own plats, the bot whose card lies there now, from the round's
 * record. Null where no bot's card is still on the plats.
 */
export function fromBotTags(view: PlayerView): (PlayerId | null)[] {
  void view;
  throw new Error('S-016.6: not implemented');
}

/**
 * F-5: a selection after a bot's move. A hand card stays selected; an own
 * plats selected for a swap that a bot has laid on is let go (`lost`).
 */
export function selectionAfterBotMove(
  selection: PrepSelection,
  view: PlayerView,
): { selection: PrepSelection; lost: boolean } {
  void selection;
  void view;
  throw new Error('S-016.6: not implemented');
}
