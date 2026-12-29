/** The app's screens (App.tsx). The table of play, förberedelserundan and the end screen are all 'playing'. */
export type Screen = 'start' | 'playing';

/**
 * B-020.1: the game table is showing, so the bots may act and the game may be
 * saved. App passes this to useGame as `active`.
 *
 * STUB (tests first): true on every screen, as on master, where the hidden
 * game behind the start screen plays on.
 */
export function tableShowing(_screen: Screen): boolean {
  return true;
}
