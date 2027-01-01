/**
 * # Rounding
 *
 * A GPU rounds every result to 32 bits, and so does the interpreter. To see what that costs, a shader can be interpreted a second time
 * without it, in the 64 bits of ordinary JavaScript numbers.
 */

let narrow = true;

/** What an engine does to every result. */
export const rounded = (x: number) => (narrow ? Math.fround(x) : x);

/** The same for a function that is written for 32 bits, and has another form without them. */
export const roundedBy = (near: (x: number) => number, exact: (x: number) => number) => (x: number) => (narrow ? near(x) : exact(x));
export const whole = () => !narrow;

/** Runs something with the numbers as they come. */
export function unrounded<T>(run: () => T): T {
  narrow = false;
  try {
    return run();
  } finally {
    narrow = true;
  }
}
