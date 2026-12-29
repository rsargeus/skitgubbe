/**
 * Restoring a saved game.
 *
 * Games saved before förberedelserundan existed (storage key
 * `skitgubbe:game:v1`) have no phase and no platser. They are always in play,
 * so they are migrated: each remaining öppet bordskort gets its own plats, in
 * order, and each remaining dolt bordskort likewise. Anything that is not
 * recognisably a game is discarded (null), never allowed to crash the app.
 */
import { GameState } from './state';

export function restoreGame(raw: unknown): GameState | null {
  void raw;
  throw new Error('S-016.4: not implemented');
}
