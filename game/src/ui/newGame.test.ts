import { describe, expect, it } from 'vitest';
import { newGame } from './newGame';

describe('a new game (S-016.6)', () => {
  it('starts in förberedelserundan, with nobody Klar', () => {
    const state = newGame(['Du', 'Bot 1', 'Bot 2'], 42);
    expect(state.phase).toBe('förberedelserundan');
    expect(state.förberedelse?.klar).toEqual([false, false, false]);
  });

  it('deals from the seed, the human in seat 0', () => {
    const a = newGame(['Du', 'Bot 1'], 7);
    const b = newGame(['Du', 'Bot 1'], 7);
    expect(a.players).toEqual(b.players);
    expect(a.players[0].isBot).toBe(false);
    expect(a.players[1].isBot).toBe(true);
  });
});
