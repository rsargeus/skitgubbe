/**
 * The UI's seam to the engine for förberedelserundan (Q-30).
 *
 * Q-30 has every player act at the same time; the engine (S-016.4) still takes
 * turns in seat order. Until S-016.10 gives the engine simultaneous action,
 * these three functions are the API the UI needs, and the only place the UI
 * calls the round's engine functions. Once S-016.10 lands, each is a thin
 * pass-through. This file never changes the engine's rules.
 */
import { FörberedelseMove, FörberedelseResult } from '../engine/forberedelse';
import { GameState, PlayerId } from '../engine/state';
import { PlayerView } from '../engine/view';

/** Every move `player` may make now: any player who is not Klar, whoever else is acting. Empty when Klar. */
export function prepMovesFor(state: GameState, player: PlayerId): FörberedelseMove[] {
  void state;
  void player;
  throw new Error('S-016.6: not implemented, needs S-016.10');
}

/** Apply `player`'s move, whatever seat order says. Throws on a move not in prepMovesFor. */
export function applyPrepMove(state: GameState, player: PlayerId, move: FörberedelseMove): FörberedelseResult {
  void state;
  void player;
  void move;
  throw new Error('S-016.6: not implemented, needs S-016.10');
}

/** The view a bot decides from: a bot that is not Klar may always act in it. */
export function prepViewFor(state: GameState, player: PlayerId): PlayerView {
  void state;
  void player;
  throw new Error('S-016.6: not implemented, needs S-016.10');
}
