/**
 * The controller of förberedelserundan: what ForberedelseTable reads and the
 * taps it sends. useGame owns the GameState; this hook owns the round's UI
 * state (selection, messages, glows, the bot runner) and hands the table only
 * the human's PlayerView.
 */
import { Rank } from '../engine/cards';
import { FörberedelseEvent } from '../engine/forberedelse';
import { PlayerId } from '../engine/state';
import { PlayerView } from '../engine/view';
import { LayOnOpponent, PrepSelection, PrepTap, Refusal, ShakeTarget } from './forberedelseTaps';

/** The message line right above the hand (D-3, D-4, F-5). */
export type PrepMessage =
  | { type: 'selection' }
  | { type: 'refusal'; refusal: Refusal }
  | { type: 'lost'; bot: PlayerId };

/** One action and the human's views around it, for the status line. */
export type PrepAction = { events: FörberedelseEvent[]; before: PlayerView; after: PlayerView };

/** The status line (C-10, F-3, F-8). */
export type PrepStatus = { type: 'start' } | { type: 'klar' } | ({ type: 'action' } & PrepAction);

/** A bot's lay on the human after the human's Klar, for the banner (F-10). */
export type LiftLine = { bot: PlayerId; rank: Rank };

export type ForberedelseController = {
  /** The human's view. The table reads nothing else of the game. */
  view: PlayerView;
  selection: PrepSelection;
  message: PrepMessage | null;
  shake: ShakeTarget | null;
  status: PrepStatus;
  /** B-3: the human has made a move; the intro line folds away. */
  moved: boolean;
  showRules: boolean;
  /** E-1: the lay waiting for the first-lay sheet. */
  confirm: LayOnOpponent | null;
  /** F-11: the human has pressed Klar before in this round, so the button reads "Klar igen". */
  klarPressed: boolean;
  /** F-10: lays that lifted the human's Klar since they last pressed it. */
  liftLines: LiftLine[];
  /** F-3: the bot that acted last. */
  activeBot: PlayerId | null;
  /** F-3, F-6: card ids that glow. */
  glowing: string[];
  /** C-8, G-1: card ids just drawn into the hand, tagged "Ny". */
  newCards: string[];
  /** G-1: the round is over and the end card is showing. */
  end: PrepAction | null;

  tap(tap: PrepTap): void;
  confirmLay(): void;
  cancelLay(): void;
  toggleRules(): void;
  closeEnd(): void;
  pointerDown(): void;
  pointerUp(): void;
};
