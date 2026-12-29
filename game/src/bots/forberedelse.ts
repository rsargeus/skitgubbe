import { FörberedelseMove } from '../engine/forberedelse';
import { Rng } from '../engine/random';
import { PlayerView } from '../engine/view';
import { BotLevel } from './bot';

/**
 * How the bots play förberedelserundan (S-016.5, Q-24).
 *
 * One action at a time, from the bot's PlayerView and its level only (ADR
 * 0002). Everything the bot needs to remember within a game, such as how many
 * cards it has laid on the human, is in the round's public record in the view.
 */

/** Cards one bot may lay on the human per game (Q-24). */
export const MAX_LAYS_ON_HUMAN: Record<BotLevel, number> = { 1: 1, 2: 1, 3: 1, 4: 2, 5: 2 };

/**
 * Cards one bot may lay on other bots per game, all of them together. A
 * techlead guarantee, not a product-owner decision: it stops two bots laying
 * the same rank back and forth on each other.
 */
export const MAX_LAYS_ON_BOTS = 3;

/** The bot's next action in förberedelserundan, or Klar. */
export function decideFörberedelseMove(view: PlayerView, level: BotLevel, rng: Rng = Math.random): FörberedelseMove {
  void view;
  void level;
  void rng;
  throw new Error('S-016.5: decideFörberedelseMove is not implemented yet');
}
