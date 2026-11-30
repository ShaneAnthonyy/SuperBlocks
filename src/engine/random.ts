let seedCounter = 0;

/**
 * Generates a fresh 32-bit unsigned seed that varies even if called
 * multiple times within the same millisecond.
 */
export function createSeed(): number {
  seedCounter = (seedCounter + 1) >>> 0;
  let entropy = ((Date.now() ^ (Math.random() * 0xffffffff)) + seedCounter * 0x9e3779b9) >>> 0;

  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    entropy = (entropy ^ buf[0]) >>> 0;
  }

  return entropy || 1;
}

export interface SeededRng {
  readonly seed: number;
  /** Returns float in [0, 1) */
  next: () => number;
  /** Returns integer in [min, max] inclusive */
  nextInt: (min: number, max: number) => number;
  /** Picks one random element from a non-empty array */
  pick: <T>(items: readonly T[]) => T;
  /** Picks one element proportional to non-negative weights */
  pickWeighted: <T>(items: readonly T[], weights: readonly number[]) => T;
  /** Returns a new Fisher-Yates shuffled copy */
  shuffle: <T>(items: readonly T[]) => T[];
  /** Samples `count` distinct elements without replacement */
  sample: <T>(items: readonly T[], count: number) => T[];
}

/**
 * Deterministic Mulberry32 PRNG for reproducible puzzle generation.
 */
export function createRng(seed: number): SeededRng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (min: number, max: number): number => {
    if (max <= min) return min;
    return min + Math.floor(next() * (max - min + 1));
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty array');
    }
    return items[Math.floor(next() * items.length)];
  };

  const pickWeighted = <T>(items: readonly T[], weights: readonly number[]): T => {
    if (items.length === 0 || items.length !== weights.length) {
      throw new Error('Items and weights must be non-empty arrays of the same length');
    }
    let total = 0;
    for (const w of weights) {
      total += Math.max(0, w);
    }
    if (total <= 0) {
      return pick(items);
    }
    let roll = next() * total;
    for (let i = 0; i < items.length; i++) {
      roll -= Math.max(0, weights[i]);
      if (roll <= 0) {
        return items[i];
      }
    }
    return items[items.length - 1];
  };

  const shuffle = <T>(items: readonly T[]): T[] => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const tmp = result[i];
      result[i] = result[j];
      result[j] = tmp;
    }
    return result;
  };

  const sample = <T>(items: readonly T[], count: number): T[] => {
    if (count >= items.length) {
      return shuffle(items);
    }
    return shuffle(items).slice(0, Math.max(0, count));
  };

  return {
    seed: seed >>> 0,
    next,
    nextInt,
    pick,
    pickWeighted,
    shuffle,
    sample,
  };
}
