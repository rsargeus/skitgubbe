import { SavedGame } from '../storage';

/**
 * B-010.1: what the start screen's "Fortsätt" offers, given the save as it is
 * now. App reads the save (loadGame) each time the start screen shows and
 * passes it here; null means no "Fortsätt".
 */
export function resumeOffer(saved: SavedGame | null): SavedGame | null {
  void saved;
  throw new Error('B-010.1: resumeOffer is not implemented yet');
}
