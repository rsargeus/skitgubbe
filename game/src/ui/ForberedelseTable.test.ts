import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { applyFörberedelseMove } from '../engine/forberedelse';
import { Language, PREP_RULES, translator } from '../i18n/strings';
import { ForberedelseTable } from './ForberedelseTable';
import { PrepSpec, card, humanView, prepState } from './forberedelseFixtures';
import { handLayout } from './handLayout';
import { Node, byAttr, byClass, findAll, hasClass, one, oneByClass, parse, textOf } from './markup';
import { ForberedelseController } from './useForberedelse';

/**
 * The förberedelserundan table as the human sees it (S-016.2 criteria A to
 * G), rendered to static markup with a stand-in controller, as
 * GameTable.test.ts does. The art is S-016.3's (platser.css).
 */

const TABLE: PrepSpec = {
  human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '5♥', 'Q♦ Q♣'] },
  bots: [
    { hand: 'A♥ 3♦ 5♠', platser: ['4♠ 4♥ 4♣', 'J♣', '8♥'] },
    { hand: '6♦ 5♦', platser: ['9♦', 'J♠', 'A♠'] },
    { hand: '8♣ 10♦ Q♥', platser: ['K♠', '5♣', '3♥'] },
  ],
  dragstapeln: 12,
};

const noop = () => {};

function controller(spec: Partial<PrepSpec> = {}, over: Partial<ForberedelseController> = {}): ForberedelseController {
  return {
    view: humanView(prepState({ ...TABLE, ...spec })),
    selection: null,
    message: null,
    shake: null,
    status: { type: 'start' },
    moved: false,
    showRules: false,
    confirm: null,
    klarPressed: false,
    liftLines: [],
    activeBot: null,
    glowing: [],
    newCards: [],
    end: null,
    tap: noop,
    confirmLay: noop,
    cancelLay: noop,
    toggleRules: noop,
    closeEnd: noop,
    pointerDown: noop,
    pointerUp: noop,
    ...over,
  };
}

function render(prep: ForberedelseController, language: Language = 'sv', skipAnimations = false): Node {
  return parse(
    renderToStaticMarkup(
      createElement(ForberedelseTable, { prep, t: translator(language), language, skipAnimations, onToggleSkip: noop }),
    ),
  );
}

const panel = (root: Node, id: number) => one(root, (n) => n.attrs['data-player'] === String(id), `Bot ${id}'s panel`);
const zone = (root: Node, name: string) => one(root, (n) => n.attrs['data-zone'] === name, `zone ${name}`);
const myPlats = (root: Node, p: number) =>
  one(zone(root, 'my-platser'), (n) => hasClass(n, 'plats-column') && n.attrs['data-plats'] === String(p), `own plats ${p}`);
const platsOf = (column: Node) => oneByClass(column, 'plats');
const isCard = (n: Node) => hasClass(n, 'card');
const openCards = (plats: Node) => plats.children.filter((n) => hasClass(n, 'plats-open'));
const doltCards = (plats: Node) => plats.children.filter((n) => hasClass(n, 'plats-dolt') && hasClass(n, 'card-back'));
const pip = (plats: Node) => byClass(plats, 'plats-count').map(textOf);
const klarButton = (root: Node) => one(root, (n) => n.tag === 'button' && hasClass(n, 'klar'), 'the Klar button');
const handCards = (root: Node) => findAll(zone(root, 'hand'), isCard);

describe('A: the table', () => {
  it('A-1: draws every bot\'s three platser as stacks, open cards over one dolt bordskort (B-019)', () => {
    const root = render(controller());
    for (const id of [1, 2, 3]) {
      const platser = byClass(panel(root, id), 'plats');
      expect(platser, `Bot ${id}`).toHaveLength(3);
      platser.forEach((plats, p) => {
        expect(hasClass(plats, 'plats-tiny'), `Bot ${id} plats ${p}`).toBe(true);
        expect(doltCards(plats), `Bot ${id} plats ${p}`).toHaveLength(1);
      });
    }
    expect(openCards(byClass(panel(root, 1), 'plats')[0])).toHaveLength(3);
  });

  it('A-2: draws no card in a bot\'s panel outside its platser: exactly three face-down cards', () => {
    const root = render(controller());
    for (const id of [1, 2, 3]) {
      const p = panel(root, id);
      const inPlatser = byClass(p, 'plats').flatMap((plats) => findAll(plats, isCard));
      expect(findAll(p, isCard)).toHaveLength(inPlatser.length);
      expect(findAll(p, (n) => hasClass(n, 'card-back'))).toHaveLength(3);
    }
  });

  it('A-2: shows a bot\'s hand as the hand-fan icon and a number (B-019)', () => {
    const root = render(controller());
    for (const [id, count] of [[1, '3'], [2, '2'], [3, '3']] as const) {
      const hand = oneByClass(panel(root, id), 'hand-count');
      expect(findAll(hand, (n) => n.tag === 'svg'), `Bot ${id}`).toHaveLength(1);
      expect(textOf(hand), `Bot ${id}`).toBe(count);
      expect(findAll(hand, isCard)).toHaveLength(0);
    }
  });

  it('A-3: shows every card on a plats, with a ×N pip from two cards, the human\'s too (S-016.3)', () => {
    const root = render(controller());
    const fours = byClass(panel(root, 1), 'plats')[0];
    expect(fours.attrs.style).toMatch(/--n:\s*3/);
    expect(openCards(fours).map((c) => c.attrs['aria-label'])).toEqual(['4 ♠', '4 ♥', '4 ♣']);
    expect(pip(fours)).toEqual(['×3']);
    expect(pip(byClass(panel(root, 1), 'plats')[1])).toEqual([]);

    const queens = platsOf(myPlats(root, 2));
    expect(hasClass(queens, 'plats-small')).toBe(true);
    expect(queens.attrs.style).toMatch(/--n:\s*2/);
    expect(openCards(queens)).toHaveLength(2);
    expect(pip(queens)).toEqual(['×2']);
    expect(pip(platsOf(myPlats(root, 0)))).toEqual([]);
  });

  it('A-4: an empty own plats shows its dolt bordskort under a slot marked Tom (design choice 12)', () => {
    const spec = { human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } } as Partial<PrepSpec>;
    for (const [language, word] of [['sv', 'Tom'], ['en', 'Empty']] as const) {
      const plats = platsOf(myPlats(render(controller(spec), language), 1));
      expect(doltCards(plats)).toHaveLength(1);
      expect(openCards(plats)).toHaveLength(0);
      expect(textOf(oneByClass(plats, 'plats-slot'))).toBe(word);
    }
  });

  it('A-6: a hand of 9 stays on screen at 360 px wide', () => {
    expect(handLayout(9, 360 - 24).overflows).toBe(false);
  });

  it('A-7: shows dragstapeln with its count, and no högen (design choice 7)', () => {
    const root = render(controller());
    expect(textOf(zone(root, 'dragstapeln'))).toMatch(/Dragstapeln.*12/);
    expect(byAttr(root, 'data-zone', 'högen')).toHaveLength(0);
    expect(textOf(root)).not.toContain('Högen');
  });

  it('draws the hand sorted in game order (S-024)', () => {
    expect(handCards(render(controller())).map((c) => c.attrs['aria-label'])).toEqual(['4 ♦', '7 ♣', 'K ♥']);
  });
});

describe('B: before the first move', () => {
  const INTRO =
    'Innan spelet börjar får du fritt flytta kort mellan hand och dina platser, och lägga ett handkort på en motståndares plats av samma valör. Bottarna gör sina drag samtidigt. Tryck Klar när du är nöjd.';

  it('B-1: names förberedelserundan in the heading and says what the player may do', () => {
    const root = render(controller());
    expect(textOf(one(root, (n) => n.tag === 'h1'))).toBe('Förberedelserundan');
    expect(textOf(oneByClass(root, 'intro'))).toContain(INTRO);
    expect(textOf(zone(root, 'status'))).toBe(
      'Ordna dina kort medan bottarna ordnar sina. Ingen brådska – tryck Klar när du är nöjd.',
    );
  });

  it('B-1: in English', () => {
    const root = render(controller(), 'en');
    expect(textOf(one(root, (n) => n.tag === 'h1'))).toBe('Preparation round');
    expect(textOf(oneByClass(root, 'intro'))).toContain('Press Ready when you are satisfied.');
  });

  it('B-3: folds the intro away after the first move, keeping the link', () => {
    const root = render(controller({}, { moved: true }));
    expect(textOf(oneByClass(root, 'intro'))).not.toContain(INTRO);
    expect(textOf(oneByClass(root, 'rules-toggle'))).toBe('Vad får jag göra?');
  });

  it('B-2: opens the five rules of the rules page', () => {
    for (const language of ['sv', 'en'] as const) {
      const root = render(controller({}, { showRules: true }), language);
      const rules = findAll(oneByClass(root, 'rules'), (n) => n.tag === 'li').map(textOf);
      expect(rules).toEqual(PREP_RULES[language]);
    }
    expect(textOf(oneByClass(render(controller({}, { showRules: true })), 'rules-toggle'))).toBe('Dölj');
    expect(textOf(oneByClass(render(controller({}, { showRules: false }), 'en'), 'rules-toggle'))).toBe(
      'What may I do?',
    );
  });
});

describe('C: the human\'s moves', () => {
  it('C-4: a take-up button under every own plats that holds a card', () => {
    const spec = { human: { hand: '4♦ K♥', platser: ['7♠ 7♥ 7♣', '5♥', ''] } } as Partial<PrepSpec>;
    const root = render(controller(spec));
    const button = (p: number) => findAll(myPlats(root, p), (n) => n.tag === 'button' && hasClass(n, 'take-up'));
    expect(button(0).map(textOf)).toEqual(['Ta upp 2']);
    expect(button(1).map(textOf)).toEqual(['Ta upp']);
    expect(button(2)).toHaveLength(0);

    const en = render(controller(spec), 'en');
    expect(findAll(myPlats(en, 0), (n) => hasClass(n, 'take-up')).map(textOf)).toEqual(['Pick up 2']);
  });

  it('C-4: no take-up buttons after Klar', () => {
    const root = render(controller({ klar: [true, false, false, false] }));
    expect(byClass(zone(root, 'my-platser'), 'take-up')).toHaveLength(0);
  });

  it('C-8: a card just drawn carries the "Ny" tag', () => {
    const root = render(controller({}, { newCards: ['K-hearts'] }));
    const tagged = handCards(root).filter((c) => byClass(c, 'new-tag').length > 0);
    expect(tagged.map((c) => c.attrs['aria-label'])).toEqual(['K ♥']);
    expect(textOf(oneByClass(tagged[0], 'new-tag'))).toBe('Ny');
  });

  it('C-10: the status line says what the last action did', () => {
    const state = prepState(TABLE);
    const { state: next, events } = applyFörberedelseMove(state, state.turn, { type: 'byt', card: card('K♥'), plats: 1 });
    const root = render(
      controller({}, { view: humanView(next), status: { type: 'action', events, before: humanView(state), after: humanView(next) } }),
    );
    expect(textOf(zone(root, 'status'))).toBe('Du lade ut K♥ och tog 5♥ till handen.');
  });
});

describe('D: targets and refusals', () => {
  it('D-1: frames where the selected hand card may go, with chips on own platser only', () => {
    const root = render(controller({}, { selection: { zone: 'hand', card: card('7♣') }, message: { type: 'selection' } }));
    const own = [0, 1, 2].map((p) => platsOf(myPlats(root, p)));
    expect(own.map((p) => hasClass(p, 'plats-target'))).toEqual([true, true, false]);
    expect(own.map((p) => byClass(p, 'plats-chip').map(textOf))).toEqual([['Lägg på'], ['Byt'], []]);
    expect(hasClass(own[2], 'plats-dimmed')).toBe(true);
  });

  it('D-1: frames a bot\'s plats of the same rank without a chip, and dims the rest', () => {
    const root = render(controller({}, { selection: { zone: 'hand', card: card('4♦') } }));
    const bot1 = byClass(panel(root, 1), 'plats');
    expect(bot1.map((p) => hasClass(p, 'plats-target'))).toEqual([true, false, false]);
    expect(byClass(panel(root, 1), 'plats-chip')).toHaveLength(0);
    expect(bot1.slice(1).every((p) => hasClass(p, 'plats-dimmed'))).toBe(true);
    expect(byClass(panel(root, 2), 'plats').every((p) => hasClass(p, 'plats-dimmed'))).toBe(true);
  });

  it('D-1: an empty own plats is a target for any card, "Lägg här"', () => {
    const spec = { human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } } as Partial<PrepSpec>;
    const root = render(controller(spec, { selection: { zone: 'hand', card: card('K♥') } }));
    expect(byClass(platsOf(myPlats(root, 1)), 'plats-chip').map(textOf)).toEqual(['Lägg här']);
    const en = render(controller(spec, { selection: { zone: 'hand', card: card('K♥') } }), 'en');
    expect(byClass(platsOf(myPlats(en, 1)), 'plats-chip').map(textOf)).toEqual(['Place here']);
    expect(byClass(platsOf(myPlats(en, 0)), 'plats-chip').map(textOf)).toEqual(['Swap']);
  });

  it('D-2: an own plats selected is framed, and every hand card is a target', () => {
    const root = render(controller({}, { selection: { zone: 'plats', plats: 1 } }));
    expect(hasClass(platsOf(myPlats(root, 1)), 'plats-selected')).toBe(true);
    expect(handCards(root).every((c) => hasClass(c, 'card-target'))).toBe(true);
  });

  it('D-2: the selected hand card is lifted', () => {
    const root = render(controller({}, { selection: { zone: 'hand', card: card('7♣') } }));
    expect(handCards(root).filter((c) => hasClass(c, 'card-selected')).map((c) => c.attrs['aria-label'])).toEqual([
      '7 ♣',
    ]);
  });

  it('D-3: the message line says what to do next', () => {
    const root = render(controller({}, { selection: { zone: 'hand', card: card('7♣') }, message: { type: 'selection' } }));
    const message = zone(root, 'message');
    expect(textOf(message)).toBe('7♣ vald. Tryck på en plats med guldram.');
    expect(hasClass(message, 'msg-refuse')).toBe(false);
  });

  it('D-4: a refusal shows its reason in red, and the tapped plats shakes', () => {
    const root = render(
      controller(
        {},
        {
          selection: { zone: 'hand', card: card('7♣') },
          message: { type: 'refusal', refusal: { type: 'rank', card: card('7♣'), player: 1, rank: 'J' } },
          shake: { zone: 'opponent', player: 1, plats: 1 },
        },
      ),
    );
    const message = zone(root, 'message');
    expect(textOf(message)).toBe('Bara samma valör: din 7♣ kan inte läggas på Bot 1:s knekt.');
    expect(hasClass(message, 'msg-refuse')).toBe(true);
    expect(byClass(panel(root, 1), 'plats').map((p) => hasClass(p, 'plats-shake'))).toEqual([false, true, false]);
  });

  it('F-5: says why a selected plats was let go', () => {
    const root = render(controller({}, { message: { type: 'lost', bot: 1 } }));
    expect(textOf(zone(root, 'message'))).toBe(
      'Bot 1 lade ett kort på platsen du valde, så den kan inte bytas längre. Välj igen.',
    );
  });

  it('D-5: no reason or rule hides in a tooltip', () => {
    const states: ForberedelseController[] = [
      controller(),
      controller({}, { showRules: true, selection: { zone: 'hand', card: card('4♦') } }),
      controller({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } }),
      controller({ klar: [true, false, false, false] }, { klarPressed: true }),
      controller({}, { message: { type: 'refusal', refusal: { type: 'klar-blocked' } } }),
      controller({}, { confirm: { type: 'lägg-på', card: card('4♦'), player: 1, plats: 0 } }),
    ];
    for (const prep of states) {
      expect(findAll(render(prep), (n) => 'title' in n.attrs)).toHaveLength(0);
    }
  });
});

describe('E: the first lay on a bot', () => {
  it('E-1, E-2: opens a sheet naming the card, the bot and the draw, with Avbryt and Lägg', () => {
    const root = render(controller({}, { confirm: { type: 'lägg-på', card: card('4♦'), player: 1, plats: 0 } }));
    const sheet = one(root, (n) => n.attrs.role === 'dialog', 'the sheet');
    expect(textOf(one(sheet, (n) => n.tag === 'h2'))).toBe('Lägga på Bot 1?');
    expect(textOf(sheet)).toContain(
      'Du lägger din 4♦ på Bot 1:s 4:a. Det går inte att ångra. Sedan drar du upp till 3 kort på handen från dragstapeln.',
    );
    expect(findAll(sheet, (n) => n.tag === 'button').map(textOf)).toEqual(['Avbryt', 'Lägg 4♦']);
  });

  it('shows no sheet otherwise', () => {
    expect(findAll(render(controller()), (n) => n.attrs.role === 'dialog')).toHaveLength(0);
  });
});

describe('F: the bots, Klar, and Klar again', () => {
  it('F-3: frames the panel of the bot that acted last, and makes the cards it moved glow', () => {
    const root = render(controller({}, { activeBot: 2, glowing: ['4-hearts'] }));
    expect([1, 2, 3].map((id) => hasClass(panel(root, id), 'opponent-active'))).toEqual([false, true, false]);
    const glowing = findAll(root, (n) => hasClass(n, 'card-just-laid'));
    expect(glowing.map((c) => c.attrs['aria-label'])).toEqual(['4 ♥']);
  });

  it('F-6: tags the plats where a bot\'s card lies with "Från Bot 2"', () => {
    const spec = {
      human: { hand: '4♦ K♥ 7♣', platser: ['7♠ 7♥', '5♥', 'Q♦'] },
      lays: [{ from: 2, to: 0, plats: 0, card: card('7♥') }],
    } as Partial<PrepSpec>;
    const root = render(controller(spec));
    expect(byClass(myPlats(root, 0), 'from-tag').map(textOf)).toEqual(['Från Bot 2']);
    expect(byClass(myPlats(root, 1), 'from-tag').filter((n) => textOf(n).startsWith('Från'))).toHaveLength(0);
    expect(byClass(myPlats(render(controller(spec), 'en'), 0), 'from-tag').map(textOf)).toEqual(['From Bot 2']);
  });

  it('F-7: an always-visible Klar button, enabled while every plats holds a card', () => {
    const button = klarButton(render(controller()));
    expect(textOf(button)).toBe('Klar');
    expect('disabled' in button.attrs).toBe(false);
    expect(textOf(klarButton(render(controller(), 'en')))).toBe('Ready');
  });

  it('F-7a: disabled while a plats is empty, with the reason in red right under it', () => {
    const root = render(controller({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } }));
    expect('disabled' in klarButton(root).attrs).toBe(true);
    const note = oneByClass(root, 'klar-note');
    expect(textOf(note)).toBe('Lägg ett kort på varje plats innan du trycker Klar.');
    expect(hasClass(note, 'klar-note-refuse')).toBe(true);
  });

  it('F-8: after Klar, the button waits for the bots and says the human is Klar', () => {
    const root = render(controller({ klar: [true, false, false, false] }, { klarPressed: true, status: { type: 'klar' } }));
    expect(textOf(klarButton(root))).toBe('Väntar på bottarna…');
    expect('disabled' in klarButton(root).attrs).toBe(true);
    expect(textOf(oneByClass(root, 'klar-note'))).toBe('Du är klar.');
    expect(textOf(zone(root, 'status'))).toBe('Du är klar. Väntar på bottarna…');
  });

  it('F-9: a bot that is Klar carries a Klar chip', () => {
    const root = render(controller({ klar: [false, false, true, false] }));
    expect([1, 2, 3].map((id) => byClass(panel(root, id), 'klar-chip').map(textOf))).toEqual([[], ['Klar'], []]);
    const en = render(controller({ klar: [false, false, true, false] }), 'en');
    expect(byClass(panel(en, 2), 'klar-chip').map(textOf)).toEqual(['Ready']);
  });

  it('F-10, F-11: a lift shows the banner with every lay, and the button reads Klar igen', () => {
    const root = render(controller({}, { klarPressed: true, liftLines: [{ bot: 2, rank: '7' }, { bot: 1, rank: 'A' }] }));
    const banner = oneByClass(root, 'banner');
    expect(textOf(one(banner, (n) => n.tag === 'strong'))).toBe('Du är inte klar längre');
    expect(findAll(banner, (n) => n.tag === 'li').map(textOf)).toEqual([
      'Bot 2 lade en 7:a på din 7:a.',
      'Bot 1 lade ett ess på ditt ess.',
    ]);
    expect(textOf(banner)).toContain('Gör fler drag om du vill – du kan ta upp kortet med Ta upp – och tryck Klar igen.');
    expect(textOf(klarButton(root))).toBe('Klar igen');
    expect(textOf(klarButton(render(controller({}, { klarPressed: true }), 'en')))).toBe('Ready again');
  });

  it('F-10: no banner without a lift', () => {
    expect(byClass(render(controller({}, { klarPressed: true })), 'banner')).toHaveLength(0);
  });

  it('F-4: the skip link', () => {
    expect(textOf(oneByClass(render(controller()), 'skip'))).toBe('Hoppa över animationer');
    expect(textOf(oneByClass(render(controller(), 'sv', true), 'skip'))).toBe('Visa animationer');
  });
});

describe('G: the end of förberedelserundan', () => {
  it('G-1: an end card with the refill and who starts, and the status line', () => {
    const state = prepState({
      human: { hand: '9♣', platser: ['7♠', '5♥', 'Q♦'] },
      bots: [
        { hand: '6♠ 8♥ A♥', platser: ['4♠', 'J♣', 'K♦'] },
        { hand: '5♦ 9♦ 10♠', platser: ['J♠', 'A♠', '2♣'] },
      ],
      dragstapeln: '8♦ 3♣',
      klar: [false, true, true],
    });
    const { state: next, events } = applyFörberedelseMove(state, state.turn, { type: 'klar' });
    const end = { events, before: humanView(state), after: humanView(next) };
    const root = render({ ...controller(), view: humanView(next), end });

    const card = oneByClass(root, 'endcard');
    expect(textOf(one(card, (n) => n.tag === 'h2'))).toBe('Förberedelserundan är slut');
    expect(textOf(oneByClass(card, 'refill'))).toBe('Du drog 3♣ 8♦ från dragstapeln, upp till 3 kort på handen.');
    expect(textOf(oneByClass(card, 'starter'))).toBe('Du börjar – din 3♣ är lägst kort på handen.');
    expect(findAll(card, (n) => n.tag === 'button').map(textOf)).toEqual(['Spela']);
    expect(textOf(zone(root, 'status'))).toBe('Alla är klara. Alla med färre än 3 kort fyller på till 3.');
  });
});
