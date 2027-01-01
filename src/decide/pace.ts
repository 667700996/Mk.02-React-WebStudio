/**
 * # How fast to think
 *
 * At first one contradiction at a time, slowly enough that an eye can follow, and then more and more at once. How many fit into one
 * portion is not guessed but learned from how long the last one took, so a word from the page never waits for long, on whatever machine
 * this runs.
 */

export type Pace = 'rising' | 'full' | 'paused';

/** Milliseconds between two contradictions at the beginning, and between two portions later on. */
const SLOW = 640;
const QUICK = 40;
const QUICKER = 0.9;
const MORE = 1.16;

export function createPacer() {
  let most = 1;
  let wait = SLOW;
  return {
    /** Contradictions in the next portion. */
    portion: () => Math.round(most),
    /** Takes in how many milliseconds a portion took, and answers how many to wait before the next. */
    took(spent: number, pace: Pace): number {
      if (spent > 1.5 * QUICK) most = Math.max(1, most / 2);
      else most *= pace === 'full' ? 2 : MORE;
      if (pace === 'full') return 0;
      wait = Math.max(QUICK, wait * QUICKER);
      return wait;
    },
  };
}
