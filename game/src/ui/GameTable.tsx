import { cardId } from '../engine/cards';
import { gameIsOver, platserOf, playerById } from '../engine/state';
import { toPlayerView } from '../engine/view';
import { Translate } from '../i18n/strings';
import { CardView } from './CardView';
import { CARD_WIDTH, handLayout } from './handLayout';
import { sortHandForDisplay } from './handOrder';
import { useElementWidth } from './useElementWidth';
import { describeEvents } from './eventText';
import { endSummary, textContext } from './forberedelseText';
import { OpponentPanel } from './OpponentPanel';
import { PlatsView } from './PlatsView';
import { GameController, HUMAN } from './useGame';

type Props = {
  game: GameController;
  t: Translate;
  skipAnimations: boolean;
  onToggleSkip: () => void;
};

export function GameTable({ game, t, skipAnimations, onToggleSkip }: Props) {
  const [handRef, handWidth] = useElementWidth();
  const { state, selection, selectedCards, canPlaySelection, myMoves, isMyTurn, reveal } = game;
  const me = playerById(state, HUMAN);
  const status = describeEvents(game.lastEvents, state, t);
  // The bots' rows as anyone at the table sees them (B-019).
  const view = toPlayerView(state, HUMAN);
  const myPlatser = platserOf(me);

  // G-3: play begins after förberedelserundan; the end of the round is repeated until the first move.
  const start = game.startBanner ? endSummary(game.startBanner.events, game.startBanner.before, game.startBanner.after, textContext(t)) : null;
  const starterLine = () => {
    if (state.turn === HUMAN) return t('prep.playStatusYou');
    return t('prep.playStatusBot', { bot: playerById(state, state.turn).name });
  };

  const canTake = myMoves.some((m) => m.type === 'ta-högen');
  const canChansa = myMoves.some((m) => m.type === 'chansa');
  const canStåÖver = myMoves.some((m) => m.type === 'stå-över');
  const inDolda = me.hand.length === 0 && me.öppnaBordskort.length === 0 && me.doldaBordskort.length > 0;

  // The fan tightens as the hand grows, so a big hand still fits on a phone.
  const hand = handLayout(me.hand.length, handWidth || 336);
  // Drawn in game order so equal ranks sit together; the engine's hand is left as it is.
  const shownHand = sortHandForDisplay(me.hand);

  const chansaHint = () => {
    if (state.dragstapeln.length === 0) return t('hint.noDragstapel');
    if (state.hasChansatThisTurn) return t('hint.alreadyChansat');
    return t('hint.chansaHandOnly');
  };

  return (
    <div className="screen table-screen">
      {start && (
        <>
          <h1 className="play-title">{t('prep.playTitle')}</h1>
          <div className="banner" role="status">
            <strong>{t('prep.endTitle')}</strong>
            {start.refill && <p>{start.refill}</p>}
            <p>{start.starter}</p>
          </div>
        </>
      )}

      <div className="opponents">
        {view.opponents.map((opponent) => (
          <OpponentPanel
            key={opponent.id}
            opponent={opponent}
            active={state.turn === opponent.id}
            handLabel={t('prep.handCount', { name: opponent.name, n: opponent.handCount })}
          />
        ))}
      </div>

      <div className="middle">
        <div className="pile-slot">
          <span className="slot-label">{t('zone.dragstapeln')}</span>
          {state.dragstapeln.length > 0 ? (
            <button
              type="button"
              className="pile-button"
              disabled={!canChansa}
              onClick={() => canChansa && game.commit({ type: 'chansa' })}
            >
              <CardView faceDown size="medium" />
              <span className="count">{state.dragstapeln.length}</span>
            </button>
          ) : (
            <div className="empty-slot">{t('zone.empty')}</div>
          )}
        </div>

        <div className="pile-slot">
          <span className="slot-label">{t('zone.högen')}</span>
          <button
            type="button"
            className={`pile-button ${canPlaySelection ? 'pile-target' : ''}`}
            disabled={!canPlaySelection}
            onClick={game.playSelection}
          >
            {state.högen.length > 0 ? (
              <CardView card={state.högen[state.högen.length - 1]} size="medium" />
            ) : (
              <div className="empty-slot">{t('zone.empty')}</div>
            )}
            {state.högen.length > 0 && <span className="count">{state.högen.length}</span>}
          </button>
        </div>
      </div>

      <div className="status">
        {status ??
          (start
            ? starterLine()
            : isMyTurn
              ? t('hint.yourTurn')
              : t('hint.waiting', { name: playerById(state, state.turn).name }))}
      </div>

      <div className="me">
        <div className="my-platser platser" data-zone="my-platser">
          {myPlatser.map((plats, p) => {
            // The dolt bordskort under this plats, by its index in the engine's list (vänd).
            const doltIndex = me.platsOfDolda.indexOf(p);
            const uncovered = plats.öppna.length === 0 && plats.dolt !== null;
            return (
              <div key={p} className="plats-column" data-plats={p}>
                <PlatsView
                  plats={{ öppna: plats.öppna, harDoltBordskort: plats.dolt !== null }}
                  size="small"
                  selected={selection?.zone === 'öppna' ? selection.ids : []}
                  dimCards={me.hand.length > 0}
                  onCardClick={
                    me.hand.length === 0 && isMyTurn ? (i) => game.toggleCard('öppna', plats.öppna[i]) : undefined
                  }
                  doltSelected={uncovered && game.selectedDoltIndex === doltIndex}
                  onDoltClick={uncovered && inDolda && isMyTurn ? () => game.selectDolt(doltIndex) : undefined}
                />
              </div>
            );
          })}
        </div>

        <div className={`my-hand ${hand.overflows ? 'my-hand-scroll' : ''}`} ref={handRef}>
          {shownHand.map((card, index) => (
            <CardView
              key={cardId(card)}
              card={card}
              size="medium"
              style={{ marginLeft: index === 0 ? 0 : hand.step - CARD_WIDTH }}
              selected={selection?.zone === 'hand' && selection.ids.includes(cardId(card))}
              onClick={isMyTurn ? () => game.toggleCard('hand', card) : undefined}
            />
          ))}
        </div>

        <div className="actions">
          {inDolda ? (
            <button
              type="button"
              className="primary"
              disabled={game.selectedDoltIndex === null || !isMyTurn}
              onClick={game.turnSelectedDolt}
            >
              {t('action.turn')}
            </button>
          ) : (
            <button type="button" className="primary" disabled={!canPlaySelection} onClick={game.playSelection}>
              {selectedCards.length > 1 ? t('action.play', { n: selectedCards.length }) : t('action.playOne')}
            </button>
          )}

          <button
            type="button"
            className="secondary"
            disabled={!canTake || !isMyTurn}
            onClick={() => game.commit({ type: 'ta-högen' })}
          >
            {t('action.takeHögen')}
          </button>

          <button
            type="button"
            className="secondary"
            disabled={!canChansa || !isMyTurn}
            title={canChansa ? undefined : chansaHint()}
            onClick={() => game.commit({ type: 'chansa' })}
          >
            {t('action.chansa')}
          </button>

          {canStåÖver && (
            <button type="button" className="secondary" onClick={() => game.commit({ type: 'stå-över' })}>
              {t('action.ståÖver')}
            </button>
          )}
        </div>

        <div className="hints">
          {inDolda && <span>{t('hint.dolda')}</span>}
          {!inDolda && isMyTurn && selectedCards.length > 0 && !canPlaySelection && <span>{t('hint.mustTake')}</span>}
          {!inDolda && isMyTurn && selectedCards.length > 0 && canPlaySelection && <span>{t('hint.tapHögen')}</span>}
        </div>

        <button type="button" className="skip" onClick={onToggleSkip}>
          {skipAnimations ? t('action.unskip') : t('action.skip')}
        </button>
      </div>

      {reveal && !gameIsOver(state) && (
        <div className="reveal-overlay">
          <div className={`reveal ${reveal.success ? 'reveal-ok' : 'reveal-fail'}`}>
            <CardView card={reveal.card} size="large" />
          </div>
        </div>
      )}
    </div>
  );
}
