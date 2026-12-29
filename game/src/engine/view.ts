import { Card } from './cards';
import { GameState, Lay, Phase, PlayerId, TakenUp, activeZone, playerById } from './state';

/**
 * What one player is allowed to know.
 *
 * Bots take a PlayerView and nothing else. Hidden cards are not in this object
 * at all — not the opponents' hands, not anyone's dolda bordskort, not the
 * order of dragstapeln — so a bot cannot cheat even by accident. See
 * docs/adr/0002-bots-see-a-playerview-never-the-game-state.md.
 */
/** One plats as anyone at the table sees it: its open cards, and whether a dolt bordskort lies beneath. */
export type PlatsView = { öppna: Card[]; harDoltBordskort: boolean };

/** What everyone at the table can see of förberedelserundan. */
export type FörberedelseView = {
  /** Indexed by PlayerId. */
  klar: boolean[];
  lays: Lay[];
  takenUp: TakenUp[];
  /** Lays on others still allowed this round, for everyone together. */
  laysLeft: number;
};

export type OpponentView = {
  id: PlayerId;
  name: string;
  handCount: number;
  öppnaBordskort: Card[];
  platser: PlatsView[];
  doldaBordskortCount: number;
  finished: boolean;
};

export type PlayerView = {
  phase: Phase;
  /** Null when the game has no förberedelserundan. Kept after the round ends. */
  förberedelse: FörberedelseView | null;
  me: PlayerId;
  hand: Card[];
  öppnaBordskort: Card[];
  platser: PlatsView[];
  doldaBordskortCount: number;
  activeZone: 'hand' | 'öppna' | 'dolda' | 'done';
  opponents: OpponentView[];
  högen: Card[];
  dragstapelnCount: number;
  /** Every card that has been face up in front of everyone, in the order seen. */
  seddaKort: Card[];
  hasChansatThisTurn: boolean;
  isMyTurn: boolean;
};

export function toPlayerView(state: GameState, id: PlayerId): PlayerView {
  const me = playerById(state, id);

  return {
    // S-016.4 stub: the round and the platser are not projected yet.
    phase: state.phase,
    förberedelse: null,
    me: id,
    hand: [...me.hand],
    öppnaBordskort: [...me.öppnaBordskort],
    platser: [],
    doldaBordskortCount: me.doldaBordskort.length,
    activeZone: activeZone(me),
    opponents: state.players
      .filter((p) => p.id !== id)
      .map((p) => ({
        id: p.id,
        name: p.name,
        handCount: p.hand.length,
        öppnaBordskort: [...p.öppnaBordskort],
        platser: [],
        doldaBordskortCount: p.doldaBordskort.length,
        finished: p.finishedAt !== null,
      })),
    högen: [...state.högen],
    dragstapelnCount: state.dragstapeln.length,
    seddaKort: [...state.seddaKort],
    hasChansatThisTurn: state.hasChansatThisTurn,
    isMyTurn: state.turn === id,
  };
}
