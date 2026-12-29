/**
 * Every line förberedelserundan writes: the status line (C-10, F-3), the
 * message line (D-3, D-4, F-5), the first-lay sheet (E-1), the Klar button
 * (F-7 to F-11) and the end card (G-1). The words come from strings.ts; this
 * file only picks them and fills them in.
 */
import { FörberedelseEvent } from '../engine/forberedelse';
import { PlayerView } from '../engine/view';
import { Language, Translate } from '../i18n/strings';
import { LayOnOpponent, PrepSelection, Refusal } from './forberedelseTaps';
import type { LiftLine } from './useForberedelse';

export type TextContext = { t: Translate; language: Language };

/** D-4 and the refusals the prototype did not need. Never empty. */
export function refusalText(refusal: Refusal, view: PlayerView, text: TextContext): string {
  void refusal;
  void view;
  void text;
  throw new Error('S-016.6: not implemented');
}

/** D-3: what to do next with the current selection. Null when nothing is selected. */
export function selectionText(selection: PrepSelection, view: PlayerView, text: TextContext): string | null {
  void selection;
  void view;
  void text;
  throw new Error('S-016.6: not implemented');
}

/** F-5: a bot laid on the plats the human had selected for a swap. */
export function selectionLostText(bot: number, view: PlayerView, text: TextContext): string {
  void bot;
  void view;
  void text;
  throw new Error('S-016.6: not implemented');
}

/** F-10: one line of the "Du är inte klar längre" banner: "Bot 2 lade en 7:a på din 7:a." */
export function liftLineText(line: LiftLine, view: PlayerView, text: TextContext): string {
  void line;
  void view;
  void text;
  throw new Error('S-016.6: not implemented');
}

/**
 * One status line for one action, the human's or a bot's (C-7, C-9, C-10,
 * F-3). `before` and `after` are the human's views around it, so the human's
 * drawn cards can be named while a bot's stay a count.
 */
export function describePrepEvents(
  events: FörberedelseEvent[],
  before: PlayerView,
  after: PlayerView,
  text: TextContext,
): string {
  void events;
  void before;
  void after;
  void text;
  throw new Error('S-016.6: not implemented');
}

/** E-1: the first-lay sheet. */
export function confirmText(
  move: LayOnOpponent,
  view: PlayerView,
  text: TextContext,
): { title: string; body: string; note: string; ok: string; cancel: string } {
  void move;
  void view;
  void text;
  throw new Error('S-016.6: not implemented');
}

/** F-7 to F-11: the Klar button, and the line under it. */
export function klarButton(
  view: PlayerView,
  klarPressedBefore: boolean,
  text: TextContext,
): { label: string; disabled: boolean; note: string | null; refuse: boolean } {
  void view;
  void klarPressedBefore;
  void text;
  throw new Error('S-016.6: not implemented');
}

/**
 * G-1: the end of the round, from the events of the last Klar and the human's
 * views around it. `refill` is null when the human held 3 or more.
 */
export function endSummary(
  events: FörberedelseEvent[],
  before: PlayerView,
  after: PlayerView,
  text: TextContext,
): { refill: string | null; starter: string; status: string } {
  void events;
  void before;
  void after;
  void text;
  throw new Error('S-016.6: not implemented');
}
