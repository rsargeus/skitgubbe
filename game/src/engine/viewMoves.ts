import { Rank } from './cards';
import { FörberedelseMove, movesFrom } from './forberedelse';
import { Move } from './moves';
import { canPlayOn, groupByRank, isForbiddenFinisher, makesFyraLika } from './rules';
import { PlayerView } from './view';

/**
 * The legal moves as seen from a PlayerView.
 *
 * Bots plan with this. It works purely from public information plus the
 * player's own cards, so a bot never needs the game state to know what it may
 * do. See docs/adr/0002.
 */
export function legalMovesForView(view: PlayerView): Move[] {
  if (view.phase !== 'play') return [];
  const moves: Move[] = [];

  if (view.activeZone === 'dolda') {
    for (let i = 0; i < view.doldaBordskortCount; i++) moves.push({ type: 'vänd', index: i });
    return moves;
  }

  if (view.activeZone !== 'done') {
    const cards = view.activeZone === 'hand' ? view.hand : view.öppnaBordskort;

    for (const [rank, group] of groupByRank(cards)) {
      if (!canPlayOn(view.högen, rank)) continue;
      // Laying every card of the rank may not finish the player on an A, a 2,
      // a 10 or fyra lika; fewer cards leave one behind and stay legal.
      const wouldFinish = wouldEmptyEverything(view, group.length);
      const forbidden =
        wouldFinish && (isForbiddenFinisher(rank) || makesFyraLika([...view.högen, ...group]));
      const maxCount = forbidden ? group.length - 1 : group.length;
      for (let count = 1; count <= maxCount; count++) moves.push({ type: 'play', rank, count });
    }

    if (canChansaFromView(view)) moves.push({ type: 'chansa' });
  }

  if (view.högen.length > 0) moves.push({ type: 'ta-högen' });
  else if (moves.length === 0) moves.push({ type: 'stå-över' });

  return moves;
}

export function canChansaFromView(view: PlayerView): boolean {
  return view.activeZone === 'hand' && !view.hasChansatThisTurn && view.dragstapelnCount > 0;
}

function wouldEmptyEverything(view: PlayerView, count: number): boolean {
  if (view.activeZone === 'hand') {
    return view.hand.length === count && view.öppnaBordskort.length === 0 && view.doldaBordskortCount === 0;
  }
  return view.öppnaBordskort.length === count && view.doldaBordskortCount === 0;
}

/** The ranks the player can actually lay right now, lowest first. */
export function playableRanks(view: PlayerView): Rank[] {
  const ranks = new Set<Rank>();
  for (const move of legalMovesForView(view)) {
    if (move.type === 'play') ranks.add(move.rank);
  }
  return [...ranks];
}

/**
 * The förberedelserundan moves as seen from a PlayerView: the same list
 * `förberedelseMoves` gives for that player. Empty outside the round, and
 * for a player who is Klar (Q-30).
 */
export function förberedelseMovesForView(view: PlayerView): FörberedelseMove[] {
  if (view.phase !== 'förberedelserundan' || !view.förberedelse) return [];
  if (view.förberedelse.klar[view.me]) return [];
  const platser = [
    { id: view.me, öppna: view.platser.map((p) => p.öppna) },
    ...view.opponents.map((o) => ({ id: o.id, öppna: o.platser.map((p) => p.öppna) })),
  ];
  return movesFrom(view.me, view.hand, platser, view.förberedelse.laysLeft, view.dragstapelnCount);
}
