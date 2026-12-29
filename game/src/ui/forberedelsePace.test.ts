import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seededRng } from '../engine/random';
import {
  BotClocks,
  BotRunnerHost,
  PACE,
  afterBotAction,
  deferBot,
  nextDue,
  setFast,
  startBotRunner,
  startClocks,
  wakeBot,
} from './forberedelsePace';

/**
 * F-2, F-4, F-5 and design choice 10: how the bots are paced while the human
 * arranges at the same time (Q-30). The clocks are pure; the runner is driven
 * by fake timers.
 */

const zero = () => 0;
const almostOne = () => 0.999;

function clocks(partial: Partial<BotClocks> = {}): BotClocks {
  return { next: {}, lastActionAt: -Infinity, holdUntil: 0, fast: false, ...partial };
}

describe('the prototype pace (design choice 10)', () => {
  it('is the pace the product owner approved in the prototype', () => {
    expect(PACE).toMatchObject({
      first: [2500, 3500, 4500],
      jitter: 1000,
      min: 2500,
      max: 5000,
      gap: 1200,
      afterLayOnHuman: 3500,
      fast: 0.1,
    });
  });
});

describe('startClocks (F-2)', () => {
  it('puts the first action of Bot 1, 2 and 3 at 2.5, 3.5 and 4.5 s after the table appears', () => {
    const c = startClocks([1, 2, 3], 10_000, zero, false);
    expect(c.next).toEqual({ 1: 12_500, 2: 13_500, 3: 14_500 });
  });

  it('adds 0 to 1 s to each', () => {
    const c = startClocks([1, 2, 3], 0, almostOne, false);
    expect(c.next[1]).toBeGreaterThanOrEqual(2500);
    expect(c.next[1]).toBeLessThan(3500);
    expect(c.next[3]).toBeGreaterThanOrEqual(4500);
    expect(c.next[3]).toBeLessThan(5500);
  });

  it('runs at a tenth when animations are skipped (F-4)', () => {
    const c = startClocks([1, 2], 0, zero, true);
    expect(c.next).toEqual({ 1: 250, 2: 350 });
    expect(c.fast).toBe(true);
  });
});

describe('nextDue (F-2)', () => {
  it('picks the waiting bot that is due first', () => {
    expect(nextDue(clocks({ next: { 1: 5000, 2: 3000, 3: 4000 } }), [1, 2, 3])).toEqual({ bot: 2, at: 3000 });
  });

  it('never picks a bot that is not waiting, such as one that is Klar', () => {
    expect(nextDue(clocks({ next: { 1: 5000, 2: 3000 } }), [1])).toEqual({ bot: 1, at: 5000 });
  });

  it('is null when no bot is waiting', () => {
    expect(nextDue(clocks({ next: { 1: 5000 } }), [])).toBeNull();
  });

  it('keeps any two bot actions at least 1.2 s apart', () => {
    expect(nextDue(clocks({ next: { 2: 1500 }, lastActionAt: 1000 }), [2])).toEqual({ bot: 2, at: 2200 });
  });

  it('keeps the gap at a tenth when fast', () => {
    expect(nextDue(clocks({ next: { 2: 1010 }, lastActionAt: 1000, fast: true }), [2])).toEqual({ bot: 2, at: 1120 });
  });

  it('holds every bot until the hold after a lay on the human is over', () => {
    expect(nextDue(clocks({ next: { 1: 1000, 2: 1100 }, holdUntil: 4000 }), [1, 2])).toEqual({ bot: 1, at: 4000 });
  });
});

describe('afterBotAction (F-2)', () => {
  it('gives the bot 2.5 to 5 s, at random, before its next action', () => {
    expect(afterBotAction(clocks(), 1, 10_000, zero, false).next[1]).toBe(12_500);
    const late = afterBotAction(clocks(), 1, 10_000, almostOne, false).next[1];
    expect(late).toBeGreaterThan(14_900);
    expect(late).toBeLessThan(15_000);
  });

  it('records the action for the 1.2 s gap', () => {
    expect(afterBotAction(clocks(), 1, 10_000, zero, false).lastActionAt).toBe(10_000);
  });

  it('holds every bot 3.5 s after a lay on the human, and not after any other action', () => {
    expect(afterBotAction(clocks(), 1, 10_000, zero, true).holdUntil).toBe(13_500);
    expect(afterBotAction(clocks({ holdUntil: 0 }), 1, 10_000, zero, false).holdUntil).toBe(0);
  });

  it('runs at a tenth when fast', () => {
    const c = afterBotAction(clocks({ fast: true }), 1, 10_000, zero, true);
    expect(c.next[1]).toBe(10_250);
    expect(c.holdUntil).toBe(10_350);
  });
});

describe('wakeBot (F-2, F-9)', () => {
  it('gives a full think from now to a bot that was due sooner', () => {
    expect(wakeBot(clocks({ next: { 1: 1000 } }), 1, 500, zero).next[1]).toBe(3000);
  });

  it('never brings a bot forward', () => {
    expect(wakeBot(clocks({ next: { 1: 9000 } }), 1, 500, zero).next[1]).toBe(9000);
  });

  it('wakes a bot that had no clock, such as one that was Klar', () => {
    expect(wakeBot(clocks(), 2, 500, zero).next[2]).toBe(3000);
  });
});

describe('deferBot (F-5)', () => {
  it('lets a bot that was due while the table was blocked try again shortly', () => {
    expect(deferBot(clocks({ next: { 1: 1000 } }), 1, 1000).next[1]).toBe(1000 + PACE.blockedRetry);
  });
});

describe('setFast (F-4)', () => {
  it('rescales the time left on every clock and the hold to a tenth', () => {
    const c = setFast(clocks({ next: { 1: 3000, 2: 11_000 }, holdUntil: 4000 }), true, 1000);
    expect(c.fast).toBe(true);
    expect(c.next).toEqual({ 1: 1200, 2: 2000 });
    expect(c.holdUntil).toBe(1300);
  });

  it('restores the time left when switched back', () => {
    const c = setFast(clocks({ next: { 1: 1200 }, holdUntil: 1300, fast: true }), false, 1000);
    expect(c.fast).toBe(false);
    expect(c.next).toEqual({ 1: 3000 });
    expect(c.holdUntil).toBe(4000);
  });

  it('leaves a clock that is already due as it is', () => {
    expect(setFast(clocks({ next: { 1: 500 } }), true, 1000).next[1]).toBe(500);
  });
});

/* ── The runner, with fake timers ────────────────────────────────────────── */

type Step = { do: 'arrange' } | { do: 'lay-on-human' } | { do: 'lay-on'; bot: number } | { do: 'klar' };
type Logged = { bot: number; at: number; step: Step };

/** Bots that follow a script, one step per action, and are Klar after their 'klar' step. */
function scriptedHost(script: Record<number, Step[]>) {
  const bots = Object.keys(script).map(Number);
  const klar = new Set<number>();
  const position: Record<number, number> = {};
  const log: Logged[] = [];
  let blocked = false;

  const host: BotRunnerHost = {
    waiting: () => bots.filter((b) => !klar.has(b)),
    blocked: () => blocked,
    act(bot) {
      const step = script[bot][position[bot] ?? 0];
      if (!step) throw new Error(`Bot ${bot} acted past its script`);
      position[bot] = (position[bot] ?? 0) + 1;
      log.push({ bot, at: Date.now(), step });
      if (step.do === 'klar') klar.add(bot);
      const woke: number[] = [];
      if (step.do === 'lay-on' && klar.delete(step.bot)) woke.push(step.bot);
      return { laidOnHuman: step.do === 'lay-on-human', woke };
    },
  };

  return {
    host,
    log,
    bots,
    setBlocked: (value: boolean) => {
      blocked = value;
    },
  };
}

const arrange: Step = { do: 'arrange' };
const klarStep: Step = { do: 'klar' };

describe('startBotRunner (F-1, F-2, with fake timers)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('paces a scripted round: 1.2 s between any two actions, 2.5 s between one bot\'s, 3.5 s after a lay on the human', () => {
    const { host, log } = scriptedHost({
      1: [arrange, { do: 'lay-on-human' }, arrange, klarStep],
      2: [arrange, arrange, { do: 'lay-on-human' }, klarStep],
      3: [arrange, klarStep, { do: 'arrange' }, klarStep],
    });
    // Bot 3's third step comes only if Bot 1 lays on it; here nobody does, so it stays unused.
    const runner = startBotRunner(host, [1, 2, 3], { rand: seededRng(20261229), fast: false });
    vi.advanceTimersByTime(120_000);
    runner.stop();

    expect(log.map((l) => l.bot).filter((b) => b === 1)).toHaveLength(4);
    expect(log.map((l) => l.bot).filter((b) => b === 2)).toHaveLength(4);
    expect(log.map((l) => l.bot).filter((b) => b === 3)).toHaveLength(2);

    for (let i = 1; i < log.length; i++) {
      expect(log[i].at - log[i - 1].at, `actions ${i - 1} and ${i}`).toBeGreaterThanOrEqual(PACE.gap);
      if (log[i - 1].step.do === 'lay-on-human') {
        expect(log[i].at - log[i - 1].at, `after the lay on the human at ${i - 1}`).toBeGreaterThanOrEqual(
          PACE.afterLayOnHuman,
        );
      }
    }
    for (const bot of [1, 2, 3]) {
      const times = log.filter((l) => l.bot === bot).map((l) => l.at);
      for (let i = 1; i < times.length; i++) {
        expect(times[i] - times[i - 1], `Bot ${bot}`).toBeGreaterThanOrEqual(PACE.min);
      }
    }
  });

  it('starts the bots a few seconds after the table appears, without waiting for the human (F-1)', () => {
    const { host, log } = scriptedHost({ 1: [arrange, klarStep], 2: [arrange, klarStep] });
    startBotRunner(host, [1, 2], { rand: zero, fast: false });
    vi.advanceTimersByTime(2499);
    expect(log).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(log).toEqual([{ bot: 1, at: 2500, step: arrange }]);
    vi.advanceTimersByTime(1200);
    expect(log.map((l) => [l.bot, l.at])).toEqual([
      [1, 2500],
      [2, 3700],
    ]);
  });

  it('acts not at all while a finger is down or the sheet is open, and just after (F-5)', () => {
    const { host, log, setBlocked } = scriptedHost({ 1: [arrange, klarStep] });
    setBlocked(true);
    startBotRunner(host, [1], { rand: zero, fast: false });
    vi.advanceTimersByTime(10_000);
    expect(log).toHaveLength(0);
    setBlocked(false);
    vi.advanceTimersByTime(PACE.blockedRetry);
    expect(log).toHaveLength(1);
  });

  it('gives every bot a full think after the human presses Klar (F-2)', () => {
    const { host, log } = scriptedHost({ 1: [arrange, klarStep] });
    const runner = startBotRunner(host, [1], { rand: zero, fast: false });
    vi.advanceTimersByTime(2000);
    runner.wake([1]);
    vi.advanceTimersByTime(2499);
    expect(log).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(log).toEqual([{ bot: 1, at: 4500, step: arrange }]);
  });

  it('brings a bot whose Klar was lifted back after a full think (F-9)', () => {
    const { host, log } = scriptedHost({
      1: [klarStep, arrange, klarStep],
      2: [arrange, { do: 'lay-on', bot: 1 }, klarStep],
    });
    startBotRunner(host, [1, 2], { rand: zero, fast: false });
    vi.advanceTimersByTime(60_000);
    const lay = log.findIndex((l) => l.step.do === 'lay-on');
    const back = log.findIndex((l, i) => i > lay && l.bot === 1);
    expect(back, 'Bot 1 acts again after it was laid on').toBeGreaterThan(lay);
    expect(log[back].at - log[lay].at).toBeGreaterThanOrEqual(PACE.min);
    expect(log.filter((l) => l.bot === 1)).toHaveLength(3);
  });

  it('switches to a tenth mid-round, including the time already left on each clock (F-4)', () => {
    const { host, log } = scriptedHost({ 1: [arrange, klarStep] });
    const runner = startBotRunner(host, [1], { rand: zero, fast: false });
    vi.advanceTimersByTime(1000);
    runner.setFast(true);
    vi.advanceTimersByTime(149);
    expect(log).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(log.map((l) => l.at)).toEqual([1150]);
  });

  it('switches back to full length, restoring the time left', () => {
    const { host, log } = scriptedHost({ 1: [arrange, klarStep] });
    const runner = startBotRunner(host, [1], { rand: zero, fast: true });
    vi.advanceTimersByTime(50);
    runner.setFast(false);
    vi.advanceTimersByTime(1999);
    expect(log).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(log.map((l) => l.at)).toEqual([2050]);
  });

  it('never acts for a bot once nobody is waiting', () => {
    const { host, log } = scriptedHost({ 1: [klarStep] });
    startBotRunner(host, [1], { rand: zero, fast: false });
    vi.advanceTimersByTime(60_000);
    expect(log).toHaveLength(1);
  });

  it('does nothing after stop', () => {
    const { host, log } = scriptedHost({ 1: [arrange, klarStep] });
    const runner = startBotRunner(host, [1], { rand: zero, fast: false });
    runner.stop();
    vi.advanceTimersByTime(60_000);
    expect(log).toHaveLength(0);
  });
});
