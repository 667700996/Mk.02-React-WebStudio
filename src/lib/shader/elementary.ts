/**
 * # Elementary functions
 *
 * e to a power, the sine and the cosine, from nothing but +, × and floor. JavaScript has them, but
 * leaves the last digits to each browser, and each GPU has its own. Written out, every step is a
 * rounding that IEEE 754 settles, so the interpreter, WebAssembly and a shader made of whole numbers
 * (`exact.ts`) can all come to the same bits. The power is within two units in the
 * last place of the true value, a sine or cosine within 1.2 × 10⁻⁷ for angles below a few thousand.
 */

const f32 = Math.fround;

const view = new DataView(new ArrayBuffer(4));
/** The 32 bits of a float, as a whole number. */
export const bitsOf = (value: number) => (view.setFloat32(0, value), view.getUint32(0));

const taylor = (factorials: number[]) => factorials.map((factorial) => f32(1 / factorial));

/** ln 2 and π ÷ 2 come in parts. The first ones are short, so that a whole number times them is not rounded. */
export const EXP = {
  low: -104, high: 89, perStep: f32(Math.LOG2E),
  steps: [0.693145751953125, 1.42860677e-6].map((part) => f32(-part)),
  terms: taylor([5040, 720, 120, 24, 6, 2, 1, 1]),
};
export const TURN = {
  perStep: f32(2 / Math.PI),
  steps: [1.5703125, 4.837512969970703e-4, 7.549790126404332e-8].map((part) => f32(-part)),
  sine: taylor([362880, -5040, 120, -6]),
  cosine: taylor([40320, -720, 24, -2]),
};

const nearest = (x: number, perStep: number) => Math.floor(f32(f32(x * perStep) + 0.5));
/** What is left of x after so many steps. */
const rest = (x: number, count: number, steps: readonly number[]) => steps.reduce((left, step) => f32(left + f32(count * step)), x);
const polynomial = (x: number, terms: readonly number[]) => terms.reduce((sum, term) => f32(f32(sum * x) + term));

export function exp(x: number): number {
  const within = Math.min(Math.max(x, EXP.low), EXP.high);
  const count = nearest(within, EXP.perStep);
  return f32(polynomial(rest(within, count, EXP.steps), EXP.terms) * 2 ** count);
}

/** The sine, so many quarter turns further on. */
function turned(x: number, quarters: number): number {
  const count = nearest(x, TURN.perStep);
  const r = rest(x, count, TURN.steps);
  const square = f32(r * r);
  const quarter = (((count % 4) + 4) % 4) + quarters;
  const value = quarter % 2
    ? f32(f32(polynomial(square, TURN.cosine) * square) + 1)
    : f32(f32(f32(polynomial(square, TURN.sine) * square) * r) + r);
  // An angle too large to be divided well still has a sine.
  return Math.min(Math.max(quarter % 4 >= 2 ? -value : value, -1), 1);
}

export const sin = (x: number) => turned(x, 0);
export const cos = (x: number) => turned(x, 1);
