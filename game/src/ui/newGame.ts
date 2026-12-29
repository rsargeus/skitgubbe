import { GameState } from '../engine/state';

/**
 * A new game as the app deals it. From S-016.6 on, every real game starts in
 * förberedelserundan.
 */
export function newGame(playerNames: string[], seed: number): GameState {
  void playerNames;
  void seed;
  throw new Error('S-016.6: not implemented');
}
