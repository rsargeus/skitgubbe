/**
 * Every line förberedelserundan writes: the status line (C-10, F-3), the
 * message line (D-3, D-4, F-5), the first-lay sheet (E-1), the Klar button
 * (F-7 to F-11) and the end card (G-1). The words come from strings.ts; this
 * file only picks them and fills them in.
 */
import { Card, Rank, cardId, value } from '../engine/cards';
import { FörberedelseEvent } from '../engine/forberedelse';
import { PlayerId } from '../engine/state';
import { PlayerView } from '../engine/view';
import { Language, Translate, rankWord } from '../i18n/strings';
import { cardLabel } from './CardView';
import { LayOnOpponent, PrepSelection, Refusal } from './forberedelseTaps';
import type { LiftLine } from './useForberedelse';

export type TextContext = { t: Translate; language: Language };

/** A Translate knows its language, so a TextContext can be made from it alone. */
export const textContext = (t: Translate): TextContext => ({ t, language: t.language });

function nameOf(id: PlayerId, view: PlayerView, text: TextContext): string {
  if (id === view.me) return text.t('player.you');
  return view.opponents.find((o) => o.id === id)?.name ?? text.t('player.bot', { n: id });
}

const whose = (id: PlayerId, view: PlayerView, text: TextContext) =>
  text.t('prep.possessive', { name: nameOf(id, view, text) });

const word = (text: TextContext, rank: Rank, form: 'a' | 'bare' | 'your') => rankWord(text.language, rank, form);

const labels = (cards: Card[]) => cards.map(cardLabel).join(' ');

/** Cards in `after` that were not in `before`, in the order they arrived. */
function arrived(before: Card[], after: Card[]): Card[] {
  const had = new Set(before.map(cardId));
  return after.filter((c) => !had.has(cardId(c)));
}

/** D-4 and the refusals the prototype did not need. Never empty. */
export function refusalText(refusal: Refusal, view: PlayerView, text: TextContext): string {
  const { t } = text;
  switch (refusal.type) {
    case 'rank':
      return t('prep.rRank', {
        card: cardLabel(refusal.card),
        whose: whose(refusal.player, view, text),
        rank: word(text, refusal.rank, 'bare'),
      });
    case 'multi':
      return t('prep.rMulti', { n: refusal.count });
    case 'multi-unselected':
      return t('prep.rMultiSel', { n: refusal.count });
    case 'pick-first':
      return t('prep.rPickFirst', { bot: nameOf(refusal.player, view, text) });
    case 'own-only':
      return t('prep.rOwnOnly');
    case 'klar-blocked':
      return t('prep.klarBlocked');
    case 'is-klar':
      return t('prep.rKlar');
    case 'too-few-left':
      return t('prep.rFewLeft', {
        cards: t(refusal.handAfter === 1 ? 'prep.cards.one' : 'prep.cards.many', { n: refusal.handAfter }),
        spots: t(refusal.empty === 1 ? 'prep.spots.one' : 'prep.spots.many', { n: refusal.empty }),
      });
    case 'cap-reached':
      return t('prep.rCap');
    case 'opponent-empty':
      return t('prep.rOppEmpty', { whose: whose(refusal.player, view, text) });
    case 'over':
      return t('prep.rOver');
  }
}

/** D-3: what to do next with the current selection. Null when nothing is selected. */
export function selectionText(selection: PrepSelection, view: PlayerView, text: TextContext): string | null {
  if (!selection) return null;
  if (selection.zone === 'hand') return text.t('prep.selHand', { card: cardLabel(selection.card) });
  const öppna = view.platser[selection.plats]?.öppna ?? [];
  if (öppna.length === 0) return text.t('prep.selEmpty');
  return text.t('prep.selPlats', { card: cardLabel(öppna[öppna.length - 1]) });
}

/** F-5: a bot laid on the plats the human had selected for a swap. */
export function selectionLostText(bot: number, view: PlayerView, text: TextContext): string {
  return text.t('prep.selLost', { bot: nameOf(bot, view, text) });
}

/** F-10: one line of the "Du är inte klar längre" banner: "Bot 2 lade en 7:a på din 7:a." */
export function liftLineText(line: LiftLine, view: PlayerView, text: TextContext): string {
  return text.t('prep.botLayYou', {
    bot: nameOf(line.bot, view, text),
    arank: word(text, line.rank, 'a'),
    rank: word(text, line.rank, 'your'),
  });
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
  const { t } = text;
  const me = before.me;
  const end = events.find((e) => e.type === 'förberedelserundan-slut');
  if (end) return endSummary(events, before, after, text).status;

  const main = events.find((e) => e.type === 'bytte' || e.type === 'lade-på' || e.type === 'tog-upp' || e.type === 'sa-klar');
  if (!main) return '';
  const actor = main.player;
  const isMe = actor === me;
  const name = nameOf(actor, before, text);
  let line = '';

  switch (main.type) {
    case 'bytte':
      line = t(isMe ? 'prep.youSwap' : 'prep.botSwap', { bot: name, out: cardLabel(main.gave), in: cardLabel(main.took) });
      break;

    case 'tog-upp': {
      // "Ta upp N" takes the top card first; name them in their order on the plats.
      const taken = events.filter((e) => e.type === 'tog-upp' && e.player === actor).map((e) => (e as { card: Card }).card);
      const cards = labels([...taken].reverse());
      if (isMe) {
        line = t('prep.youTake', { cards });
        if (after.platser[main.plats]?.öppna.length === 0) line += t('prep.emptyNote');
      } else {
        line = t('prep.botTake', { bot: name, cards });
      }
      break;
    }

    case 'lade-på': {
      const rank = main.card.rank;
      if (isMe) {
        if (main.to === me) {
          const wasEmpty = (before.platser[main.plats]?.öppna.length ?? 0) === 0;
          line = wasEmpty
            ? t('prep.youLayEmpty', { card: cardLabel(main.card) })
            : t('prep.youLayOwn', { card: cardLabel(main.card), rank: word(text, rank, 'your') });
        } else {
          line = t('prep.youLayOpp', {
            card: cardLabel(main.card),
            whose: whose(main.to, before, text),
            rank: word(text, rank, 'bare'),
          });
        }
        const drawn = arrived(before.hand, after.hand);
        if (drawn.length > 0) line += t('prep.youDrew', { cards: labels(drawn) });
        else if (before.hand.length - 1 >= 3) line += t('prep.youDrewNone');
        else line += t('prep.deckEmpty');
      } else {
        if (main.to === me) {
          line = t('prep.botLayYou', { bot: name, arank: word(text, rank, 'a'), rank: word(text, rank, 'your') });
        } else if (main.to === actor) {
          const target = before.opponents.find((o) => o.id === actor);
          const wasEmpty = (target?.platser[main.plats]?.öppna.length ?? 0) === 0;
          line = wasEmpty
            ? t('prep.botLayEmpty', { bot: name, card: cardLabel(main.card) })
            : t('prep.botLayOwn', { bot: name, card: cardLabel(main.card), rank: word(text, rank, 'bare') });
        } else {
          line = t('prep.botLayBot', {
            bot: name,
            arank: word(text, rank, 'a'),
            whose: whose(main.to, before, text),
            rank: word(text, rank, 'bare'),
          });
        }
        if (main.drew > 0) line += t('prep.botDrew', { bot: name, n: main.drew });
      }
      break;
    }

    case 'sa-klar':
      return isMe ? t('prep.youKlarStatus') : t('prep.botKlar', { bot: name });
  }

  // C-9: a lay lifts the Klar of the player laid on. The human's own lift is the banner's (F-10).
  for (const e of events) {
    if (e.type === 'klar-hävt' && e.player !== me) line += t('prep.lifted', { bot: nameOf(e.player, before, text) });
  }
  // The engine presses Klar for a bot at its action limit.
  if (!isMe && events.some((e) => e.type === 'sa-klar' && e.player === actor)) line += ' ' + t('prep.botKlar', { bot: name });
  return line;
}

/** E-1: the first-lay sheet. */
export function confirmText(
  move: LayOnOpponent,
  view: PlayerView,
  text: TextContext,
): { title: string; body: string; note: string; ok: string; cancel: string } {
  const { t } = text;
  const left = view.hand.length - 1;
  const draw = left >= 3 ? t('prep.confirmNoDraw') : view.dragstapelnCount > 0 ? t('prep.confirmDraw') : t('prep.confirmDeckEmpty');
  return {
    title: t('prep.confirmTitle', { bot: nameOf(move.player, view, text) }),
    body: `${t('prep.confirmBody', {
      card: cardLabel(move.card),
      whose: whose(move.player, view, text),
      rank: word(text, move.card.rank, 'bare'),
    })} ${draw}`,
    note: t('prep.confirmNote'),
    ok: t('prep.confirmOk', { card: cardLabel(move.card) }),
    cancel: t('prep.cancel'),
  };
}

/** F-7 to F-11: the Klar button, and the line under it. */
export function klarButton(
  view: PlayerView,
  klarPressedBefore: boolean,
  text: TextContext,
): { label: string; disabled: boolean; note: string | null; refuse: boolean } {
  const { t } = text;
  if (view.förberedelse?.klar[view.me]) {
    return { label: t('prep.botsWorking'), disabled: true, note: t('prep.youAreKlar'), refuse: false };
  }
  const label = klarPressedBefore ? t('prep.klarAgain') : t('prep.klar');
  if (view.platser.some((p) => p.öppna.length === 0)) {
    return { label, disabled: true, note: t('prep.klarBlocked'), refuse: true };
  }
  return { label, disabled: false, note: null, refuse: false };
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
  const { t } = text;
  let refill: string | null = null;
  if (before.hand.length < 3) {
    const drawn = arrived(before.hand, after.hand);
    refill = drawn.length > 0 ? t('prep.endRefill', { cards: labels(drawn) }) : t('prep.endRefillEmpty');
  }

  const end = events.find((e) => e.type === 'förberedelserundan-slut');
  const starterId = end && end.type === 'förberedelserundan-slut' ? end.starter : after.me;
  let starter: string;
  if (starterId === after.me) {
    const lowest = [...after.hand].sort((a, b) => value(a.rank) - value(b.rank))[0];
    starter = t('prep.youStart', { card: lowest ? cardLabel(lowest) : '' });
  } else {
    starter = t('prep.botStarts', { bot: nameOf(starterId, after, text) });
  }

  return { refill, starter, status: `${t('prep.allKlar')} ${t('prep.endBotsRefill')}` };
}
