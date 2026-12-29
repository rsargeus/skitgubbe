import { Card, isSpecialkort, value } from '../engine/cards';
import { FörberedelseMove } from '../engine/forberedelse';
import { Rng } from '../engine/random';
import { PlayerId } from '../engine/state';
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

/** Level 1 leaves its cards as dealt this often (Q-24: "about a quarter of the time"). */
const SKIPS_ARRANGING = 0.25;

/** Level 1 misses this share of its chances to lay (Q-24: "half"). */
const MISSES_LAYS = 0.5;

/** Levels 2 to 5 lay only 3 to 9 on others (Q-24). */
const HIGHEST_LAID = value('9');

/**
 * The bot's next action in förberedelserundan, or Klar.
 *
 * In order: take up what was laid on it, put its best cards out, lay a low card
 * on someone else, and say Klar when none of that is left. Taking up and
 * swapping only ever leave less to do, and laying is bounded by the caps, so a
 * bot says Klar by itself, well before the engine's BOT_ACTIONS_PER_TURN.
 */
export function decideFörberedelseMove(view: PlayerView, level: BotLevel, rng: Rng = Math.random): FörberedelseMove {
  if (view.phase !== 'förberedelserundan' || !view.förberedelse || !view.isMyTurn) {
    // isMyTurn: in förberedelserundan, the bot is not Klar (Q-30).
    throw new Error('A bot was asked to act in förberedelserundan while Klar, or outside the round');
  }

  const takeUp = level >= 2 ? extraToTakeUp(view) : null;
  if (takeUp) return takeUp;

  if (arranges(view, level, rng)) {
    const swap = bestSwap(view);
    if (swap) return swap;
  }

  const lay = layToMake(view, level, rng);
  if (lay && !(level === 1 && rng() < MISSES_LAYS)) return lay;

  return { type: 'klar' };
}

/** The top extra on the first plats that has extras, unless that plats holds 2s or 10s. */
function extraToTakeUp(view: PlayerView): FörberedelseMove | null {
  for (let plats = 0; plats < view.platser.length; plats++) {
    const öppna = view.platser[plats].öppna;
    if (öppna.length > 1 && !isSpecialkort(öppna[0].rank)) {
      return { type: 'ta-upp', card: öppna[öppna.length - 1], plats };
    }
  }
  return null;
}

/**
 * Whether the bot arranges its cards. Levels 2 to 5 always do. Level 1 decides
 * at its first decision of the round, and the round's public record keeps the
 * choice: a swap of its own means it arranges; a lay of its own without a swap
 * means it chose not to.
 */
function arranges(view: PlayerView, level: BotLevel, rng: Rng): boolean {
  if (level >= 2) return true;
  const round = view.förberedelse!;
  if (round.takenUp.some((t) => t.player === view.me)) return true;
  if (round.lays.some((l) => l.from === view.me)) return false;
  return rng() >= SKIPS_ARRANGING;
}

/** Swap the strongest hand card onto the weakest single-card plats, if it is strictly stronger. */
function bestSwap(view: PlayerView): FörberedelseMove | null {
  let weakest = -1;
  view.platser.forEach((p, plats) => {
    if (p.öppna.length !== 1) return;
    if (weakest < 0 || value(p.öppna[0].rank) < value(view.platser[weakest].öppna[0].rank)) weakest = plats;
  });
  if (weakest < 0) return null;

  let strongest: Card | null = null;
  for (const card of view.hand) {
    if (!strongest || value(card.rank) > value(strongest.rank)) strongest = card;
  }
  if (!strongest || value(strongest.rank) <= value(view.platser[weakest].öppna[0].rank)) return null;
  return { type: 'byt', card: strongest, plats: weakest };
}

/**
 * The lowest hand card that has an allowed target, laid on an opponent picked
 * at random among those it fits, on that opponent's lowest allowed plats.
 */
function layToMake(view: PlayerView, level: BotLevel, rng: Rng): FörberedelseMove | null {
  const round = view.förberedelse!;
  if (round.laysLeft <= 0) return null;

  const isBot = new Map(view.opponents.map((o) => [o.id, o.isBot]));
  const mine = round.lays.filter((l) => l.from === view.me);
  const onHuman = mine.filter((l) => isBot.get(l.to) === false).length;
  const onBots = mine.filter((l) => isBot.get(l.to) === true).length;
  const open = view.opponents.filter((o) => (o.isBot ? onBots < MAX_LAYS_ON_BOTS : onHuman < MAX_LAYS_ON_HUMAN[level]));

  const hand = [...view.hand].sort((a, b) => value(a.rank) - value(b.rank));
  for (const card of hand) {
    if (level >= 2 && value(card.rank) > HIGHEST_LAID) continue;
    const targets: { player: PlayerId; plats: number }[] = [];
    for (const opponent of open) {
      // Levels 4 and 5 never give anyone three cards on one plats.
      const plats = opponent.platser.findIndex(
        (p) => p.öppna.length > 0 && p.öppna[0].rank === card.rank && (level < 4 || p.öppna.length < 2),
      );
      if (plats >= 0) targets.push({ player: opponent.id, plats });
    }
    if (targets.length === 0) continue;
    const target = targets[Math.floor(rng() * targets.length)];
    return { type: 'lägg-på', card, player: target.player, plats: target.plats };
  }
  return null;
}
