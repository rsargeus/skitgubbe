/** The app's screens (App.tsx). The table of play, förberedelserundan and the end screen are all 'playing'. */
export type Screen = 'start' | 'playing';

/**
 * B-020.1: the game table is showing, so the bots may act and the game may be
 * saved. App passes this to useGame as `active`.
 */
export function tableShowing(screen: Screen): boolean {
  return screen === 'playing';
}
