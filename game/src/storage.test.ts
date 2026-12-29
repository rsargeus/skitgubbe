import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyFörberedelseMove } from './engine/forberedelse';
import { createGame } from './engine/state';
import { loadGame, saveGame } from './storage';

const KEY = 'skitgubbe:game:v1';

/** An in-memory stand-in for localStorage: no DOM needed. */
function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

let storage: ReturnType<typeof memoryStorage>;

beforeEach(() => {
  storage = memoryStorage();
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** What the version before förberedelserundan wrote: no phase, no platser. */
function v1State() {
  const { phase, förberedelse, ...rest } = createGame({ playerNames: ['Du', 'Bot 1'], seed: 3 });
  void phase;
  void förberedelse;
  return {
    ...rest,
    players: rest.players.map(({ platsOfÖppna, platsOfDolda, ...player }) => {
      void platsOfÖppna;
      void platsOfDolda;
      return player;
    }),
  };
}

describe('loading a saved game', () => {
  it('migrates a game saved by the version before förberedelserundan', () => {
    storage.setItem(KEY, JSON.stringify({ state: v1State(), level: 3 }));
    const saved = loadGame();
    expect(saved).not.toBeNull();
    expect(saved!.level).toBe(3);
    expect(saved!.state.phase).toBe('play');
    expect(saved!.state.players[0].platsOfÖppna).toEqual([0, 1, 2]);
  });

  it('returns a game saved during förberedelserundan as it was', () => {
    const state = applyFörberedelseMove(
      createGame({ playerNames: ['Du', 'Bot 1'], seed: 4, förberedelserundan: true }),
      0,
      { type: 'klar' },
    ).state;
    saveGame(state, 4);
    expect(loadGame()).toEqual({ state, level: 4 });
  });

  it.each([
    ['no saved game', null],
    ['text that is not JSON', '{not json'],
    ['JSON that is not a game', JSON.stringify({ state: { players: 'none' }, level: 2 })],
  ])('returns null for %s', (_, raw) => {
    if (raw !== null) storage.setItem(KEY, raw);
    expect(loadGame()).toBeNull();
  });
});
