import { describe, expect, it } from 'vitest';
import { FörberedelseEvent, FörberedelseMove, applyFörberedelseMove } from '../engine/forberedelse';
import { GameState } from '../engine/state';
import { PlayerView } from '../engine/view';
import { Language, translator } from '../i18n/strings';
import { LayOnOpponent, Refusal } from './forberedelseTaps';
import {
  TextContext,
  confirmText,
  describePrepEvents,
  endSummary,
  klarButton,
  liftLineText,
  refusalText,
  selectionLostText,
  selectionText,
} from './forberedelseText';
import { PrepSpec, card, humanView, prepState } from './forberedelseFixtures';

/**
 * Every line förberedelserundan writes, in the words of the S-016.2
 * prototype (STR.sv and STR.en), which the product owner approved (Q-32).
 */

const sv: TextContext = { t: translator('sv'), language: 'sv' };
const en: TextContext = { t: translator('en'), language: 'en' };
const text = (language: Language) => (language === 'sv' ? sv : en);

const SAMPLE: PrepSpec = {
  human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '5♥', 'Q♦ Q♣'] },
  bots: [
    { hand: 'A♥ 3♦ 5♠', platser: ['4♠', 'J♣', '8♥'] },
    { hand: '7♦ 5♦ 4♣', platser: ['9♦', 'J♠', 'A♠'] },
    { hand: '8♣ 10♦ 4♥', platser: ['K♠', '5♣', '3♥'] },
  ],
  dragstapeln: '6♥ 9♠',
};

/** One action, applied by the engine for whoever holds the turn in the fixture, and its status line. */
function line(spec: Partial<PrepSpec>, move: FörberedelseMove, language: Language = 'sv'): string {
  const state: GameState = prepState({ ...SAMPLE, ...spec });
  const { state: next, events } = applyFörberedelseMove(state, state.turn, move);
  return describePrepEvents(events, humanView(state), humanView(next), text(language));
}

function lines(spec: Partial<PrepSpec>, moves: FörberedelseMove[], language: Language = 'sv'): string {
  let state: GameState = prepState({ ...SAMPLE, ...spec });
  const before = humanView(state);
  const events: FörberedelseEvent[] = [];
  for (const move of moves) {
    const result = applyFörberedelseMove(state, state.turn, move);
    state = result.state;
    events.push(...result.events);
  }
  return describePrepEvents(events, before, humanView(state), text(language));
}

const lay = (l: string, player: number, plats: number): LayOnOpponent => ({
  type: 'lägg-på',
  card: card(l),
  player,
  plats,
});

describe('the status line for the human\'s moves (C-7, C-9, C-10)', () => {
  it('a swap names both cards', () => {
    expect(line({}, { type: 'byt', card: card('K♥'), plats: 1 })).toBe('Du lade ut K♥ och tog 5♥ till handen.');
    expect(line({}, { type: 'byt', card: card('K♥'), plats: 1 }, 'en')).toBe(
      'You put out K♥ and took 5♥ into your hand.',
    );
  });

  it('a lay on an own plats names the card drawn (Q-29)', () => {
    expect(line({}, lay('7♣', 0, 0))).toBe('Du lade 7♣ på din 7:a. Du drog 9♠.');
    expect(line({}, lay('7♣', 0, 0), 'en')).toBe('You put 7♣ on your 7. You drew 9♠.');
  });

  it('says why nothing was drawn: 3 or more in hand', () => {
    const spec = { human: { hand: '4♦ K♥ 7♣ 9♣', platser: ['7♠', '5♥', 'Q♦ Q♣'] } } as Partial<PrepSpec>;
    expect(line(spec, lay('7♣', 0, 0))).toBe('Du lade 7♣ på din 7:a. Du drog inget – du har redan 3 kort.');
    expect(line(spec, lay('7♣', 0, 0), 'en')).toBe(
      'You put 7♣ on your 7. You drew nothing – you already have 3 cards.',
    );
  });

  it('says why nothing was drawn: dragstapeln is empty', () => {
    expect(line({ dragstapeln: '' }, lay('7♣', 0, 0))).toBe(
      'Du lade 7♣ på din 7:a. Dragstapeln är slut – du drog inget.',
    );
    expect(line({ dragstapeln: '' }, lay('7♣', 0, 0), 'en')).toBe(
      'You put 7♣ on your 7. The draw pile is empty – you drew nothing.',
    );
  });

  it('a card on an empty own plats (Q-31)', () => {
    const spec = { human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } } as Partial<PrepSpec>;
    expect(line(spec, lay('4♦', 0, 1))).toBe('Du lade 4♦ på en tom plats. Du drog 9♠.');
    expect(line(spec, lay('4♦', 0, 1), 'en')).toBe('You put 4♦ on an empty spot. You drew 9♠.');
  });

  it('a lay on a bot, with the rank in Swedish grammar (H-2)', () => {
    expect(line({}, lay('4♦', 1, 0))).toBe('Du lade 4♦ på Bot 1:s 4:a. Du drog 9♠.');
    expect(line({}, lay('4♦', 1, 0), 'en')).toBe("You placed 4♦ on Bot 1's 4. You drew 9♠.");
  });

  it('C-9: a lay on a bot that is Klar says its Klar is lifted', () => {
    const spec = { klar: [false, true, false, false] };
    expect(line(spec, lay('4♦', 1, 0))).toBe('Du lade 4♦ på Bot 1:s 4:a. Du drog 9♠. Bot 1 är inte klar längre.');
    expect(line(spec, lay('4♦', 1, 0), 'en')).toBe(
      "You placed 4♦ on Bot 1's 4. You drew 9♠. Bot 1 is no longer ready.",
    );
  });

  it('C-4: taking up names the cards, in their order on the plats', () => {
    const spec = { human: { hand: '4♦ K♥', platser: ['7♠ 7♥ 7♣', '5♥', 'Q♦'] } } as Partial<PrepSpec>;
    const takeUp: FörberedelseMove[] = [
      { type: 'ta-upp', card: card('7♣'), plats: 0 },
      { type: 'ta-upp', card: card('7♥'), plats: 0 },
    ];
    expect(lines(spec, takeUp)).toBe('Du tog upp 7♥ 7♣.');
    expect(lines(spec, takeUp, 'en')).toBe('You picked up 7♥ 7♣.');
  });

  it('C-4: taking up the last card says the plats must be filled before Klar (Q-31)', () => {
    expect(line({}, { type: 'ta-upp', card: card('5♥'), plats: 1 })).toBe(
      'Du tog upp 5♥. Platsen är tom – lägg ett kort där innan du trycker Klar.',
    );
    expect(line({}, { type: 'ta-upp', card: card('5♥'), plats: 1 }, 'en')).toBe(
      'You picked up 5♥. The spot is empty – put a card there before you press Ready.',
    );
  });
});

describe('the status line for the bots\' moves (F-3, design choice 3)', () => {
  it('a bot\'s swap names both cards, which are both public', () => {
    expect(line({ turn: 1 }, { type: 'byt', card: card('A♥'), plats: 0 })).toBe(
      'Bot 1 lade ut A♥ och tog 4♠ till handen.',
    );
    expect(line({ turn: 1 }, { type: 'byt', card: card('A♥'), plats: 0 }, 'en')).toBe(
      'Bot 1 put out A♥ and took 4♠ into its hand.',
    );
  });

  it('a bot taking up', () => {
    const spec = { turn: 1, bots: [{ hand: 'A♥ 3♦ 5♠', platser: ['4♠ 4♦', 'J♣', '8♥'] }, SAMPLE.bots[1], SAMPLE.bots[2]] };
    const human = { hand: 'K♥ 7♣ 6♣', platser: ['7♠', '5♥', 'Q♦ Q♣'] } as PrepSpec['human'];
    expect(line({ ...spec, human } as Partial<PrepSpec>, { type: 'ta-upp', card: card('4♦'), plats: 0 })).toBe(
      'Bot 1 tog upp 4♦ från sin plats.',
    );
  });

  it('a bot\'s lay on the human counts what it drew, never names it', () => {
    expect(line({ turn: 2 }, lay('7♦', 0, 0))).toBe('Bot 2 lade en 7:a på din 7:a. Bot 2 drog 1 kort.');
    expect(line({ turn: 2 }, lay('7♦', 0, 0), 'en')).toBe('Bot 2 placed a 7 on your 7. Bot 2 drew 1 card(s).');
  });

  it('a bot\'s lay on a bot that is Klar', () => {
    const spec = { turn: 3, klar: [false, true, false, false] };
    expect(line(spec, lay('4♥', 1, 0))).toBe('Bot 3 lade en 4:a på Bot 1:s 4:a. Bot 3 drog 1 kort. Bot 1 är inte klar längre.');
    expect(line(spec, lay('4♥', 1, 0), 'en')).toBe(
      "Bot 3 placed a 4 on Bot 1's 4. Bot 3 drew 1 card(s). Bot 1 is no longer ready.",
    );
  });

  it('a bot\'s Klar', () => {
    expect(line({ turn: 2 }, { type: 'klar' })).toBe('Bot 2 är klar.');
    expect(line({ turn: 2 }, { type: 'klar' }, 'en')).toBe('Bot 2 is ready.');
  });

  it('F-10: one line of the banner, without the draw', () => {
    const v = humanView(prepState(SAMPLE));
    expect(liftLineText({ bot: 2, rank: '7' }, v, sv)).toBe('Bot 2 lade en 7:a på din 7:a.');
    expect(liftLineText({ bot: 2, rank: 'A' }, v, sv)).toBe('Bot 2 lade ett ess på ditt ess.');
    expect(liftLineText({ bot: 2, rank: '7' }, v, en)).toBe('Bot 2 placed a 7 on your 7.');
    expect(liftLineText({ bot: 2, rank: '8' }, v, en)).toBe('Bot 2 placed an 8 on your 8.');
  });
});

describe('the message line (D-3, F-5)', () => {
  const v = humanView(prepState({ ...SAMPLE, human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '5♥', ''] } }));

  it('says what to do with a selected hand card', () => {
    expect(selectionText({ zone: 'hand', card: card('7♣') }, v, sv)).toBe('7♣ vald. Tryck på en plats med guldram.');
    expect(selectionText({ zone: 'hand', card: card('7♣') }, v, en)).toBe('7♣ selected. Tap a spot with a gold frame.');
  });

  it('says what to do with a selected plats', () => {
    expect(selectionText({ zone: 'plats', plats: 1 }, v, sv)).toBe('5♥ vald. Tryck på ett kort på handen för att byta.');
    expect(selectionText({ zone: 'plats', plats: 1 }, v, en)).toBe('5♥ selected. Tap a card in your hand to swap.');
  });

  it('says what to do with a selected empty plats (C-4a)', () => {
    expect(selectionText({ zone: 'plats', plats: 2 }, v, sv)).toBe(
      'Tom plats vald. Tryck på ett kort på handen för att lägga det här.',
    );
    expect(selectionText({ zone: 'plats', plats: 2 }, v, en)).toBe(
      'Empty spot selected. Tap a card in your hand to put it here.',
    );
  });

  it('is empty with nothing selected', () => {
    expect(selectionText(null, v, sv)).toBeNull();
  });

  it('F-5: says why a selected plats was let go', () => {
    expect(selectionLostText(1, v, sv)).toBe(
      'Bot 1 lade ett kort på platsen du valde, så den kan inte bytas längre. Välj igen.',
    );
    expect(selectionLostText(1, v, en)).toBe(
      'Bot 1 placed a card on the spot you chose, so it can no longer be swapped. Choose again.',
    );
  });
});

describe('refusals, word for word (D-4)', () => {
  const v = humanView(prepState(SAMPLE));
  const cases: [Refusal, string, string][] = [
    [
      { type: 'rank', card: card('7♣'), player: 1, rank: 'J' },
      'Bara samma valör: din 7♣ kan inte läggas på Bot 1:s knekt.',
      "Same rank only: your 7♣ cannot go on Bot 1's jack.",
    ],
    [
      { type: 'multi', count: 2 },
      'Platsen har 2 kort och kan inte bytas bort. Lägg bara samma valör där, eller ta upp de extra först.',
      'This spot holds 2 cards and cannot be swapped away. Only the same rank goes there – or pick the extras up first.',
    ],
    [
      { type: 'multi-unselected', count: 2 },
      'Platsen har 2 kort och kan inte bytas bort. Tryck Ta upp för att ta upp de extra.',
      'This spot holds 2 cards and cannot be swapped away. Tap Pick up to take the extras.',
    ],
    [
      { type: 'pick-first', player: 1 },
      'Välj först ett kort på handen att lägga på Bot 1.',
      'First choose a hand card to place on Bot 1.',
    ],
    [{ type: 'own-only' }, 'Du byter bara med dina egna platser.', 'You can only swap with your own spots.'],
    [
      { type: 'klar-blocked' },
      'Lägg ett kort på varje plats innan du trycker Klar.',
      'Put a card on every spot before you press Ready.',
    ],
    [
      { type: 'is-klar' },
      'Du har tryckt Klar. Lägger någon ett kort på dig får du göra fler drag.',
      'You have pressed Ready. If someone places a card on you, you can move again.',
    ],
    [{ type: 'over' }, 'Förberedelserundan är slut.', 'The preparation round is over.'],
  ];

  for (const [refusal, swedish, english] of cases) {
    it(refusal.type, () => {
      expect(refusalText(refusal, v, sv)).toBe(swedish);
      expect(refusalText(refusal, v, en)).toBe(english);
    });
  }
});

describe('refusals the prototype did not need', () => {
  const v = humanView(prepState(SAMPLE));
  /** At most two lines at 360 px: no longer than the longest reason in D-4. */
  const TWO_LINES = 115;

  it('too few hand cards left: gives the hand after the lay, the empty platser and dragstapeln', () => {
    const one: Refusal = { type: 'too-few-left', handAfter: 0, empty: 1, dragstapelnCount: 0 };
    const two: Refusal = { type: 'too-few-left', handAfter: 1, empty: 2, dragstapelnCount: 0 };
    const sv1 = refusalText(one, v, sv);
    const sv2 = refusalText(two, v, sv);
    const en1 = refusalText(one, v, en);
    const en2 = refusalText(two, v, en);
    expect(sv1).toMatch(/\b0 kort\b/);
    expect(sv1).toContain('1 tom plats');
    expect(sv2).toMatch(/\b1 kort\b/);
    expect(sv2).toContain('2 tomma platser');
    expect(sv1).toMatch(/dragstapeln/i);
    expect(en1).toMatch(/\b0 cards\b/);
    expect(en1).toContain('1 empty spot');
    expect(en2).toMatch(/\b1 card\b/);
    expect(en2).toContain('2 empty spots');
    expect(en1).toMatch(/draw pile/i);
    for (const s of [sv1, sv2, en1, en2]) expect(s.length).toBeLessThanOrEqual(TWO_LINES);
  });

  it('the cap on lays is reached', () => {
    for (const ctx of [sv, en]) {
      const s = refusalText({ type: 'cap-reached' }, v, ctx);
      expect(s.length).toBeGreaterThan(0);
      expect(s.length).toBeLessThanOrEqual(TWO_LINES);
    }
  });

  it('an opponent\'s empty plats (C-4b)', () => {
    expect(refusalText({ type: 'opponent-empty', player: 1 }, v, sv)).toMatch(/Bot 1.*tom/);
    expect(refusalText({ type: 'opponent-empty', player: 1 }, v, en)).toMatch(/Bot 1.*empty/);
  });
});

describe('the first-lay sheet (E-1, E-2)', () => {
  const sheet = (spec: Partial<PrepSpec>, language: Language = 'sv') =>
    confirmText(lay('4♦', 1, 0), humanView(prepState({ ...SAMPLE, ...spec })), text(language));

  it('names the card and the bot, and says the draw', () => {
    expect(sheet({})).toEqual({
      title: 'Lägga på Bot 1?',
      body: 'Du lägger din 4♦ på Bot 1:s 4:a. Det går inte att ångra. Sedan drar du upp till 3 kort på handen från dragstapeln.',
      note: 'Frågan kommer bara första gången i partiet.',
      ok: 'Lägg 4♦',
      cancel: 'Avbryt',
    });
  });

  it('in English', () => {
    expect(sheet({}, 'en')).toEqual({
      title: 'Place on Bot 1?',
      body: "You place your 4♦ on Bot 1's 4. This cannot be undone. Then you draw from the draw pile until you hold 3 cards.",
      note: 'You are only asked the first time in a game.',
      ok: 'Place 4♦',
      cancel: 'Cancel',
    });
  });

  it('with 3 or more left after the lay, says nothing is drawn', () => {
    expect(sheet({ human: { hand: '4♦ K♥ 7♣ 9♣', platser: ['7♠', '5♥', 'Q♦'] } }).body).toMatch(
      / Du har kvar 3 kort eller fler på handen, så du drar inget\.$/,
    );
  });

  it('with dragstapeln empty, says so', () => {
    expect(sheet({ dragstapeln: '' }).body).toMatch(/ Dragstapeln är slut, så du drar inget\.$/);
    expect(sheet({ dragstapeln: '' }, 'en').body).toMatch(/ The draw pile is empty, so you draw nothing\.$/);
  });
});

describe('the Klar button (F-7, F-7a, F-8, F-11)', () => {
  const v = (spec: Partial<PrepSpec>) => humanView(prepState({ ...SAMPLE, ...spec }));
  const empty = { human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } } as Partial<PrepSpec>;

  it('reads Klar, enabled', () => {
    expect(klarButton(v({}), false, sv)).toEqual({ label: 'Klar', disabled: false, note: null, refuse: false });
    expect(klarButton(v({}), false, en)).toEqual({ label: 'Ready', disabled: false, note: null, refuse: false });
  });

  it('is disabled while a plats is empty, with the reason under it in red', () => {
    expect(klarButton(v(empty), false, sv)).toEqual({
      label: 'Klar',
      disabled: true,
      note: 'Lägg ett kort på varje plats innan du trycker Klar.',
      refuse: true,
    });
  });

  it('waits for the bots once pressed', () => {
    expect(klarButton(v({ klar: [true, false, false, false] }), true, sv)).toEqual({
      label: 'Väntar på bottarna…',
      disabled: true,
      note: 'Du är klar.',
      refuse: false,
    });
    expect(klarButton(v({ klar: [true, false, false, false] }), true, en)).toEqual({
      label: 'Waiting for the bots…',
      disabled: true,
      note: 'You are ready.',
      refuse: false,
    });
  });

  it('reads Klar igen after a lift, and is still blocked by an empty plats', () => {
    expect(klarButton(v({}), true, sv).label).toBe('Klar igen');
    expect(klarButton(v({}), true, en).label).toBe('Ready again');
    expect(klarButton(v(empty), true, sv)).toMatchObject({ label: 'Klar igen', disabled: true, refuse: true });
  });
});

describe('the end of the round (G-1)', () => {
  /** Everyone but the human is Klar; the human's Klar ends the round. */
  function end(spec: Partial<PrepSpec>, language: Language = 'sv') {
    const state = prepState({
      human: { hand: '9♣', platser: ['7♠', '5♥', 'Q♦'] },
      bots: [
        { hand: '6♠ 8♥ A♥', platser: ['4♠', 'J♣', 'K♦'] },
        { hand: '5♦ 9♦ 10♠', platser: ['J♠', 'A♠', '2♣'] },
      ],
      dragstapeln: '8♦ 3♣',
      klar: [false, true, true],
      ...spec,
    });
    const before: PlayerView = humanView(state);
    const { state: next, events } = applyFörberedelseMove(state, state.turn, { type: 'klar' });
    expect(next.phase).toBe('play');
    return endSummary(events, before, humanView(next), text(language));
  }

  it('names the human\'s refill and that the human starts, with the card', () => {
    expect(end({})).toEqual({
      refill: 'Du drog 3♣ 8♦ från dragstapeln, upp till 3 kort på handen.',
      starter: 'Du börjar – din 3♣ är lägst kort på handen.',
      status: 'Alla är klara. Alla med färre än 3 kort fyller på till 3.',
    });
    expect(end({}, 'en')).toEqual({
      refill: 'You drew 3♣ 8♦ from the draw pile, up to 3 cards in hand.',
      starter: 'You go first – your 3♣ is the lowest card in hand.',
      status: 'Everyone is ready. Everyone with fewer than 3 cards draws up to 3.',
    });
  });

  it('says nothing was drawn when dragstapeln is empty', () => {
    expect(end({ dragstapeln: '' }).refill).toBe('Dragstapeln är slut – du drog inget.');
  });

  it('has no refill line for a human holding 3, and never names a bot\'s card', () => {
    const summary = end({
      human: { hand: '9♣ K♥ 8♣', platser: ['7♠', '5♥', 'Q♦'] },
      bots: [
        { hand: '6♠ 8♥ A♥', platser: ['4♠', 'J♣', 'K♦'] },
        { hand: '3♦ 9♦ 10♠', platser: ['J♠', 'A♠', '2♣'] },
      ],
    });
    expect(summary.refill).toBeNull();
    expect(summary.starter).toBe('Bot 2 börjar – lägst kort på handen.');
    expect(end({ human: { hand: '9♣ K♥ 8♣', platser: ['7♠', '5♥', 'Q♦'] }, bots: [
      { hand: '6♠ 8♥ A♥', platser: ['4♠', 'J♣', 'K♦'] },
      { hand: '3♦ 9♦ 10♠', platser: ['J♠', 'A♠', '2♣'] },
    ] }, 'en').starter).toBe('Bot 2 goes first – lowest card in hand.');
  });
});
