import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { applyFörberedelseMove } from '../engine/forberedelse';
import { GameState } from '../engine/state';
import { Language, translator } from '../i18n/strings';
import { PrepSpec, humanView, prepState } from './forberedelseFixtures';
import { GameTable } from './GameTable';
import { Node, byClass, findAll, hasClass, one, oneByClass, parse, textOf } from './markup';
import { PrepAction } from './useForberedelse';
import { GameController } from './useGame';

/**
 * S-016.6 in play: the bots' rows as B-019 fixes them, platser with several
 * cards kept as stacks (G-4), and the start of play after förberedelserundan
 * (G-3). The hand tests in GameTable.test.ts stay as they are.
 */

const PLAY: PrepSpec = {
  human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '5♥', 'Q♦ Q♣'] },
  bots: [
    { hand: 'A♥ 3♦ 5♠', platser: ['4♠ 4♥ 4♣', 'J♣', '8♥'] },
    { hand: '6♦ 5♦', platser: ['9♦', 'J♠', 'A♠'] },
  ],
  dragstapeln: 12,
  phase: 'play',
};

function controller(state: GameState, startBanner: PrepAction | null = null): GameController {
  const noop = () => {};
  const fake = {
    state,
    lastEvents: [],
    reveal: null,
    selection: null,
    selectedCards: [],
    canPlaySelection: false,
    myMoves: [],
    isMyTurn: state.turn === 0,
    humanIsOut: false,
    toggleCard: noop,
    playSelection: noop,
    selectedDoltIndex: null,
    selectDolt: noop,
    turnSelectedDolt: noop,
    commit: noop,
    reset: noop,
    prep: null,
    startBanner,
  };
  return fake as unknown as GameController;
}

function render(game: GameController, language: Language = 'sv'): Node {
  return parse(
    renderToStaticMarkup(createElement(GameTable, { game, t: translator(language), skipAnimations: false, onToggleSkip: () => {} })),
  );
}

const panel = (root: Node, id: number) => one(root, (n) => n.attrs['data-player'] === String(id), `Bot ${id}'s panel`);
const myPlats = (root: Node, p: number) =>
  one(
    one(root, (n) => n.attrs['data-zone'] === 'my-platser', 'my-platser'),
    (n) => hasClass(n, 'plats-column') && n.attrs['data-plats'] === String(p),
    `own plats ${p}`,
  );
const isCard = (n: Node) => hasClass(n, 'card');

describe('B-019 in play: a bot\'s row is laid out like the human\'s', () => {
  it('draws three platser, each its open cards over one dolt bordskort, and nothing else that looks like a card', () => {
    const root = render(controller(prepState(PLAY)));
    for (const id of [1, 2]) {
      const p = panel(root, id);
      const platser = byClass(p, 'plats');
      expect(platser).toHaveLength(3);
      for (const plats of platser) {
        expect(plats.children.filter((n) => hasClass(n, 'plats-dolt') && hasClass(n, 'card-back'))).toHaveLength(1);
      }
      expect(findAll(p, isCard)).toHaveLength(platser.flatMap((plats) => findAll(plats, isCard)).length);
    }
  });

  it('shows a bot\'s hand as the hand-fan icon and a number', () => {
    const hand = oneByClass(panel(render(controller(prepState(PLAY))), 2), 'hand-count');
    expect(findAll(hand, (n) => n.tag === 'svg')).toHaveLength(1);
    expect(textOf(hand)).toBe('2');
  });
});

describe('G-4: platser with several cards keep their stack and pip in play', () => {
  it('the human\'s', () => {
    const plats = oneByClass(myPlats(render(controller(prepState(PLAY))), 2), 'plats');
    expect(hasClass(plats, 'plats-small')).toBe(true);
    expect(plats.children.filter((n) => hasClass(n, 'plats-open'))).toHaveLength(2);
    expect(byClass(plats, 'plats-count').map(textOf)).toEqual(['×2']);
  });

  it('a bot\'s', () => {
    const plats = byClass(panel(render(controller(prepState(PLAY))), 1), 'plats')[0];
    expect(byClass(plats, 'plats-count').map(textOf)).toEqual(['×3']);
  });

  it('a plats whose open cards are played shows its own dolt bordskort, in its own place, with no Tom slot', () => {
    const state = prepState({ ...PLAY, human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } });
    const plats = oneByClass(myPlats(render(controller(state)), 1), 'plats');
    expect(plats.children.filter((n) => hasClass(n, 'plats-dolt'))).toHaveLength(1);
    expect(plats.children.filter((n) => hasClass(n, 'plats-open'))).toHaveLength(0);
    expect(byClass(plats, 'plats-slot')).toHaveLength(0);
  });
});

describe('G-3: play begins', () => {
  function ended(humanHand: string, botHand: string) {
    const state = prepState({
      human: { hand: humanHand, platser: ['7♠', '5♥', 'Q♦'] },
      bots: [
        { hand: '6♠ 8♥ A♥', platser: ['4♠', 'J♣', 'K♦'] },
        { hand: botHand, platser: ['J♠', 'A♠', '2♣'] },
      ],
      dragstapeln: '8♦ 3♣',
      klar: [false, true, true],
    });
    const { state: next, events } = applyFörberedelseMove(state, state.turn, { type: 'klar' });
    return { next, banner: { events, before: humanView(state), after: humanView(next) } };
  }

  it('changes the heading, repeats the refill and who starts in a banner, and in the status line', () => {
    const { next, banner } = ended('9♣', '5♦ 9♦ 10♠');
    const root = render(controller(next, banner));
    expect(textOf(one(root, (n) => n.tag === 'h1'))).toBe('Spelet börjar');
    const shown = textOf(oneByClass(root, 'banner'));
    expect(shown).toContain('Du drog 3♣ 8♦ från dragstapeln, upp till 3 kort på handen.');
    expect(shown).toContain('Du börjar – din 3♣ är lägst kort på handen.');
    expect(textOf(oneByClass(root, 'status'))).toBe('Du börjar – lägst kort på handen. Din tur.');
  });

  it('names the bot that starts, in English too', () => {
    const { next, banner } = ended('9♣ K♥ 8♣', '3♦ 9♦ 10♠');
    expect(textOf(oneByClass(render(controller(next, banner)), 'status'))).toBe(
      'Bot 2 börjar – lägst kort på handen. Väntar på Bot 2…',
    );
    const en = render(controller(next, banner), 'en');
    expect(textOf(one(en, (n) => n.tag === 'h1'))).toBe('Play begins');
    expect(textOf(oneByClass(en, 'status'))).toBe('Bot 2 goes first – lowest card in hand. Waiting for Bot 2…');
  });

  it('shows no heading or banner without a round behind it', () => {
    const root = render(controller(prepState(PLAY)));
    expect(byClass(root, 'banner')).toHaveLength(0);
  });
});
