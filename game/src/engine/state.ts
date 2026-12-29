import { Card, createDeck, value } from './cards';
import { Rng, seededRng, shuffle } from './random';

export type PlayerId = number;

export type Player = {
  id: PlayerId;
  name: string;
  isBot: boolean;
  hand: Card[];
  /**
   * Every öppet bordskort the player has, ordered by plats: all of plats 0's
   * cards first, then plats 1's, then plats 2's. Play reads this flat list.
   */
  öppnaBordskort: Card[];
  /** The plats (0 to 2) each card in öppnaBordskort lies on. Same length, same order. */
  platsOfÖppna: number[];
  doldaBordskort: Card[];
  /** The plats (0 to 2) each card in doldaBordskort lies under. Same length, same order. */
  platsOfDolda: number[];
  /** Set when the player has played every card in all three zones. */
  finishedAt: number | null;
};

/** Before play: förberedelserundan. Then play, until a skitgubbe is crowned. */
export type Phase = 'förberedelserundan' | 'play';

/** A hand card laid on an opponent's plats during förberedelserundan. Public. */
export type Lay = { from: PlayerId; to: PlayerId; plats: number; card: Card };

/** A card that left a plats for its owner's hand during förberedelserundan. Public (F-8). */
export type TakenUp = { player: PlayerId; plats: number; card: Card };

/**
 * The bookkeeping of förberedelserundan. Kept after the round ends, so the
 * record of who took which card up stays available during play.
 */
export type Förberedelse = {
  /** Indexed by PlayerId: pressed Klar, and nobody has laid a card on them since. */
  klar: boolean[];
  /**
   * Indexed by PlayerId: actions (not counting Klar) each player has made
   * since their last Klar. Reset at that player's Klar and when their Klar is
   * lifted. Bounds a bot's actions (BOT_ACTIONS_PER_TURN), one bot at a time.
   */
  actionsSinceKlar: number[];
  /** Every lay on an opponent this round, in order. Never the card drawn after it. */
  lays: Lay[];
  /** Every card taken from a plats into a hand, by take-up or by swap, in order. */
  takenUp: TakenUp[];
};

export type GameState = {
  phase: Phase;
  /** Null when the game was created without förberedelserundan. */
  förberedelse: Förberedelse | null;
  players: Player[];
  högen: Card[];
  dragstapeln: Card[];
  /** Cards removed from play for good: burned by a 10 or by fyra lika. */
  removed: Card[];
  /** Every card that has been face up in front of everyone. */
  seddaKort: Card[];
  turn: PlayerId;
  /** Whether the current player has already chansat this turn. */
  hasChansatThisTurn: boolean;
  /** Finishing order, filled as players run out. The last one left is the skitgubbe. */
  finishOrder: PlayerId[];
  seed: number;
};

export const HAND_SIZE = 3;
export const TABLE_SIZE = 3;

export type DealOptions = {
  playerNames: string[];
  /** Index into playerNames of the one human. Everyone else is a bot. */
  humanIndex?: number;
  seed?: number;
  /**
   * Start in förberedelserundan. Off by default until the UI supports it
   * (S-016.6); off, the game starts in play exactly as before.
   */
  förberedelserundan?: boolean;
};

export function createGame({
  playerNames,
  humanIndex = 0,
  seed = Date.now(),
  förberedelserundan = false,
}: DealOptions): GameState {
  if (playerNames.length < 2 || playerNames.length > 6) {
    throw new Error(`Skitgubbe is for 2 to 6 players, got ${playerNames.length}`);
  }

  const rng: Rng = seededRng(seed);
  const deck = shuffle(createDeck(), rng);

  const players: Player[] = playerNames.map((name, id) => ({
    id,
    name,
    isBot: id !== humanIndex,
    hand: [],
    öppnaBordskort: [],
    platsOfÖppna: [0, 1, 2],
    doldaBordskort: [],
    platsOfDolda: [0, 1, 2],
    finishedAt: null,
  }));

  // Deal the way it is dealt at a table: hidden first, then face up, then hands.
  for (let i = 0; i < TABLE_SIZE; i++) {
    for (const player of players) player.doldaBordskort.push(deck.pop()!);
  }
  for (let i = 0; i < TABLE_SIZE; i++) {
    for (const player of players) player.öppnaBordskort.push(deck.pop()!);
  }
  for (let i = 0; i < HAND_SIZE; i++) {
    for (const player of players) player.hand.push(deck.pop()!);
  }

  const hasHuman = humanIndex >= 0 && humanIndex < players.length;

  return {
    phase: förberedelserundan ? 'förberedelserundan' : 'play',
    förberedelse: förberedelserundan
      ? { klar: players.map(() => false), actionsSinceKlar: players.map(() => 0), lays: [], takenUp: [] }
      : null,
    players,
    högen: [],
    dragstapeln: deck,
    removed: [],
    seddaKort: [],
    // Förberedelserundan has no turn order (Q-30); turn is set to the starter
    // when it ends. Play without it starts with the lowest hand.
    turn: förberedelserundan ? (hasHuman ? humanIndex : 0) : startingPlayer(players),
    hasChansatThisTurn: false,
    finishOrder: [],
    seed,
  };
}

/**
 * The player holding the lowest hand card starts. Ties are broken on the next
 * lowest card, and so on; a dead tie falls back to the lowest seat number.
 */
export function startingPlayer(players: Player[]): PlayerId {
  const ranked = players.map((player) => ({
    id: player.id,
    sorted: player.hand.map((c) => value(c.rank)).sort((a, b) => a - b),
  }));

  ranked.sort((a, b) => {
    for (let i = 0; i < Math.max(a.sorted.length, b.sorted.length); i++) {
      const av = a.sorted[i] ?? Infinity;
      const bv = b.sorted[i] ?? Infinity;
      if (av !== bv) return av - bv;
    }
    return a.id - b.id;
  });

  return ranked[0].id;
}

/** One plats as the engine sees it, the dolt bordskort included. Never give this to a bot. */
export type Plats = { öppna: Card[]; dolt: Card | null };

/** A player's three platser, built from the flat lists. */
export function platserOf(player: Player): Plats[] {
  const platser: Plats[] = Array.from({ length: TABLE_SIZE }, () => ({ öppna: [], dolt: null }));
  player.öppnaBordskort.forEach((card, i) => platser[player.platsOfÖppna[i]].öppna.push(card));
  player.doldaBordskort.forEach((card, i) => {
    platser[player.platsOfDolda[i]].dolt = card;
  });
  return platser;
}

/** Write a player's öppna bordskort back from their platser, keeping the flat list in plats order. */
export function setÖppnaFromPlatser(player: Player, öppna: Card[][]): void {
  player.öppnaBordskort = öppna.flat();
  player.platsOfÖppna = öppna.flatMap((cards, plats) => cards.map(() => plats));
}

export function playerById(state: GameState, id: PlayerId): Player {
  const player = state.players.find((p) => p.id === id);
  if (!player) throw new Error(`No player ${id}`);
  return player;
}

export function isFinished(player: Player): boolean {
  return player.hand.length === 0 && player.öppnaBordskort.length === 0 && player.doldaBordskort.length === 0;
}

/** The zone the player must play from right now. */
export function activeZone(player: Player): 'hand' | 'öppna' | 'dolda' | 'done' {
  if (player.hand.length > 0) return 'hand';
  if (player.öppnaBordskort.length > 0) return 'öppna';
  if (player.doldaBordskort.length > 0) return 'dolda';
  return 'done';
}

/** Seat order, skipping players who are already out. */
export function nextPlayer(state: GameState, from: PlayerId): PlayerId {
  const count = state.players.length;
  for (let step = 1; step <= count; step++) {
    const candidate = (from + step) % count;
    if (state.players[candidate].finishedAt === null) return candidate;
  }
  return from;
}

export function activePlayers(state: GameState): Player[] {
  return state.players.filter((p) => p.finishedAt === null);
}

export function gameIsOver(state: GameState): boolean {
  return activePlayers(state).length <= 1;
}

/** The loser: the one player still holding cards when everyone else is out. */
export function skitgubbe(state: GameState): PlayerId | null {
  if (!gameIsOver(state)) return null;
  const remaining = activePlayers(state);
  return remaining.length === 1 ? remaining[0].id : null;
}
