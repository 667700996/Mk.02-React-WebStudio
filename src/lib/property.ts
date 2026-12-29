/**
 * # Property testing
 *
 * Seeded generators, many random cases, and a failure cut down to its simplest form. The tests run
 * on it, and so does the page that dares its visitors to break a shader.
 *
 * Shrinking works on the random numbers a case was made from, never on the case itself: some are
 * left out, some are made smaller, and the generator builds the case anew. So it needs no rules
 * for each type, and whatever it arrives at is a case the generator could have made.
 */

/** mulberry32 — a tiny, fast, well-distributed 32-bit PRNG. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Random = () => number;
export type Gen<T> = (random: Random) => T;

export const gen = {
  float: (min: number, max: number): Gen<number> => (r) => min + (max - min) * r(),
  /** Log-uniform: equal probability per order of magnitude. */
  logFloat: (min: number, max: number): Gen<number> => (r) => Math.exp(Math.log(min) + (Math.log(max) - Math.log(min)) * r()),
  int: (min: number, max: number): Gen<number> => (r) => Math.floor(min + (max - min + 1) * r()),
  pick: <T>(items: readonly T[]): Gen<T> => (r) => items[Math.floor(r() * items.length)],
  array: <T>(item: Gen<T>, min: number, max: number): Gen<T[]> => (r) =>
    Array.from({ length: Math.floor(min + (max - min + 1) * r()) }, () => item(r)),
  record: <T extends Record<string, unknown>>(shape: { [K in keyof T]: Gen<T[K]> }): Gen<T> => (r) =>
    Object.fromEntries(Object.entries(shape).map(([key, g]) => [key, (g as Gen<unknown>)(r)])) as T,
};

/** Why a case fails, or null when it does not. A property fails by returning false or by throwing. */
export function failureOf<T>(property: (value: T) => boolean | void, value: T): Error | null {
  try {
    return property(value) === false ? new Error('property returned false') : null;
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

/** Remembers what a random source gave out. */
export function recorded(random: Random): { random: Random; draws: number[] } {
  const draws: number[] = [];
  return { draws, random: () => (draws.push(random()), draws[draws.length - 1]) };
}

/** Gives the same numbers out again, and zeros once they are used up. */
const replayed = (draws: readonly number[]): Random => {
  let next = 0;
  return () => draws[next++] ?? 0;
};

export type Shrunk<T> = { value: T; draws: number[]; /** Cases tried on the way. */ tried: number };

/**
 * Looks for a simpler case that still fails: first without whole runs of draws, then with each
 * draw replaced by zero, or by a rounder and smaller number. Starts over while anything helps.
 */
export function shrink<T>(generator: Gen<T>, fails: (value: T) => boolean, from: readonly number[], budget = 4000): Shrunk<T> {
  let best = [...from];
  let tried = 0;
  const attempt = (draws: number[]) => {
    if (tried >= budget) return false;
    tried += 1;
    if (!fails(generator(replayed(draws)))) return false;
    best = draws;
    return true;
  };

  for (let improved = true; improved && tried < budget;) {
    improved = false;
    for (let size = best.length >> 1; size >= 1; size >>= 1) {
      for (let at = best.length - size; at >= 0; at -= size) {
        if (attempt([...best.slice(0, at), ...best.slice(at + size)])) improved = true;
      }
    }
    for (let at = 0; at < best.length; at++) {
      const value = best[at];
      const simpler = [0, 0.5, ...[1, 2, 3, 4, 6, 8].map((digits) => Math.floor(value * 10 ** digits) / 10 ** digits), value / 2];
      for (const candidate of simpler) {
        if (candidate >= value) continue;
        if (attempt(best.with(at, candidate))) {
          improved = true;
          break;
        }
      }
    }
  }
  return { value: generator(replayed(best)), draws: best, tried };
}
