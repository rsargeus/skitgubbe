import { describe, expect, it } from 'vitest';
import { cardId } from '../engine/cards';
import {
  FörberedelseMove,
  LAYS_PER_PLAYER,
  applyFörberedelseMove,
  förberedelseMoves,
} from '../engine/forberedelse';
import { seededRng } from '../engine/random';
import { GameState, Lay, createGame } from '../engine/state';
import { PlayerView, toPlayerView } from '../engine/view';
import { translator } from '../i18n/strings';
import {
  PrepSelection,
  PrepTap,
  firstLayConfirmed,
  fromBotTags,
  prepTargets,
  resolveTap,
  selectionAfterBotMove,
} from './forberedelseTaps';
import { refusalText } from './forberedelseText';
import { HUMAN_ID, PrepSpec, card, humanView, label, prepState } from './forberedelseFixtures';

/**
 * Sections C and D of the S-016.2 criteria, and F-5: what two taps mean, and
 * why a tap that means nothing is refused. Every outcome is checked against
 * the engine's own list of moves.
 */

/** The prototype's sample deal, with a plats of two queens for Q-17. */
const SAMPLE: PrepSpec = {
  human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '5♥', 'Q♦ Q♣'] },
  bots: [
    { hand: 'A♥ 3♦ 5♠', platser: ['4♠', 'J♣', '8♥'] },
    { hand: '6♦ 5♦ 4♣', platser: ['9♦', 'J♠', 'A♠'] },
    { hand: '8♣ 10♦ Q♥', platser: ['K♠', '5♣', '3♥'] },
  ],
  dragstapeln: 10,
};

const view = (over: Partial<PrepSpec> = {}) => humanView(prepState({ ...SAMPLE, ...over }));

const hand = (l: string): PrepTap => ({ type: 'hand', card: card(l) });
const own = (plats: number): PrepTap => ({ type: 'own', plats });
const opp = (player: number, plats: number): PrepTap => ({ type: 'opponent', player, plats });
const takeUp = (plats: number): PrepTap => ({ type: 'take-up', plats });
const klar: PrepTap = { type: 'klar' };
const selHand = (l: string): PrepSelection => ({ zone: 'hand', card: card(l) });
const selPlats = (plats: number): PrepSelection => ({ zone: 'plats', plats });

const byt = (l: string, plats: number): FörberedelseMove => ({ type: 'byt', card: card(l), plats });
const lay = (l: string, player: number, plats: number): FörberedelseMove => ({
  type: 'lägg-på',
  card: card(l),
  player,
  plats,
});

/** A lay by the human earlier in the game, so the first-lay sheet has been answered (E-3). */
const humanLaid: Lay = { from: HUMAN_ID, to: 3, plats: 1, card: card('5♠') };

/** The human's own move, applied by the engine. The human holds the turn in every fixture here. */
function apply(state: GameState, moves: FörberedelseMove[]): GameState {
  return moves.reduce((s, m) => applyFörberedelseMove(s, s.turn, m).state, state);
}

describe('selecting (tap, then tap)', () => {
  it('selects a hand card on a tap, and lets it go on a second tap', () => {
    expect(resolveTap(view(), null, hand('7♣'))).toEqual({ type: 'select', selection: selHand('7♣') });
    expect(resolveTap(view(), selHand('7♣'), hand('7♣'))).toEqual({ type: 'select', selection: null });
  });

  it('moves the selection to another hand card', () => {
    expect(resolveTap(view(), selHand('7♣'), hand('K♥'))).toEqual({ type: 'select', selection: selHand('K♥') });
  });

  it('selects an own plats holding one card, and lets it go on a second tap', () => {
    expect(resolveTap(view(), null, own(1))).toEqual({ type: 'select', selection: selPlats(1) });
    expect(resolveTap(view(), selPlats(1), own(1))).toEqual({ type: 'select', selection: null });
  });

  it('selects an empty own plats (C-4a)', () => {
    const v = view({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } });
    expect(resolveTap(v, null, own(1))).toEqual({ type: 'select', selection: selPlats(1) });
  });
});

describe('the human\'s moves (C)', () => {
  it('C-1: a hand card, then a single-card own plats of another rank, swaps them', () => {
    expect(resolveTap(view(), selHand('K♥'), own(1))).toEqual({ type: 'moves', moves: [byt('K♥', 1)] });
  });

  it('C-2: the plats first, then the hand card, swaps them too; the same two taps swap back', () => {
    const state = prepState(SAMPLE);
    expect(resolveTap(humanView(state), selPlats(1), hand('K♥'))).toEqual({ type: 'moves', moves: [byt('K♥', 1)] });

    const swapped = apply(state, [byt('K♥', 1)]);
    const back = resolveTap(humanView(swapped), selPlats(1), hand('5♥'));
    expect(back).toEqual({ type: 'moves', moves: [byt('5♥', 1)] });
    const restored = apply(swapped, [byt('5♥', 1)]);
    expect(restored.players[0].öppnaBordskort.map(label)).toEqual(state.players[0].öppnaBordskort.map(label));
    expect(restored.players[0].hand.map(label).sort()).toEqual(state.players[0].hand.map(label).sort());
  });

  it('C-3: a hand card first on an own plats of the same rank lays it on, never swaps (design choice 5)', () => {
    expect(resolveTap(view(), selHand('7♣'), own(0))).toEqual({ type: 'moves', moves: [lay('7♣', HUMAN_ID, 0)] });
  });

  it('C-3: the plats first, then a hand card of the same rank, swaps (design choice 5)', () => {
    expect(resolveTap(view(), selPlats(0), hand('7♣'))).toEqual({ type: 'moves', moves: [byt('7♣', 0)] });
  });

  it('C-4: "Ta upp N" takes up every extra, top first, and leaves the bottom card', () => {
    const v = view({ human: { hand: '4♦ K♥', platser: ['7♠ 7♥ 7♦', '5♥', 'Q♦'] } });
    expect(resolveTap(v, null, takeUp(0))).toEqual({
      type: 'moves',
      moves: [
        { type: 'ta-upp', card: card('7♦'), plats: 0 },
        { type: 'ta-upp', card: card('7♥'), plats: 0 },
      ],
    });
  });

  it('C-4: "Ta upp" on a single card takes the last card, leaving the plats empty (Q-31)', () => {
    expect(resolveTap(view(), null, takeUp(1))).toEqual({
      type: 'moves',
      moves: [{ type: 'ta-upp', card: card('5♥'), plats: 1 }],
    });
  });

  it('C-4: taking up works whatever is selected', () => {
    expect(resolveTap(view(), selHand('7♣'), takeUp(2))).toEqual({
      type: 'moves',
      moves: [{ type: 'ta-upp', card: card('Q♣'), plats: 2 }],
    });
  });

  it('C-4a: any hand card goes on an empty own plats, hand first or plats first', () => {
    const v = view({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } });
    expect(resolveTap(v, selHand('4♦'), own(1))).toEqual({ type: 'moves', moves: [lay('4♦', HUMAN_ID, 1)] });
    expect(resolveTap(v, selPlats(1), hand('K♥'))).toEqual({ type: 'moves', moves: [lay('K♥', HUMAN_ID, 1)] });
  });

  it('C-4b: nobody can lay on an opponent\'s empty plats', () => {
    const v = view({
      bots: [{ hand: 'A♥ 3♦ 5♠', platser: ['', 'J♣', '8♥'] }, SAMPLE.bots[1], SAMPLE.bots[2]],
      lays: [humanLaid],
    });
    const outcome = resolveTap(v, selHand('4♦'), opp(1, 0));
    expect(outcome).toMatchObject({ type: 'refuse', refusal: { type: 'opponent-empty', player: 1 } });
    expect(prepTargets(v, selHand('4♦')).opponents[1][0]).toBe(false);
  });

  it('C-6: the first lay on a bot asks first (E-1)', () => {
    expect(resolveTap(view(), selHand('4♦'), opp(1, 0))).toEqual({ type: 'confirm', move: lay('4♦', 1, 0) });
  });

  it('C-6: once confirmed in this game, a lay on a bot is made at once (E-3)', () => {
    expect(resolveTap(view({ lays: [humanLaid] }), selHand('4♦'), opp(1, 0))).toEqual({
      type: 'moves',
      moves: [lay('4♦', 1, 0)],
    });
  });

  it('C-6: every rank may be laid on a bot, the 2, the 10 and the A included (Q-19)', () => {
    const v = view({
      human: { hand: '2♥ 10♣ A♦', platser: ['7♠', '5♥', 'Q♦'] },
      bots: [{ hand: 3, platser: ['2♠', '10♠', 'A♣'] }],
      lays: [{ from: HUMAN_ID, to: 1, plats: 0, card: card('2♦') }],
    });
    expect(resolveTap(v, selHand('2♥'), opp(1, 0))).toEqual({ type: 'moves', moves: [lay('2♥', 1, 0)] });
    expect(resolveTap(v, selHand('10♣'), opp(1, 1))).toEqual({ type: 'moves', moves: [lay('10♣', 1, 1)] });
    expect(resolveTap(v, selHand('A♦'), opp(1, 2))).toEqual({ type: 'moves', moves: [lay('A♦', 1, 2)] });
  });

  it('E-4: moves among the human\'s own cards never ask', () => {
    const v = view({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } });
    for (const [selection, tap] of [
      [selHand('K♥'), own(2)],
      [selHand('7♣'), own(0)],
      [selHand('4♦'), own(1)],
      [null, takeUp(0)],
    ] as [PrepSelection, PrepTap][]) {
      expect(resolveTap(v, selection, tap).type).toBe('moves');
    }
  });

  it('Klar is a move when every plats holds a card', () => {
    expect(resolveTap(view(), null, klar)).toEqual({ type: 'moves', moves: [{ type: 'klar' }] });
    expect(resolveTap(view(), selHand('7♣'), klar)).toEqual({ type: 'moves', moves: [{ type: 'klar' }] });
  });
});

describe('E-3: the first-lay sheet, once per game', () => {
  it('has not been answered before the human lays on anyone', () => {
    expect(firstLayConfirmed(view())).toBe(false);
  });

  it('is answered once the human has laid on someone, and survives a reload because it is in the record', () => {
    expect(firstLayConfirmed(view({ lays: [humanLaid] }))).toBe(true);
  });

  it('is not answered by a bot laying on the human', () => {
    expect(firstLayConfirmed(view({ lays: [{ from: 2, to: HUMAN_ID, plats: 0, card: card('7♥') }] }))).toBe(false);
  });
});

describe('refusals (D-4)', () => {
  const refused = (v: PlayerView, selection: PrepSelection, tap: PrepTap) => {
    const outcome = resolveTap(v, selection, tap);
    if (outcome.type !== 'refuse') throw new Error(`expected a refusal, got ${JSON.stringify(outcome)}`);
    return outcome;
  };

  it('a bot\'s plats of another rank (Q-8)', () => {
    expect(refused(view(), selHand('7♣'), opp(1, 1))).toEqual({
      type: 'refuse',
      refusal: { type: 'rank', card: card('7♣'), player: 1, rank: 'J' },
      shake: { zone: 'opponent', player: 1, plats: 1 },
    });
  });

  it('an own plats with several cards, a hand card of another rank selected (Q-17)', () => {
    expect(refused(view(), selHand('K♥'), own(2))).toEqual({
      type: 'refuse',
      refusal: { type: 'multi', count: 2 },
      shake: { zone: 'own', plats: 2 },
    });
  });

  it('an own plats with several cards, nothing selected (Q-17)', () => {
    expect(refused(view(), null, own(2))).toEqual({
      type: 'refuse',
      refusal: { type: 'multi-unselected', count: 2 },
      shake: { zone: 'own', plats: 2 },
    });
  });

  it('an own plats with several cards, after an own plats was selected', () => {
    expect(refused(view(), selPlats(1), own(2)).refusal).toEqual({ type: 'multi-unselected', count: 2 });
  });

  it('a bot\'s plats, nothing selected (Q-8)', () => {
    expect(refused(view(), null, opp(1, 0)).refusal).toEqual({ type: 'pick-first', player: 1 });
  });

  it('a bot\'s plats, an own plats selected (Q-17)', () => {
    expect(refused(view(), selPlats(1), opp(1, 0)).refusal).toEqual({ type: 'own-only' });
  });

  it('Klar while an own plats is empty (Q-31)', () => {
    const v = view({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } });
    expect(refused(v, null, klar)).toEqual({ type: 'refuse', refusal: { type: 'klar-blocked' }, shake: null });
  });

  it('every tap after Klar, until someone lays on the human (Q-26)', () => {
    const v = view({ klar: [true, false, false, false] });
    for (const [selection, tap] of [
      [null, hand('7♣')],
      [null, own(1)],
      [selHand('4♦'), opp(1, 0)],
      [null, takeUp(2)],
      [null, klar],
    ] as [PrepSelection, PrepTap][]) {
      expect(refused(v, selection, tap).refusal).toEqual({ type: 'is-klar' });
    }
  });

  it('every tap once the round is over', () => {
    const v = view({ phase: 'play' });
    expect(refused(v, null, hand('7♣')).refusal).toEqual({ type: 'over' });
    expect(refused(v, null, klar).refusal).toEqual({ type: 'over' });
  });

  it('a lay on others once the round\'s cap on lays is reached', () => {
    const lays: Lay[] = Array.from({ length: LAYS_PER_PLAYER * 4 }, (_, i) => ({
      from: 2 + (i % 2),
      to: 3 - (i % 2),
      plats: 0,
      card: card('4♥'),
    }));
    expect(refused(view({ lays: [...lays, humanLaid] }), selHand('4♦'), opp(1, 0)).refusal).toEqual({
      type: 'cap-reached',
    });
  });
});

describe('the techlead guarantee: no lay leaves fewer hand cards than empty platser', () => {
  const short = (hand: string, platser: [string, string, string], dragstapeln: number) =>
    view({
      human: { hand, platser },
      bots: [{ hand: 3, platser: ['7♦', 'J♣', '8♥'] }],
      dragstapeln,
      lays: [humanLaid],
    });

  it('refuses a lay on an own plats, with the hand after the lay, the empty platser and dragstapeln', () => {
    const v = short('7♣', ['7♠', '', 'Q♦'], 0);
    expect(resolveTap(v, selHand('7♣'), own(0))).toEqual({
      type: 'refuse',
      refusal: { type: 'too-few-left', handAfter: 0, empty: 1, dragstapelnCount: 0 },
      shake: { zone: 'own', plats: 0 },
    });
  });

  it('refuses a lay on a bot the same way', () => {
    const v = short('7♣', ['7♠', '', 'Q♦'], 0);
    expect(resolveTap(v, selHand('7♣'), opp(1, 0))).toMatchObject({
      type: 'refuse',
      refusal: { type: 'too-few-left', handAfter: 0, empty: 1, dragstapelnCount: 0 },
    });
  });

  it('counts the draw: with two empty platser, one card left and an empty dragstapeln it is refused', () => {
    const v = short('7♣ 4♦', ['7♠', '', ''], 0);
    expect(resolveTap(v, selHand('7♣'), own(0))).toMatchObject({
      refusal: { type: 'too-few-left', handAfter: 1, empty: 2, dragstapelnCount: 0 },
    });
  });

  it('allows it when dragstapeln makes up the difference', () => {
    const v = short('7♣ 4♦', ['7♠', '', ''], 1);
    expect(resolveTap(v, selHand('7♣'), own(0))).toEqual({ type: 'moves', moves: [lay('7♣', HUMAN_ID, 0)] });
  });

  it('never refuses a card on an empty plats, nor a swap', () => {
    const v = short('7♣', ['7♠', '', 'Q♦'], 0);
    expect(resolveTap(v, selHand('7♣'), own(1)).type).toBe('moves');
    expect(resolveTap(v, selHand('7♣'), own(2)).type).toBe('moves');
  });

  it('frames none of the refused targets (D-1)', () => {
    const v = short('7♣', ['7♠', '', 'Q♦'], 0);
    const targets = prepTargets(v, selHand('7♣'));
    expect(targets.own).toEqual([null, 'here', 'swap']);
    expect(targets.opponents[1]).toEqual([false, false, false]);
  });
});

describe('targets (D-1, D-2)', () => {
  it('D-1: frames where the selected hand card may go, with the chip for own platser', () => {
    const targets = prepTargets(view(), selHand('7♣'));
    expect(targets.own).toEqual(['lay', 'swap', null]);
    expect(targets.hand).toBe(false);
  });

  it('D-1: frames bots\' platser of the same rank, and only those', () => {
    const targets = prepTargets(view(), selHand('4♦'));
    expect(targets.opponents).toEqual({
      1: [true, false, false],
      2: [false, false, false],
      3: [false, false, false],
    });
  });

  it('D-1: an empty own plats takes any card ("Lägg här")', () => {
    const v = view({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } });
    expect(prepTargets(v, selHand('K♥')).own).toEqual(['swap', 'here', 'swap']);
  });

  it('D-2: with an own plats selected, every hand card is a target and no plats is', () => {
    const targets = prepTargets(view(), selPlats(1));
    expect(targets.hand).toBe(true);
    expect(targets.own).toEqual([null, null, null]);
    expect(Object.values(targets.opponents).flat().some(Boolean)).toBe(false);
  });

  it('frames nothing with nothing selected, or after Klar', () => {
    const none = prepTargets(view(), null);
    expect(none.own).toEqual([null, null, null]);
    expect(none.hand).toBe(false);
    const afterKlar = prepTargets(view({ klar: [true, false, false, false] }), selHand('7♣'));
    expect(afterKlar.own).toEqual([null, null, null]);
    expect(Object.values(afterKlar.opponents).flat().some(Boolean)).toBe(false);
  });
});

describe('F-5: a bot\'s move under the human\'s selection', () => {
  it('keeps a selected hand card selected; a bot never changes the human\'s hand', () => {
    expect(selectionAfterBotMove(selHand('7♣'), view())).toEqual({ selection: selHand('7♣'), lost: false });
  });

  it('lets go of an own plats selected for a swap once a bot has laid on it, and says so', () => {
    const v = view({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠ 7♥', '5♥', 'Q♦'] } });
    expect(selectionAfterBotMove(selPlats(0), v)).toEqual({ selection: null, lost: true });
  });

  it('keeps an own plats selected that still holds one card, or none', () => {
    expect(selectionAfterBotMove(selPlats(1), view())).toEqual({ selection: selPlats(1), lost: false });
    const v = view({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠', '', 'Q♦'] } });
    expect(selectionAfterBotMove(selPlats(1), v)).toEqual({ selection: selPlats(1), lost: false });
  });
});

describe('F-6: the "Från Bot N" tag', () => {
  const laidOnYou: Lay = { from: 2, to: HUMAN_ID, plats: 0, card: card('7♥') };

  it('marks the plats where a bot\'s card lies now', () => {
    const v = view({ human: { hand: '4♦ K♥ 7♣', platser: ['7♠ 7♥', '5♥', 'Q♦'] }, lays: [laidOnYou] });
    expect(fromBotTags(v)).toEqual([2, null, null]);
  });

  it('goes once the human has taken that card up or swapped it away', () => {
    const v = view({ human: { hand: '4♦ K♥ 7♥', platser: ['7♠', '5♥', 'Q♦'] }, lays: [laidOnYou] });
    expect(fromBotTags(v)).toEqual([null, null, null]);
  });

  it('is never put on a bot\'s plats by the human\'s own lays', () => {
    expect(fromBotTags(view({ lays: [humanLaid] }))).toEqual([null, null, null]);
  });
});

describe('every tap, on many tables, against the engine (F-5)', () => {
  /** Tables reached by random moves of the human from real deals. */
  function tables(): GameState[] {
    const found: GameState[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const rng = seededRng(seed);
      let state = createGame({ playerNames: ['Du', 'Bot 1', 'Bot 2', 'Bot 3'], seed, förberedelserundan: true });
      found.push(state);
      for (let step = 0; step < 12; step++) {
        const moves = förberedelseMoves(state, HUMAN_ID).filter((m) => m.type !== 'klar');
        if (moves.length === 0) break;
        state = applyFörberedelseMove(state, state.turn, moves[Math.floor(rng() * moves.length)]).state;
        found.push(state);
      }
    }
    return found;
  }

  const sv = { t: translator('sv'), language: 'sv' as const };
  const en = { t: translator('en'), language: 'en' as const };
  const key = (m: FörberedelseMove) => JSON.stringify(m);

  it('turns every tap into a legal move, a selection, the sheet, or a refusal with a reason in both languages', () => {
    for (const state of tables()) {
      const v = toPlayerView(state, HUMAN_ID);
      const legal = new Set(förberedelseMoves(state, HUMAN_ID).map(key));
      const reached = new Set<string>();

      const selections: PrepSelection[] = [
        null,
        ...v.hand.map((c) => ({ zone: 'hand' as const, card: c })),
        ...v.platser.map((_, plats) => ({ zone: 'plats' as const, plats })),
      ];
      const taps: PrepTap[] = [
        ...v.hand.map((c) => ({ type: 'hand' as const, card: c })),
        ...v.platser.map((_, plats) => ({ type: 'own' as const, plats })),
        ...v.opponents.flatMap((o) => o.platser.map((_, plats) => ({ type: 'opponent' as const, player: o.id, plats }))),
        ...v.platser.flatMap((p, plats) => (p.öppna.length > 0 ? [{ type: 'take-up' as const, plats }] : [])),
        { type: 'klar' as const },
      ];

      for (const selection of selections) {
        for (const tap of taps) {
          const where = `${JSON.stringify(selection)} then ${JSON.stringify(tap)}`;
          const outcome = resolveTap(v, selection, tap);
          switch (outcome.type) {
            case 'moves': {
              expect(legal.has(key(outcome.moves[0])), where).toBe(true);
              reached.add(key(outcome.moves[0]));
              expect(() => apply(state, outcome.moves), where).not.toThrow();
              break;
            }
            case 'confirm':
              expect(legal.has(key(outcome.move)), where).toBe(true);
              reached.add(key(outcome.move));
              break;
            case 'refuse':
              for (const text of [sv, en]) {
                const reason = refusalText(outcome.refusal, v, text);
                expect(reason.length, where).toBeGreaterThan(0);
                expect(reason, where).not.toMatch(/[{}]/);
              }
              break;
            case 'select': {
              const s = outcome.selection;
              if (s?.zone === 'hand') expect(v.hand.map(cardId), where).toContain(cardId(s.card));
              if (s?.zone === 'plats') expect(v.platser[s.plats].öppna.length, where).toBeLessThanOrEqual(1);
              break;
            }
          }
        }
      }

      // Every move the engine allows can be made with two taps, or one.
      for (const move of legal) expect(reached, `unreachable: ${move}`).toContain(move);
    }
  }, 30_000);

  it('frames exactly the platser where a tap would make a move or ask (D-1)', () => {
    for (const state of tables()) {
      const v = toPlayerView(state, HUMAN_ID);
      for (const c of v.hand) {
        const selection: PrepSelection = { zone: 'hand', card: c };
        const targets = prepTargets(v, selection);
        v.platser.forEach((_, plats) => {
          const outcome = resolveTap(v, selection, own(plats));
          expect(targets.own[plats] !== null, `${label(c)} on own ${plats}`).toBe(outcome.type === 'moves');
        });
        for (const o of v.opponents) {
          o.platser.forEach((_, plats) => {
            const outcome = resolveTap(v, selection, opp(o.id, plats));
            expect(targets.opponents[o.id][plats], `${label(c)} on ${o.name} ${plats}`).toBe(
              outcome.type === 'moves' || outcome.type === 'confirm',
            );
          });
        }
      }
    }
  });
});
