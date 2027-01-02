/**
 * Runs a property from `src/lib/property.ts` as part of a test, with a failure message that
 * carries everything needed to replay the case exactly, and the simplest case that fails too.
 *
 *     PROPERTY_SEED=1234 npm test     # replay a reported failure
 *     PROPERTY_RUNS=5000 npm test     # search harder
 *     PROPERTY_SHRINK=0 npm test      # tell of the first failure, and look for no simpler one
 */
import { failureOf, mulberry32, recorded, shrink, type Gen } from '../../src/lib/property.ts';

export { gen, mulberry32, type Gen, type Random } from '../../src/lib/property.ts';

const envNumber = (name: string) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : undefined;
};

/**
 * Checks `property` against `runs` generated cases. The property either returns false or throws to fail; the error names the seed and the
 * offending input.
 */
export function forAll<T>(generator: Gen<T>, property: (value: T) => boolean | void, { runs = 200, seed = 0x5eed } = {}) {
  const baseSeed = envNumber('PROPERTY_SEED') ?? seed;
  const count = envNumber('PROPERTY_RUNS') ?? runs;
  const { random, draws } = recorded(mulberry32(baseSeed));

  for (let run = 0; run < count; run++) {
    draws.length = 0;
    const value = generator(random);
    const failure = failureOf(property, value);
    if (!failure) continue;
    const { value: simplest, tried } = shrink(generator, (candidate) => failureOf(property, candidate) !== null, draws, process.env.PROPERTY_SHRINK === '0' ? 0 : 500);
    throw new Error(
      `Property failed on run ${run + 1}/${count} (PROPERTY_SEED=${baseSeed}).\n` +
        `Input: ${JSON.stringify(value)}\n${failure.message}\n` +
        (tried ? `Simplest that fails, of ${tried} tried: ${JSON.stringify(simplest)}\n${failureOf(property, simplest)?.message ?? 'It passed this time: the property depends on more than its input.'}` : ''),
    );
  }
}
