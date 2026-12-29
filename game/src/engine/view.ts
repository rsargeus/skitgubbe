import { Card } from './cards';
import { layCap } from './forberedelse';
import { GameState, Lay, Phase, Player, PlayerId, TakenUp, activeZone, platserOf, playerById } from './state';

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
  /**
   * Whether this seat is a bot. Public: everyone at the table knows who is a
   * person. Bots need it for the per-game cap on laying on the human (Q-24).
   */
  isBot: boolean;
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
  /**
   * Whether this player may act now. In play: it is their turn. In
   * förberedelserundan, where everyone acts at once (Q-30): they are not Klar.
   */
  isMyTurn: boolean;
};

/** A player's platser as anyone sees them: the open cards, and only whether a dolt bordskort is there. */
function platserView(player: Player): PlatsView[] {
  return platserOf(player).map((plats) => ({ öppna: [...plats.öppna], harDoltBordskort: plats.dolt !== null }));
}

function förberedelseView(state: GameState): FörberedelseView | null {
  const round = state.förberedelse;
  if (!round) return null;
  return {
    klar: [...round.klar],
    lays: round.lays.map((lay) => ({ ...lay, card: { ...lay.card } })),
    takenUp: round.takenUp.map((t) => ({ ...t, card: { ...t.card } })),
    laysLeft: Math.max(0, layCap(state) - round.lays.length),
  };
}

export function toPlayerView(state: GameState, id: PlayerId): PlayerView {
  const me = playerById(state, id);

  return {
    phase: state.phase,
    förberedelse: förberedelseView(state),
    me: id,
    hand: [...me.hand],
    öppnaBordskort: [...me.öppnaBordskort],
    platser: platserView(me),
    doldaBordskortCount: me.doldaBordskort.length,
    activeZone: activeZone(me),
    opponents: state.players
      .filter((p) => p.id !== id)
      .map((p) => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        handCount: p.hand.length,
        öppnaBordskort: [...p.öppnaBordskort],
        platser: platserView(p),
        doldaBordskortCount: p.doldaBordskort.length,
        finished: p.finishedAt !== null,
      })),
    högen: [...state.högen],
    dragstapelnCount: state.dragstapeln.length,
    seddaKort: [...state.seddaKort],
    hasChansatThisTurn: state.hasChansatThisTurn,
    isMyTurn:
      state.phase === 'förberedelserundan' && state.förberedelse
        ? !state.förberedelse.klar[id]
        : state.turn === id,
  };
}
