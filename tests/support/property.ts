/**
 * A minimal property-based testing harness: seeded generators, many random cases,
 * and a failure message that carries everything needed to replay the case exactly.
 *
 *     PROPERTY_SEED=1234 npm test     # replay a reported failure
 *     PROPERTY_RUNS=5000 npm test     # search harder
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

export type Random = ReturnType<typeof mulberry32>;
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

const envNumber = (name: string) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : undefined;
};

/**
 * Checks `property` against `runs` generated cases. The property either returns
 * false or throws to fail; the error names the seed and the offending input.
 */
export function forAll<T>(generator: Gen<T>, property: (value: T) => boolean | void, { runs = 200, seed = 0x5eed } = {}) {
  const baseSeed = envNumber('PROPERTY_SEED') ?? seed;
  const count = envNumber('PROPERTY_RUNS') ?? runs;
  const random = mulberry32(baseSeed);

  for (let run = 0; run < count; run++) {
    const value = generator(random);
    let failure: unknown = null;
    try {
      if (property(value) === false) failure = new Error('property returned false');
    } catch (error) {
      failure = error;
    }
    if (failure) {
      const detail = failure instanceof Error ? failure.message : String(failure);
      throw new Error(
        `Property failed on run ${run + 1}/${count} (PROPERTY_SEED=${baseSeed}).\n` +
          `Input: ${JSON.stringify(value)}\n${detail}`,
      );
    }
  }
}
