/**
 * Förberedelserundan: the round before play, where players arrange their
 * platser and may lay hand cards on each other's (S-016, Q-15 to Q-26).
 *
 * Its moves are their own vocabulary, apart from the moves of play, so that
 * neither phase can accept the other's moves by mistake. The engine takes
 * turns in seat order: the player whose turn it is acts any number of times
 * and presses Klar; the turn then passes to the next player who is not Klar.
 * A lay on a player who is Klar lifts their Klar. The round ends when every
 * player is Klar, and the player with the lowest hand then starts play.
 */
import { Card } from './cards';
import { GameState, PlayerId } from './state';

export type FörberedelseMove =
  /** Swap a hand card with the single card on one of your own platser. */
  | { type: 'byt'; card: Card; plats: number }
  /**
   * Lay a hand card on a plats of the same rank. On your own plats nothing is
   * drawn; on an opponent's you draw up to 3 in hand, never beyond.
   */
  | { type: 'lägg-på'; card: Card; player: PlayerId; plats: number }
  /** Take one extra card up from one of your own platser into your hand. */
  | { type: 'ta-upp'; card: Card; plats: number }
  | { type: 'klar' };

export type FörberedelseEvent =
  | { type: 'bytte'; player: PlayerId; plats: number; gave: Card; took: Card }
  /** `drew` is a count: the drawn cards are secret. */
  | { type: 'lade-på'; player: PlayerId; to: PlayerId; plats: number; card: Card; drew: number }
  | { type: 'tog-upp'; player: PlayerId; plats: number; card: Card }
  /** `forced` when the engine pressed Klar for a bot that reached BOT_ACTIONS_PER_TURN. */
  | { type: 'sa-klar'; player: PlayerId; forced: boolean }
  | { type: 'klar-hävt'; player: PlayerId; by: PlayerId }
  /** Q-28: a hand below 3 refilled from dragstapeln as the round ends. `drew` is a count. */
  | { type: 'fyllde-på'; player: PlayerId; drew: number }
  | { type: 'förberedelserundan-slut'; starter: PlayerId };

export type FörberedelseResult = {
  state: GameState;
  events: FörberedelseEvent[];
};

/**
 * Lays on opponents allowed in one förberedelserundan, per player at the
 * table. After `LAYS_PER_PLAYER × players` lays, laying on others is no longer
 * a legal move; own-card moves and Klar still are.
 */
export const LAYS_PER_PLAYER = 4;

/**
 * Actions a bot may make in one turn of förberedelserundan. The engine presses
 * Klar for a bot on its last allowed action, so a faulty bot cannot hold up the
 * round. The human has no limit (Q-15).
 */
export const BOT_ACTIONS_PER_TURN = 20;

export function layCap(state: GameState): number {
  return LAYS_PER_PLAYER * state.players.length;
}

/** Every förberedelserundan move the player could make now. Empty outside the round. */
export function förberedelseMoves(state: GameState, id: PlayerId): FörberedelseMove[] {
  void state;
  void id;
  throw new Error('S-016.4: not implemented');
}

/** Apply a move by the player whose turn it is. Throws on an illegal move. */
export function applyFörberedelseMove(state: GameState, move: FörberedelseMove): FörberedelseResult {
  void state;
  void move;
  throw new Error('S-016.4: not implemented');
}
