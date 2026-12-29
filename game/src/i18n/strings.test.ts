import { describe, expect, it } from 'vitest';
import { RANK_ORDER } from '../engine/cards';
import { LANGUAGES, PREP_RULES, rankWord } from './strings';

/**
 * S-016.6, sections B and H of the S-016.2 criteria: the rules of
 * förberedelserundan as the rules page words them, and rank words that
 * follow each language's grammar. The rules page is read, never changed.
 */

// Read with node:fs, loaded by name: the package has no Node types, and Vite will not
// serve a file outside game/ as ?raw. The tests run in Node (vite.config.ts).
const fs = (await import(/* @vite-ignore */ 'node:' + 'fs')) as {
  readFileSync(path: URL, encoding: 'utf8'): string;
};
const RULES_PAGE = fs.readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');

const plain = (html: string) => html.replace(/<[^>]+>/g, '').trim();

/** prep.rule1 to prep.rule5 as the rules page shows them: Swedish in the markup, English in its i18n table. */
function rulesPageRule(language: 'sv' | 'en', n: number): string {
  if (language === 'sv') {
    const match = RULES_PAGE.match(new RegExp(`data-i18n(?:-html)?="prep\\.rule${n}">([\\s\\S]*?)</li>`));
    if (!match) throw new Error(`prep.rule${n} not found in Swedish`);
    return plain(match[1]);
  }
  const match = RULES_PAGE.match(new RegExp(`'prep\\.rule${n}': '((?:[^'\\\\]|\\\\.)*)'`));
  if (!match) throw new Error(`prep.rule${n} not found in English`);
  return plain(match[1].replace(/\\'/g, "'"));
}

describe('B-2: the five rules, word for word from the rules page', () => {
  for (const language of LANGUAGES) {
    it(`has all five in ${language}`, () => {
      expect(PREP_RULES[language]).toHaveLength(5);
    });

    for (let n = 1; n <= 5; n++) {
      it(`rule ${n} in ${language} equals the rules page's prep.rule${n} without markup`, () => {
        expect(PREP_RULES[language][n - 1]).toBe(rulesPageRule(language, n));
      });
    }
  }
});

describe('H-2: rank words', () => {
  it('follows Swedish grammar', () => {
    expect(rankWord('sv', '7', 'a')).toBe('en 7:a');
    expect(rankWord('sv', '7', 'your')).toBe('din 7:a');
    expect(rankWord('sv', '8', 'bare')).toBe('8:a');
    expect(rankWord('sv', 'K', 'a')).toBe('en kung');
    expect(rankWord('sv', 'A', 'a')).toBe('ett ess');
    expect(rankWord('sv', 'A', 'your')).toBe('ditt ess');
    expect(rankWord('sv', 'J', 'bare')).toBe('knekt');
    expect(rankWord('sv', 'Q', 'a')).toBe('en dam');
    expect(rankWord('sv', '2', 'a')).toBe('en tvåa');
    expect(rankWord('sv', '10', 'your')).toBe('din tia');
  });

  it('follows English grammar', () => {
    expect(rankWord('en', '7', 'a')).toBe('a 7');
    expect(rankWord('en', '8', 'a')).toBe('an 8');
    expect(rankWord('en', 'A', 'a')).toBe('an ace');
    expect(rankWord('en', '7', 'your')).toBe('your 7');
    expect(rankWord('en', 'J', 'bare')).toBe('jack');
    expect(rankWord('en', 'K', 'your')).toBe('your king');
  });

  it('has a word for every rank, in every form and language', () => {
    for (const language of LANGUAGES) {
      for (const rank of RANK_ORDER) {
        for (const form of ['a', 'bare', 'your'] as const) {
          expect(rankWord(language, rank, form).length, `${language} ${rank} ${form}`).toBeGreaterThan(0);
        }
      }
    }
  });
});
