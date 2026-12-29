/**
 * Förberedelserundan: the round before play, where players arrange their
 * platser and may lay hand cards on each other's (S-016, Q-15 to Q-29).
 *
 * Its moves are their own vocabulary, apart from the moves of play, so that
 * neither phase can accept the other's moves by mistake. Every player acts at
 * the same time (Q-30): anyone who is not Klar may act, any number of times,
 * and press Klar. There is no turn order; `state.turn` is neither read nor
 * changed until the round ends. A lay on a player who is Klar lifts their Klar
 * (Q-26). The round ends on whichever Klar makes everyone Klar; hands are then
 * refilled (Q-28) and the player with the lowest hand starts play.
 */
import { Card, cardId } from './cards';
import {
  GameState,
  HAND_SIZE,
  Player,
  PlayerId,
  platserOf,
  playerById,
  setÖppnaFromPlatser,
  startingPlayer,
} from './state';

export type FörberedelseMove =
  /** Swap a hand card with the single card on one of your own platser. */
  | { type: 'byt'; card: Card; plats: number }
  /**
   * Lay a hand card on a plats of the same rank, your own or an opponent's.
   * Either way you then draw up to 3 in hand, never beyond (Q-20, Q-29). Only
   * a lay on an opponent is recorded in `lays` and counts towards the cap.
   */
  | { type: 'lägg-på'; card: Card; player: PlayerId; plats: number }
  /** Take one extra card up from one of your own platser into your hand. */
  | { type: 'ta-upp'; card: Card; plats: number }
  | { type: 'klar' };

export type FörberedelseEvent =
  | { type: 'bytte'; player: PlayerId; plats: number; gave: Card; took: Card }
  /** `to` equals `player` for a lay on your own plats. `drew` is a count: the drawn cards are secret. */
  | { type: 'lade-på'; player: PlayerId; to: PlayerId; plats: number; card: Card; drew: number }
  | { type: 'tog-upp'; player: PlayerId; plats: number; card: Card }
  /** `forced` when the engine pressed Klar for a bot that reached BOT_ACTIONS_PER_TURN. */
  | { type: 'sa-klar'; player: PlayerId; forced: boolean }
  | { type: 'klar-hävt'; player: PlayerId; by: PlayerId }
  /** Q-28: a hand below 3 refilled from dragstapeln as the round ends. `drew` is a count. */
  | { type: 'fyllde-på'; player: PlayerId; drew: number }
  | { type: 'förberedelserundan-slut'; starter: PlayerId };

export type FörberedelseResult = {
  state: GameState;
  events: FörberedelseEvent[];
};

/**
 * Lays on opponents allowed in one förberedelserundan, per player at the
 * table. After `LAYS_PER_PLAYER × players` lays, laying on others is no longer
 * a legal move; own-card moves and Klar still are.
 */
export const LAYS_PER_PLAYER = 4;

/**
 * Actions a bot may make between its Klars in förberedelserundan, counted per
 * bot. The engine presses Klar for a bot on its last allowed action, so a
 * faulty bot cannot hold up the round. The human has no limit (Q-15).
 */
export const BOT_ACTIONS_PER_TURN = 20;

export function layCap(state: GameState): number {
  return LAYS_PER_PLAYER * state.players.length;
}

/**
 * The moves a player may make, from what they can see: their own hand, every
 * plats at the table, how many lays on others are left, and how many cards
 * dragstapeln holds. Shared by the state and the PlayerView, so both offer
 * exactly the same moves.
 *
 * Q-31: a plats may be emptied, its last card taken up, and an empty plats of
 * your own takes any hand card. Klar is not allowed while a plats of yours is
 * empty. An engine guarantee keeps that always reachable: a lay onto a plats
 * that is not empty is refused if, after the draw, it would leave the player
 * with fewer hand cards than empty platser.
 */
export function movesFrom(
  me: PlayerId,
  hand: Card[],
  platser: { id: PlayerId; öppna: Card[][] }[],
  laysLeft: number,
  dragstapelnCount: number,
): FörberedelseMove[] {
  const moves: FörberedelseMove[] = [];
  const own = platser.find((p) => p.id === me)?.öppna ?? [];
  const empty = own.filter((cards) => cards.length === 0).length;

  // The hand after laying one card on a plats that is not empty, and drawing up to 3.
  const left = hand.length - 1;
  const canLayAway = left + Math.min(Math.max(0, HAND_SIZE - left), dragstapelnCount) >= empty;

  own.forEach((cards, plats) => {
    if (cards.length !== 1) return;
    for (const card of hand) moves.push({ type: 'byt', card, plats });
  });

  own.forEach((cards, plats) => {
    for (const card of hand) {
      if (cards.length === 0 || (canLayAway && card.rank === cards[0].rank)) {
        moves.push({ type: 'lägg-på', card, player: me, plats });
      }
    }
  });

  own.forEach((cards, plats) => {
    // Only the card on top, the last one too (Q-31).
    if (cards.length > 0) moves.push({ type: 'ta-upp', card: cards[cards.length - 1], plats });
  });

  if (laysLeft > 0 && canLayAway) {
    for (const other of platser) {
      if (other.id === me) continue;
      other.öppna.forEach((cards, plats) => {
        for (const card of hand) {
          if (cards.length > 0 && card.rank === cards[0].rank) {
            moves.push({ type: 'lägg-på', card, player: other.id, plats });
          }
        }
      });
    }
  }

  if (empty === 0) moves.push({ type: 'klar' });
  return moves;
}

function inRound(state: GameState): boolean {
  return state.phase === 'förberedelserundan' && state.förberedelse !== null;
}

function laysLeft(state: GameState): number {
  return Math.max(0, layCap(state) - (state.förberedelse?.lays.length ?? 0));
}

/**
 * Every förberedelserundan move the player could make now, whoever else is
 * acting (Q-30). Empty outside the round, and for a player who is Klar.
 */
export function förberedelseMoves(state: GameState, id: PlayerId): FörberedelseMove[] {
  if (!inRound(state)) return [];
  const me = playerById(state, id);
  if (state.förberedelse!.klar[me.id]) return [];
  const platser = state.players.map((p) => ({ id: p.id, öppna: platserOf(p).map((plats) => plats.öppna) }));
  return movesFrom(me.id, me.hand, platser, laysLeft(state), state.dragstapeln.length);
}

const sameCard = (a: Card, b: Card) => a.rank === b.rank && a.suit === b.suit;

function sameMove(a: FörberedelseMove, b: FörberedelseMove): boolean {
  switch (a.type) {
    case 'klar':
      return b.type === 'klar';
    case 'byt':
    case 'ta-upp':
      return b.type === a.type && sameCard(a.card, b.card) && a.plats === b.plats;
    case 'lägg-på':
      return b.type === 'lägg-på' && sameCard(a.card, b.card) && a.player === b.player && a.plats === b.plats;
  }
}

function clone(state: GameState): GameState {
  const f = state.förberedelse!;
  return {
    ...state,
    förberedelse: {
      klar: [...f.klar],
      actionsSinceKlar: [...f.actionsSinceKlar],
      lays: [...f.lays],
      takenUp: [...f.takenUp],
    },
    players: state.players.map((p) => ({
      ...p,
      hand: [...p.hand],
      öppnaBordskort: [...p.öppnaBordskort],
      platsOfÖppna: [...p.platsOfÖppna],
      doldaBordskort: [...p.doldaBordskort],
      platsOfDolda: [...p.platsOfDolda],
    })),
    högen: [...state.högen],
    dragstapeln: [...state.dragstapeln],
    removed: [...state.removed],
    seddaKort: [...state.seddaKort],
    finishOrder: [...state.finishOrder],
  };
}

const öppnaOf = (player: Player): Card[][] => platserOf(player).map((p) => p.öppna);

function removeFromHand(player: Player, card: Card): number {
  const index = player.hand.findIndex((c) => sameCard(c, card));
  if (index < 0) throw new Error(`${cardId(card)} is not in the hand`);
  return index;
}

/** Draw from the end of dragstapeln until the hand holds 3, never beyond. Returns the count. */
function drawUpTo3(state: GameState, player: Player): number {
  let drew = 0;
  while (player.hand.length < HAND_SIZE && state.dragstapeln.length > 0) {
    player.hand.push(state.dragstapeln.pop()!);
    drew++;
  }
  return drew;
}

/**
 * Apply `actor`'s move, whoever else is acting (Q-30). Throws on an illegal
 * move, including any move by a player who is Klar or does not exist.
 */
export function applyFörberedelseMove(state: GameState, actor: PlayerId, move: FörberedelseMove): FörberedelseResult {
  if (!inRound(state)) throw new Error('Not in förberedelserundan');
  if (!förberedelseMoves(state, actor).some((m) => sameMove(m, move))) {
    throw new Error(`Illegal move in förberedelserundan by ${actor}: ${JSON.stringify(move)}`);
  }

  const next = clone(state);
  const round = next.förberedelse!;
  const player = playerById(next, actor);
  const events: FörberedelseEvent[] = [];

  switch (move.type) {
    case 'klar':
      sayKlar(next, player, false, events);
      return { state: next, events };

    case 'byt': {
      const index = removeFromHand(player, move.card);
      const öppna = öppnaOf(player);
      const took = öppna[move.plats][0];
      player.hand[index] = took;
      öppna[move.plats] = [move.card];
      setÖppnaFromPlatser(player, öppna);
      next.seddaKort.push(took);
      round.takenUp.push({ player: player.id, plats: move.plats, card: took });
      events.push({ type: 'bytte', player: player.id, plats: move.plats, gave: move.card, took });
      break;
    }

    case 'ta-upp': {
      const öppna = öppnaOf(player);
      const card = öppna[move.plats].pop()!;
      setÖppnaFromPlatser(player, öppna);
      player.hand.push(card);
      next.seddaKort.push(card);
      round.takenUp.push({ player: player.id, plats: move.plats, card });
      events.push({ type: 'tog-upp', player: player.id, plats: move.plats, card });
      break;
    }

    case 'lägg-på': {
      player.hand.splice(removeFromHand(player, move.card), 1);
      const target = playerById(next, move.player);
      const öppna = öppnaOf(target);
      öppna[move.plats].push(move.card);
      setÖppnaFromPlatser(target, öppna);

      // Only a lay on others is recorded and counts towards the cap.
      if (target.id !== player.id) {
        round.lays.push({ from: player.id, to: target.id, plats: move.plats, card: move.card });
      }
      // Q-20, and Q-29 for your own plats: draw up to 3 in hand, never beyond.
      const drew = drawUpTo3(next, player);
      events.push({ type: 'lade-på', player: player.id, to: target.id, plats: move.plats, card: move.card, drew });
      if (target.id !== player.id) {
        if (round.klar[target.id]) {
          // Q-26: a lay lifts the Klar of the player laid on.
          round.klar[target.id] = false;
          round.actionsSinceKlar[target.id] = 0;
          events.push({ type: 'klar-hävt', player: target.id, by: player.id });
        }
      }
      break;
    }
  }

  round.actionsSinceKlar[player.id]++;
  if (player.isBot && round.actionsSinceKlar[player.id] >= BOT_ACTIONS_PER_TURN) {
    fillEmptyPlatser(next, player, events);
    sayKlar(next, player, true, events);
  }

  return { state: next, events };
}

/**
 * Before the engine presses Klar for a bot (Q-31): put the first hand card on
 * each empty plats, lowest plats first, as a lay on its own plats that draws
 * up to 3 (Q-29). The hand always suffices: a player never holds fewer hand
 * cards than they have empty platser.
 */
function fillEmptyPlatser(state: GameState, player: Player, events: FörberedelseEvent[]): void {
  for (let plats = 0; plats < öppnaOf(player).length; plats++) {
    const öppna = öppnaOf(player);
    if (öppna[plats].length > 0) continue;
    const card = player.hand.shift();
    if (!card) throw new Error('No hand card to fill an empty plats with');
    öppna[plats].push(card);
    setÖppnaFromPlatser(player, öppna);
    const drew = drawUpTo3(state, player);
    events.push({ type: 'lade-på', player: player.id, to: player.id, plats, card, drew });
  }
}

/** Klar: mark the player and start their count again; end the round if everyone is Klar. No turn passes (Q-30). */
function sayKlar(state: GameState, player: Player, forced: boolean, events: FörberedelseEvent[]): void {
  const round = state.förberedelse!;
  round.klar[player.id] = true;
  round.actionsSinceKlar[player.id] = 0;
  events.push({ type: 'sa-klar', player: player.id, forced });

  if (!round.klar.every((k) => k)) return;

  // Everyone is Klar: refill short hands in seat order (Q-28), then the
  // lowest hand card starts play (Q-21).
  for (const p of state.players) {
    const drew = drawUpTo3(state, p);
    if (drew > 0) events.push({ type: 'fyllde-på', player: p.id, drew });
  }
  state.phase = 'play';
  state.turn = startingPlayer(state.players);
  state.hasChansatThisTurn = false;
  events.push({ type: 'förberedelserundan-slut', starter: state.turn });
}
