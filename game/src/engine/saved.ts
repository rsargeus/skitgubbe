/**
 * Restoring a saved game.
 *
 * Games saved before förberedelserundan existed (storage key
 * `skitgubbe:game:v1`) have no phase and no platser. They are always in play,
 * so they are migrated: each remaining öppet bordskort gets its own plats, in
 * order, and each remaining dolt bordskort likewise.
 *
 * Games saved by the turn-based förberedelserundan, before Q-30, count actions
 * in one `actionsThisTurn` for the player whose turn it was. That count moves
 * to that player in the per-player `actionsSinceKlar`, if they are not Klar.
 *
 * Anything that is not recognisably a game is discarded (null), never allowed
 * to crash the app.
 */
import { Card, RANK_ORDER, SUITS } from './cards';
import { GameState, TABLE_SIZE } from './state';

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCard = (value: unknown): value is Card =>
  isObject(value) &&
  (RANK_ORDER as readonly unknown[]).includes(value.rank) &&
  (SUITS as readonly unknown[]).includes(value.suit);

const isCards = (value: unknown): value is Card[] => Array.isArray(value) && value.every(isCard);

const isPlatser = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) &&
  value.length === length &&
  value.every((p) => Number.isInteger(p) && p >= 0 && p < TABLE_SIZE);

function isFörberedelse(value: unknown, players: number): boolean {
  if (!isObject(value)) return false;
  return (
    Array.isArray(value.klar) &&
    value.klar.length === players &&
    value.klar.every((k) => typeof k === 'boolean') &&
    Array.isArray(value.actionsSinceKlar) &&
    value.actionsSinceKlar.length === players &&
    value.actionsSinceKlar.every((n) => Number.isInteger(n) && n >= 0) &&
    Array.isArray(value.lays) &&
    value.lays.every((l) => isObject(l) && isCard(l.card)) &&
    Array.isArray(value.takenUp) &&
    value.takenUp.every((t) => isObject(t) && isCard(t.card))
  );
}

/** Before Q-30: one count for the player whose turn it was. Leaves anything malformed for the check after. */
function migrateTurnBasedCount(round: unknown, turn: number): void {
  if (!isObject(round) || round.actionsSinceKlar !== undefined) return;
  if (!Number.isInteger(round.actionsThisTurn) || !Array.isArray(round.klar)) return;
  const count = round.actionsThisTurn as number;
  round.actionsSinceKlar = round.klar.map((klar, id) => (id === turn && klar === false ? count : 0));
  delete round.actionsThisTurn;
}

export function restoreGame(raw: unknown): GameState | null {
  if (!isObject(raw)) return null;
  const { players } = raw;
  if (!Array.isArray(players) || players.length < 2) return null;
  if (!players.every((p) => isObject(p) && Number.isInteger(p.id) && isCards(p.hand) && isCards(p.öppnaBordskort) && isCards(p.doldaBordskort))) {
    return null;
  }
  if (![raw.högen, raw.dragstapeln, raw.removed, raw.seddaKort].every(isCards)) return null;
  if (!Number.isInteger(raw.turn) || !Array.isArray(raw.finishOrder)) return null;

  // A copy, so the caller's object is never changed.
  const state = structuredClone(raw) as Raw & { players: Raw[] };

  if (state.phase === undefined) {
    // Saved before förberedelserundan: always in play, one card per plats.
    for (const player of state.players) {
      const öppna = player.öppnaBordskort as Card[];
      const dolda = player.doldaBordskort as Card[];
      if (öppna.length > TABLE_SIZE || dolda.length > TABLE_SIZE) return null;
      player.platsOfÖppna = öppna.map((_, i) => i);
      player.platsOfDolda = dolda.map((_, i) => i);
    }
    state.phase = 'play';
    state.förberedelse = null;
    return state as unknown as GameState;
  }

  if (state.phase !== 'play' && state.phase !== 'förberedelserundan') return null;
  for (const player of state.players) {
    if (!isPlatser(player.platsOfÖppna, (player.öppnaBordskort as Card[]).length)) return null;
    if (!isPlatser(player.platsOfDolda, (player.doldaBordskort as Card[]).length)) return null;
  }
  if (state.förberedelse === null) {
    if (state.phase === 'förberedelserundan') return null;
  } else {
    migrateTurnBasedCount(state.förberedelse, state.turn as number);
    if (!isFörberedelse(state.förberedelse, state.players.length)) return null;
  }
  return state as unknown as GameState;
}
