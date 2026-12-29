import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decideMove } from '../bots/bot';
import { applyMove } from '../engine/moves';
import { GameState, createGame, gameIsOver } from '../engine/state';
import { toPlayerView } from '../engine/view';
import { translator } from '../i18n/strings';
import { clearGame, loadGame, saveGame } from '../storage';
import { App } from './App';
import { newGame } from './newGame';
import { resumeOffer } from './resumeOffer';

/**
 * B-010.1: the start screen offers "Fortsätt" only for a saved, unfinished
 * game as it is now, and "Fortsätt" restores the game exactly as last saved.
 *
 * On master, App reads the save once, at page load, and offers it for as long
 * as the page lives: after the game has ended, and after "Spela" has replaced
 * it. The fix reads the save each time the start screen shows and asks
 * resumeOffer what to offer. These tests pin resumeOffer, the save as read at
 * the moments the start screen shows, and what App renders from a save. The
 * moment App reads the save (each return to the start screen) needs a DOM to
 * drive, so it remains a browser check.
 */

const KEY = 'skitgubbe:game:v1';
const NAMES = ['Du', 'Bot 1', 'Bot 2'];

/** An in-memory stand-in for localStorage, as in storage.test.ts. */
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

/** A game in play, unfinished. */
function inPlay(seed: number): GameState {
  const state = createGame({ playerNames: NAMES, seed });
  expect(state.phase).toBe('play');
  return state;
}

/** One move by whoever is in turn, decided from their own view. */
function step(state: GameState): GameState {
  return applyMove(state, decideMove(toPlayerView(state, state.turn), 1)).state;
}

/** A game played to its end. */
function finished(seed: number): GameState {
  let state = createGame({ playerNames: ['Du', 'Bot 1'], seed });
  for (let n = 0; n < 5000 && !gameIsOver(state); n++) state = step(state);
  if (!gameIsOver(state)) throw new Error(`seed ${seed} never finished`);
  return state;
}

/** The start screen as App renders it when the page loads with the current save. */
function startScreen(): string {
  vi.stubGlobal('window', {});
  return renderToStaticMarkup(createElement(App));
}

const RESUME = translator('sv')('start.resume');

describe('resumeOffer: what "Fortsätt" offers', () => {
  it('offers nothing when there is no save', () => {
    expect(resumeOffer(null)).toBeNull();
  });

  it('offers an unfinished game in play, exactly as saved', () => {
    const saved = { state: inPlay(1), level: 3 as const };
    expect(resumeOffer(saved)).toEqual(saved);
  });

  it('offers an unfinished game in förberedelserundan, exactly as saved', () => {
    const saved = { state: newGame(NAMES, 2), level: 4 as const };
    expect(saved.state.phase).toBe('förberedelserundan');
    expect(resumeOffer(saved)).toEqual(saved);
  });

  it('offers nothing for a finished game, even if one was saved', () => {
    expect(resumeOffer({ state: finished(3), level: 2 })).toBeNull();
  });
});

describe('the save as the start screen reads it', () => {
  it('after a game ends and its save is cleared, offers nothing', () => {
    saveGame(inPlay(4), 2);
    expect(resumeOffer(loadGame())).not.toBeNull();
    clearGame();
    expect(resumeOffer(loadGame())).toBeNull();
  });

  it('after "Spela" replaces a saved game, offers the new game, not the old one', () => {
    const old = inPlay(5);
    saveGame(old, 2);
    const fresh = newGame(NAMES, 6);
    clearGame();
    saveGame(fresh, 5);
    const offer = resumeOffer(loadGame());
    expect(offer).toEqual({ state: fresh, level: 5 });
    expect(offer!.state).not.toEqual(old);
  });

  it('offers the game as it was last saved, not as it was first saved', () => {
    const first = inPlay(7);
    saveGame(first, 3);
    const later = step(first);
    saveGame(later, 3);
    expect(resumeOffer(loadGame())).toEqual({ state: later, level: 3 });
  });
});

describe('App: the start screen and "Fortsätt"', () => {
  it('offers "Fortsätt" for a saved, unfinished game', () => {
    saveGame(inPlay(8), 2);
    expect(startScreen()).toContain(RESUME);
  });

  it('offers no "Fortsätt" without a save', () => {
    expect(storage.getItem(KEY)).toBeNull();
    expect(startScreen()).not.toContain(RESUME);
  });

  it('offers no "Fortsätt" for a saved game that has ended', () => {
    saveGame(finished(9), 2);
    expect(startScreen()).not.toContain(RESUME);
  });
});
