/**
 * The UI's seam to the engine for förberedelserundan (Q-30).
 *
 * Every player acts at the same time (S-016.10): any player who is not Klar
 * may move, whatever seat order says. These three functions are the only
 * place the UI calls the round's engine functions, so the UI's tests pin the
 * API it relies on. They never change the engine's rules.
 */
import { FörberedelseMove, FörberedelseResult, applyFörberedelseMove, förberedelseMoves } from '../engine/forberedelse';
import { GameState, PlayerId } from '../engine/state';
import { PlayerView, toPlayerView } from '../engine/view';

/** Every move `player` may make now: any player who is not Klar, whoever else is acting. Empty when Klar. */
export function prepMovesFor(state: GameState, player: PlayerId): FörberedelseMove[] {
  return förberedelseMoves(state, player);
}

/** Apply `player`'s move, whatever seat order says. Throws on a move not in prepMovesFor. */
export function applyPrepMove(state: GameState, player: PlayerId, move: FörberedelseMove): FörberedelseResult {
  return applyFörberedelseMove(state, player, move);
}

/** The view a bot decides from: a bot that is not Klar may always act in it (ADR 0002). */
export function prepViewFor(state: GameState, player: PlayerId): PlayerView {
  return toPlayerView(state, player);
}
