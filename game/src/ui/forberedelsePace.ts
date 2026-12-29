/**
 * How fast the bots act in förberedelserundan (Q-30: "i ett lugnt och
 * realistiskt tempo"), and when they must hold still so the human's taps never
 * land on a table that just changed (F-2, F-4, F-5; design choice 10).
 *
 * The clocks are pure: plain data in, plain data out, so they are tested
 * without timers. `startBotRunner` drives them with setTimeout and is tested
 * with fake timers. The engine knows nothing of any of this.
 */

/** The prototype's PACE (S-016.2, design choice 10). Milliseconds. */
export const PACE = {
  /** First action of Bot 1, Bot 2, Bot 3 after the table appears, plus 0 to `jitter`. */
  first: [2500, 3500, 4500],
  jitter: 1000,
  /** Between one bot's actions: `min` to `max`, at random. */
  min: 2500,
  max: 5000,
  /** Between any two bot actions, whichever bots they come from. */
  gap: 1200,
  /** No bot acts this long after a bot laid on the human. */
  afterLayOnHuman: 3500,
  /** A bot that was due while a finger was down or the sheet was open tries again after this. */
  blockedRetry: 400,
  /** "Hoppa över animationer" runs every timing at this fraction (F-4). */
  fast: 0.1,
} as const;

/** UI timings of the round that are not bot pacing. Milliseconds. */
export const PREP_TIMING = {
  /** The "Ny" tag on a drawn card (C-8). */
  newTag: 3000,
  /** A card a bot laid on the human glows this long, or until it is moved (F-6, design choice 2). */
  glowOnHuman: 120000,
  /** Any other card a bot moved (F-3). */
  glowShort: 2600,
  /** The end card closes itself after this (G-3, design choice 9). */
  endCard: 4500,
} as const;

export type BotClocks = {
  /** By bot id: the earliest time its next action may come. */
  next: Record<number, number>;
  /** When the last bot action came, from any bot. */
  lastActionAt: number;
  /** No bot acts before this (after a lay on the human). */
  holdUntil: number;
  fast: boolean;
};


const scale = (fast: boolean) => (fast ? PACE.fast : 1);

/** One bot's think between two of its actions: PACE.min to PACE.max, at random. */
const think = (rand: () => number, fast: boolean) => (PACE.min + rand() * (PACE.max - PACE.min)) * scale(fast);

/** Every bot's first action: its slot in PACE.first plus up to PACE.jitter, scaled when fast. */
export function startClocks(botIds: number[], now: number, rand: () => number, fast: boolean): BotClocks {
  const next: Record<number, number> = {};
  botIds.forEach((id, i) => {
    const slot = PACE.first[Math.min(i, PACE.first.length - 1)];
    next[id] = now + (slot + rand() * PACE.jitter) * scale(fast);
  });
  return { next, lastActionAt: -Infinity, holdUntil: 0, fast };
}

/** The bot that acts next among `waiting`, and when, honouring the gap and the hold. Null if none is waiting. */
export function nextDue(clocks: BotClocks, waiting: number[]): { bot: number; at: number } | null {
  if (waiting.length === 0) return null;
  const bot = waiting.reduce((a, b) => ((clocks.next[b] ?? 0) < (clocks.next[a] ?? 0) ? b : a));
  const at = Math.max(clocks.next[bot] ?? 0, clocks.lastActionAt + PACE.gap * scale(clocks.fast), clocks.holdUntil);
  return { bot, at };
}

/** After `bot` acted at `now`: its next think, and the hold if it laid on the human. */
export function afterBotAction(
  clocks: BotClocks,
  bot: number,
  now: number,
  rand: () => number,
  laidOnHuman: boolean,
): BotClocks {
  return {
    ...clocks,
    next: { ...clocks.next, [bot]: now + think(rand, clocks.fast) },
    lastActionAt: now,
    holdUntil: laidOnHuman
      ? Math.max(clocks.holdUntil, now + PACE.afterLayOnHuman * scale(clocks.fast))
      : clocks.holdUntil,
  };
}

/**
 * A full think before `bot` acts again, unless it is already due later: after
 * its Klar was lifted, and for every bot when the human presses Klar.
 */
export function wakeBot(clocks: BotClocks, bot: number, now: number, rand: () => number): BotClocks {
  const at = Math.max(clocks.next[bot] ?? -Infinity, now + think(rand, clocks.fast));
  return { ...clocks, next: { ...clocks.next, [bot]: at } };
}

/** A bot that was due while the table was blocked tries again shortly. */
export function deferBot(clocks: BotClocks, bot: number, now: number): BotClocks {
  return { ...clocks, next: { ...clocks.next, [bot]: now + PACE.blockedRetry * scale(clocks.fast) } };
}

/** Switch "Hoppa över animationer": the time left on every clock, and the hold, rescaled (F-4). */
export function setFast(clocks: BotClocks, fast: boolean, now: number): BotClocks {
  if (fast === clocks.fast) return clocks;
  const factor = fast ? PACE.fast : 1 / PACE.fast;
  const rescale = (at: number) => (at <= now ? at : now + (at - now) * factor);
  const next: Record<number, number> = {};
  for (const [id, at] of Object.entries(clocks.next)) next[Number(id)] = rescale(at);
  return { ...clocks, next, holdUntil: rescale(clocks.holdUntil), fast };
}

/** What the runner needs from the game. The hook in useForberedelse implements it. */
export type BotRunnerHost = {
  /** Bots that are not Klar while the round lasts; empty once it has ended. */
  waiting(): number[];
  /** True while a finger is on the screen or the first-lay sheet is open (F-5). */
  blocked(): boolean;
  /** Make one move for this bot, now. */
  act(bot: number): { laidOnHuman: boolean; woke: number[] };
};

export type BotRunner = {
  /** Plan again after anything changed: a human move, a pointer up, a closed sheet. */
  poke(): void;
  /** These bots take a full think before acting again (a lift, or the human's Klar). */
  wake(bots: number[]): void;
  setFast(fast: boolean): void;
  stop(): void;
};

/** One timer for every bot, so two bot actions never coincide. */
export function startBotRunner(
  host: BotRunnerHost,
  botIds: number[],
  options: { rand: () => number; fast: boolean },
): BotRunner {
  const { rand } = options;
  let clocks = startClocks(botIds, Date.now(), rand, options.fast);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const clear = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const schedule = () => {
    clear();
    if (stopped) return;
    const due = nextDue(clocks, host.waiting());
    if (!due) return;
    timer = setTimeout(tick, Math.max(0, due.at - Date.now()));
  };

  function tick() {
    timer = null;
    if (stopped) return;
    const due = nextDue(clocks, host.waiting());
    if (!due) return;
    const now = Date.now();
    if (due.at > now) {
      schedule();
      return;
    }
    if (host.blocked()) {
      clocks = deferBot(clocks, due.bot, now);
      schedule();
      return;
    }
    const { laidOnHuman, woke } = host.act(due.bot);
    const after = Date.now();
    clocks = afterBotAction(clocks, due.bot, after, rand, laidOnHuman);
    for (const bot of woke) clocks = wakeBot(clocks, bot, after, rand);
    schedule();
  }

  schedule();

  return {
    poke: schedule,
    wake(bots) {
      const now = Date.now();
      for (const bot of bots) clocks = wakeBot(clocks, bot, now, rand);
      schedule();
    },
    setFast(fast) {
      clocks = setFast(clocks, fast, Date.now());
      schedule();
    },
    stop() {
      stopped = true;
      clear();
    },
  };
}
