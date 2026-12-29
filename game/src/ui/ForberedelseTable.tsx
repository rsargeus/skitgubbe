import { cardId } from '../engine/cards';
import { Language, PREP_RULES, Translate } from '../i18n/strings';
import { CardView } from './CardView';
import {
  confirmText,
  describePrepEvents,
  endSummary,
  klarButton,
  liftLineText,
  refusalText,
  selectionLostText,
  selectionText,
} from './forberedelseText';
import { fromBotTags, prepTargets } from './forberedelseTaps';
import { CARD_WIDTH, handLayout } from './handLayout';
import { sortHandForDisplay } from './handOrder';
import { OpponentPanel } from './OpponentPanel';
import { PlatsView } from './PlatsView';
import { ForberedelseController } from './useForberedelse';
import { useElementWidth } from './useElementWidth';

type Props = {
  prep: ForberedelseController;
  t: Translate;
  language: Language;
  skipAnimations: boolean;
  onToggleSkip: () => void;
};

/** The table during förberedelserundan, and its end card (S-016.6, from the S-016.2 prototype). */
export function ForberedelseTable({ prep, t, language, skipAnimations, onToggleSkip }: Props) {
  const [handRef, handWidth] = useElementWidth();
  const text = { t, language };
  const { view, selection, message, shake, end } = prep;
  const round = view.förberedelse;
  const inRound = view.phase === 'förberedelserundan' && round !== null && end === null;
  const iAmKlar = round?.klar[view.me] ?? false;
  const canAct = inRound && !iAmKlar;

  const targets = prepTargets(view, canAct ? selection : null);
  const tags = fromBotTags(view);
  const anyTag = inRound && tags.some((tag) => tag !== null);
  const nameOf = (id: number) => view.opponents.find((o) => o.id === id)?.name ?? '';

  // B-002: the fan tightens as the hand grows; S-024: drawn in game order.
  const hand = handLayout(view.hand.length, handWidth || 336);
  const shownHand = sortHandForDisplay(view.hand);
  const selectedHandId = selection?.zone === 'hand' ? cardId(selection.card) : null;

  const summary = end ? endSummary(end.events, end.before, end.after, text) : null;
  const status = summary
    ? summary.status
    : prep.status.type === 'start'
      ? t('prep.statusStart')
      : prep.status.type === 'klar'
        ? t('prep.youKlarStatus')
        : describePrepEvents(prep.status.events, prep.status.before, prep.status.after, text);

  let messageText = '';
  let messageRefuse = false;
  if (message?.type === 'selection') messageText = selectionText(selection, view, text) ?? '';
  if (message?.type === 'refusal') {
    messageText = refusalText(message.refusal, view, text);
    messageRefuse = true;
  }
  if (message?.type === 'lost') {
    messageText = selectionLostText(message.bot, view, text);
    messageRefuse = true;
  }

  const klar = end
    ? { label: t('prep.allKlar'), disabled: true, note: null, refuse: false }
    : klarButton(view, prep.klarPressed, text);

  return (
    <div
      className="screen table-screen prep-screen"
      onPointerDown={prep.pointerDown}
      onPointerUp={prep.pointerUp}
      onPointerCancel={prep.pointerUp}
    >
      <h1 className="prep-title">{t('prep.title')}</h1>
      <p className="intro">
        {!prep.moved && `${t('prep.intro')} `}
        <button type="button" className="rules-toggle" onClick={prep.toggleRules}>
          {prep.showRules ? t('prep.rulesHide') : t('prep.rulesShow')}
        </button>
      </p>
      {prep.showRules && (
        <ul className="rules">
          {PREP_RULES[language].map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      )}

      {canAct && prep.liftLines.length > 0 && (
        <div className="banner" role="status">
          <strong>{t('prep.liftTitle')}</strong>
          <ul>
            {prep.liftLines.map((line, i) => (
              <li key={i}>{liftLineText(line, view, text)}</li>
            ))}
          </ul>
          {t('prep.liftBody')}
        </div>
      )}

      <div className="opponents">
        {view.opponents.map((opponent) => (
          <OpponentPanel
            key={opponent.id}
            opponent={opponent}
            active={inRound && prep.activeBot === opponent.id}
            klarChip={inRound && round?.klar[opponent.id] ? t('prep.klarChip') : null}
            targets={targets.opponents[opponent.id]}
            dimmed={canAct && selection !== null}
            shakePlats={shake?.zone === 'opponent' && shake.player === opponent.id ? shake.plats : null}
            glowing={prep.glowing}
            handLabel={t('prep.handCount', { name: opponent.name, n: opponent.handCount })}
            onTapPlats={(plats) => prep.tap({ type: 'opponent', player: opponent.id, plats })}
          />
        ))}
      </div>

      <div className="status-row">
        <div className="pile-slot prep-dragstapeln" data-zone="dragstapeln">
          <span className="slot-label">{t('zone.dragstapeln')}</span>
          {view.dragstapelnCount > 0 ? (
            <span className="count">{view.dragstapelnCount}</span>
          ) : (
            <span className="count">{t('zone.empty')}</span>
          )}
        </div>
        <div className="status" data-zone="status" role="status">
          {status}
        </div>
      </div>

      <div className="zone-label">{t('prep.myPlatser')}</div>
      <div className="my-platser platser" data-zone="my-platser">
        {view.platser.map((plats, p) => {
          const own = targets.own[p];
          const picked = canAct && selection?.zone === 'plats' && selection.plats === p;
          const chip =
            own === 'here' ? t('prep.chipHere') : own === 'lay' ? t('prep.chipLay') : own === 'swap' ? t('prep.chipSwap') : null;
          const n = plats.öppna.length;
          const tag = tags[p];
          return (
            <div key={p} className="plats-column" data-plats={p}>
              {anyTag && <span className="from-tag">{tag !== null ? t('prep.fromTag', { bot: nameOf(tag) }) : ''}</span>}
              <PlatsView
                plats={plats}
                size="small"
                emptyLabel={t('zone.empty')}
                target={own !== null}
                chip={chip}
                dimmed={canAct && selection !== null && own === null && !picked}
                picked={picked}
                shake={shake?.zone === 'own' && shake.plats === p}
                glowing={prep.glowing}
                onClick={() => prep.tap({ type: 'own', plats: p })}
              />
              {canAct && n > 0 && (
                <button type="button" className="secondary take-up" onClick={() => prep.tap({ type: 'take-up', plats: p })}>
                  {n > 1 ? t('prep.takeUp', { n: n - 1 }) : t('prep.takeLast')}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className={`msg ${messageRefuse ? 'msg-refuse' : ''}`} data-zone="message" role="alert">
        {messageText}
      </div>

      <div className={`my-hand ${hand.overflows ? 'my-hand-scroll' : ''}`} data-zone="hand" ref={handRef}>
        {shownHand.map((card, index) => {
          const extra: string[] = [];
          if (canAct && targets.hand) extra.push('card-target');
          return (
            <CardView
              key={cardId(card)}
              card={card}
              size="medium"
              style={{ marginLeft: index === 0 ? 0 : hand.step - CARD_WIDTH }}
              selected={canAct && selectedHandId === cardId(card)}
              className={extra.join(' ') || undefined}
              tag={prep.newCards.includes(cardId(card)) ? t('prep.newTag') : null}
              onClick={() => prep.tap({ type: 'hand', card })}
            />
          );
        })}
      </div>

      <div className="bar">
        <button
          type="button"
          className="primary klar"
          disabled={klar.disabled}
          onClick={() => prep.tap({ type: 'klar' })}
        >
          {klar.label}
        </button>
        {klar.note && <div className={`klar-note ${klar.refuse ? 'klar-note-refuse' : ''}`}>{klar.note}</div>}
        <button type="button" className="skip" onClick={onToggleSkip}>
          {skipAnimations ? t('action.unskip') : t('action.skip')}
        </button>
      </div>

      {prep.confirm && !end && <ConfirmSheet prep={prep} text={text} />}

      {end && summary && (
        <div className="overlay overlay-centre" onClick={prep.closeEnd}>
          <div className="endcard">
            <h2>{t('prep.endTitle')}</h2>
            {summary.refill && <p className="refill">{summary.refill}</p>}
            <p className="starter">{summary.starter}</p>
            <button type="button" className="primary" onClick={prep.closeEnd}>
              {t('prep.ok')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ConfirmSheet({ prep, text }: { prep: ForberedelseController; text: { t: Translate; language: Language } }) {
  const move = prep.confirm!;
  const sheet = confirmText(move, prep.view, text);
  return (
    <div className="overlay">
      <div className="sheet" role="dialog" aria-modal="true">
        <h2>{sheet.title}</h2>
        <p>{sheet.body}</p>
        <p className="small">{sheet.note}</p>
        <div className="sheet-buttons">
          <button type="button" className="secondary" onClick={prep.cancelLay}>
            {sheet.cancel}
          </button>
          <button type="button" className="primary" onClick={prep.confirmLay}>
            {sheet.ok}
          </button>
        </div>
      </div>
    </div>
  );
}
