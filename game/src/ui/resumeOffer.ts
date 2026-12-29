import { gameIsOver } from '../engine/state';
import { SavedGame } from '../storage';

/**
 * B-010.1: what the start screen's "Fortsätt" offers, given the save as it is
 * now. App reads the save (loadGame) each time the start screen shows and
 * passes it here; null means no "Fortsätt". A finished game is never offered.
 */
export function resumeOffer(saved: SavedGame | null): SavedGame | null {
  return saved && !gameIsOver(saved.state) ? saved : null;
}
