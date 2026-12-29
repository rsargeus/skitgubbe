/**
 * Tables written by hand for the förberedelserundan UI tests (S-016.6).
 * Test support only: nothing in the app imports it.
 *
 * Cards are written as on screen, "K♥" or "10♣". A plats is a string of its
 * öppna bordskort, bottom first ("7♠ 7♥"), or '' for an empty plats. Every
 * player gets one dolt bordskort under each plats. Hands, dolda bordskort
 * and dragstapeln not given are filled with cards nobody else holds.
 */
import { Card, Rank, Suit, cardId, createDeck } from '../engine/cards';
import { Lay, Phase, Player, TakenUp, GameState } from '../engine/state';
import { PlayerView, toPlayerView } from '../engine/view';

const SYMBOL: Record<string, Suit> = { '♠': 'spades', '♥': 'hearts', '♣': 'clubs', '♦': 'diamonds' };
const LETTER: Record<Suit, string> = { spades: '♠', hearts: '♥', clubs: '♣', diamonds: '♦' };

export function card(label: string): Card {
  const suit = SYMBOL[label.slice(-1)];
  if (!suit) throw new Error(`Not a card: ${label}`);
  return { rank: label.slice(0, -1) as Rank, suit };
}

export function cards(labels: string): Card[] {
  return labels.trim() === '' ? [] : labels.trim().split(/\s+/).map(card);
}

export function label(c: Card): string {
  return `${c.rank}${LETTER[c.suit]}`;
}

export const HUMAN_ID = 0;

export type SeatSpec = {
  /** Hand cards; a number gives that many filler cards. Default: 3 filler cards. */
  hand?: string | number;
  /** Exactly three platser. */
  platser: [string, string, string];
};

export type PrepSpec = {
  human: SeatSpec;
  bots: SeatSpec[];
  /** Cards, top of dragstapeln last; or a count of filler cards. Default 10. */
  dragstapeln?: string | number;
  klar?: boolean[];
  lays?: Lay[];
  takenUp?: TakenUp[];
  phase?: Phase;
  turn?: number;
};

export function prepState(spec: PrepSpec): GameState {
  const seats = [spec.human, ...spec.bots];
  const used = new Set<string>();
  const take = (list: Card[]) => {
    for (const c of list) {
      const id = cardId(c);
      if (used.has(id)) throw new Error(`Card used twice in a fixture: ${label(c)}`);
      used.add(id);
    }
    return list;
  };

  const written = seats.map((seat) => ({
    hand: typeof seat.hand === 'string' ? take(cards(seat.hand)) : null,
    platser: seat.platser.map((p) => take(cards(p))),
  }));
  const writtenDeck = typeof spec.dragstapeln === 'string' ? take(cards(spec.dragstapeln)) : null;

  const spare = createDeck().filter((c) => !used.has(cardId(c)));
  const filler = (n: number) => {
    if (spare.length < n) throw new Error('Fixture needs more cards than the deck has');
    return take(spare.splice(0, n));
  };

  const players: Player[] = seats.map((seat, id) => {
    const w = written[id];
    const hand = w.hand ?? filler(typeof seat.hand === 'number' ? seat.hand : 3);
    return {
      id,
      name: id === HUMAN_ID ? 'Du' : `Bot ${id}`,
      isBot: id !== HUMAN_ID,
      hand,
      öppnaBordskort: w.platser.flat(),
      platsOfÖppna: w.platser.flatMap((p, plats) => p.map(() => plats)),
      doldaBordskort: filler(3),
      platsOfDolda: [0, 1, 2],
      finishedAt: null,
    };
  });

  const dragstapeln = writtenDeck ?? filler(typeof spec.dragstapeln === 'number' ? spec.dragstapeln : 10);

  return {
    phase: spec.phase ?? 'förberedelserundan',
    förberedelse: {
      klar: spec.klar ?? players.map(() => false),
      actionsSinceKlar: players.map(() => 0),
      lays: spec.lays ?? [],
      takenUp: spec.takenUp ?? [],
    },
    players,
    högen: [],
    dragstapeln,
    removed: [],
    seddaKort: [],
    turn: spec.turn ?? HUMAN_ID,
    hasChansatThisTurn: false,
    finishOrder: [],
    seed: 1,
  };
}

/** The human's view of a fixture. */
export function humanView(state: GameState): PlayerView {
  return toPlayerView(state, HUMAN_ID);
}
