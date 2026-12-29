import { describe, expect, it } from 'vitest';
import { BotLevel, decideMove } from '../bots/bot';
import { seededRng } from './random';
import { applyMove, legalMoves } from './moves';
import { createGame, gameIsOver, skitgubbe } from './state';
import { toPlayerView } from './view';

/** Play a whole game with every seat driven by a bot. */
function playOut(seed: number, players: number, level: BotLevel, maxMoves = 5000) {
  const rng = seededRng(seed);
  let state = createGame({
    playerNames: Array.from({ length: players }, (_, i) => `P${i}`),
    seed,
  });

  for (let turn = 0; turn < maxMoves; turn++) {
    if (gameIsOver(state)) return { state, stalled: false };
    const move = decideMove(toPlayerView(state, state.turn), level, rng);
    state = applyMove(state, move).state;
  }

  return { state, stalled: true };
}

describe('a full game', () => {
  it('always reaches an end and names exactly one skitgubbe', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const players = 2 + (seed % 3);
      const level = ((seed % 5) + 1) as BotLevel;
      const { state, stalled } = playOut(seed, players, level);

      expect(stalled, `seed ${seed} never finished`).toBe(false);
      expect(gameIsOver(state)).toBe(true);
      expect(skitgubbe(state)).not.toBeNull();
      expect(state.finishOrder).toHaveLength(players - 1);
    }
  });

  it('never loses or invents a card', () => {
    for (let seed = 40; seed <= 50; seed++) {
      const { state } = playOut(seed, 3, 4);
      const total =
        state.högen.length +
        state.dragstapeln.length +
        state.removed.length +
        state.players.reduce(
          (sum, p) => sum + p.hand.length + p.öppnaBordskort.length + p.doldaBordskort.length,
          0,
        );
      expect(total, `seed ${seed} lost cards`).toBe(52);
    }
  });

  it('leaves a legal move available on every turn', () => {
    const rng = seededRng(123);
    let state = createGame({ playerNames: ['A', 'B', 'C'], seed: 123 });

    for (let turn = 0; turn < 2000 && !gameIsOver(state); turn++) {
      expect(legalMoves(state, state.turn).length, `no legal move on turn ${turn}`).toBeGreaterThan(0);
      state = applyMove(state, decideMove(toPlayerView(state, state.turn), 3, rng)).state;
    }
  });
});

/**
 * B-005: deals where only bots are left and the game used to never end.
 *
 * Each of these, before the fix, reached a position where `dragstapeln` was
 * empty and the last two players repeated the same cycle of moves forever.
 * They cover levels 2 to 5 at two, three and four players, and are played
 * exactly as the thirty games above. Each entry is [level, players, seed].
 */
const LIVELOCKED_DEALS: [BotLevel, number, number][] = [
  [2, 2, 23], [2, 2, 34], [2, 2, 51],
  [2, 3, 18], [2, 3, 34],
  [2, 4, 43], [2, 4, 96],
  [3, 2, 1], [3, 2, 4],
  [3, 3, 1], [3, 3, 8],
  [3, 4, 9], [3, 4, 14],
  [4, 2, 23], [4, 2, 44],
  [4, 3, 38], [4, 3, 45],
  [4, 4, 37], [4, 4, 65],
  [5, 2, 79], [5, 3, 85], [5, 4, 81],
];

/**
 * Before the fix, the longest bots-only game that did end, out of thousands of
 * seeded games, took under 700 moves. A game still going at this cap is going
 * round in circles.
 */
const LIVELOCK_CAP = 1500;

describe('a bots-only game that used to go round in circles (B-005)', () => {
  it.each(LIVELOCKED_DEALS)(
    'level %i, %i players, seed %i: ends with one skitgubbe and every card accounted for',
    (level, players, seed) => {
      const { state, stalled } = playOut(seed, players, level, LIVELOCK_CAP);

      expect(stalled, `not over after ${LIVELOCK_CAP} moves`).toBe(false);
      expect(gameIsOver(state)).toBe(true);
      expect(skitgubbe(state)).not.toBeNull();
      expect(state.finishOrder).toHaveLength(players - 1);

      const total =
        state.högen.length +
        state.dragstapeln.length +
        state.removed.length +
        state.players.reduce(
          (sum, p) => sum + p.hand.length + p.öppnaBordskort.length + p.doldaBordskort.length,
          0,
        );
      expect(total, 'lost or invented a card').toBe(52);
    },
  );
});
