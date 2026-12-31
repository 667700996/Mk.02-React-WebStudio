/**
 * # The rest of GLSL's functions
 *
 * The site's own shaders get by with fifteen built-in functions, and four engines know them. A shader
 * that somebody else wrote uses the others, too. They are known to the interpreter only, so each is
 * written once, here: what it takes, what it gives and how it is computed in 32 bits.
 *
 * Languages leave a GPU some freedom in all of these. What it makes of that is measured on the page:
 * the pixel's colour from here stands beside the one from the GPU.
 */

import { sameType, type, type Type } from './ir.ts';
import { rounded as f32 } from './rounding.ts';

export type Values = readonly number[];

export type Known = {
  /** What it gives for arguments of these types, or null if it does not take them. */
  gives(types: Type[]): Type | null;
  /** Each component of the result rests on the same component of every argument. */
  each: boolean;
  run(...args: Values[]): number[];
};

const FLOAT = type('f32');

const dot = (a: Values, b: Values) => a.slice(1).reduce((sum, v, i) => f32(sum + f32(v * b[i + 1])), f32(a[0] * b[0]));
const length = (a: Values) => f32(Math.sqrt(dot(a, a)));
const scaled = (a: Values, by: number) => a.map((v) => f32(v * by));

/** One component at a time. A number may stand for a whole vector where `broad` says so. */
function each(takes: number, compute: (...parts: number[]) => number, broad: readonly number[] = [], scalar: Type['scalar'] = 'f32'): Known {
  return {
    each: true,
    gives(types) {
      const [first] = types;
      const fits = types.length === takes && types.every((one, i) => one.scalar === scalar && !one.columns && (one.size === first.size || (one.size === 1 && broad.includes(i))));
      return fits ? first : null;
    },
    run: (...args) => args[0].map((_, i) => compute(...args.map((arg) => arg[arg.length === 1 ? 0 : i]))),
  };
}

/** Vectors of floats, all of one size. */
const vectors = (takes: number, run: Known['run'], gives: (first: Type) => Type = (first) => first, size = 0): Known => ({
  each: false,
  gives: (types) => (types.length === takes && types.every((one) => one.scalar === 'f32' && !one.columns && sameType(one, types[0]) && (!size || one.size === size)) ? gives(types[0]) : null),
  run,
});

/** A question to each number. */
const test = (ask: (x: number) => boolean): Known => ({
  each: true,
  gives: ([one, ...more]) => (!more.length && one?.scalar === 'f32' && !one.columns ? type('bool', one.size) : null),
  run: (a) => a.map((v) => (ask(v) ? 1 : 0)),
});

/** The same 32 bits, taken for another kind of number. */
const bits = (from: 'f32' | 'i32' | 'u32', to: 'f32' | 'i32' | 'u32'): Known => {
  const [room, seen] = [new ArrayBuffer(4), { f32: Float32Array, i32: Int32Array, u32: Uint32Array }];
  const [write, read] = [new seen[from](room), new seen[to](room)];
  return {
    each: true,
    gives: ([one, ...more]) => (!more.length && one?.scalar === from && !one.columns ? type(to, one.size) : null),
    run: (a) => a.map((v) => { write[0] = v; return read[0]; }),
  };
};

/** A matrix without one column and one row. */
const without = (m: Values, n: number, column: number, row: number) => m.filter((_, i) => i % n !== row && Math.floor(i / n) !== column);
const determinant = (m: Values): number => {
  const n = Math.sqrt(m.length);
  return n === 1 ? m[0] : m.slice(0, n).reduce((sum, v, row) => sum + (row % 2 ? -v : v) * determinant(without(m, n, 0, row)), 0);
};

const whole = (compute: (...parts: number[]) => number, takes: number, broad: number[] = []) => (['i32', 'u32'] as const).map((scalar) => each(takes, compute, broad, scalar));

/** Under each name, every form of it; the first that takes the arguments is the one. */
export const LIBRARY: Readonly<Record<string, readonly Known[]>> = {
  tan: [each(1, (x) => f32(Math.tan(x)))],
  asin: [each(1, (x) => f32(Math.asin(x)))],
  acos: [each(1, (x) => f32(Math.acos(x)))],
  atan: [each(1, (x) => f32(Math.atan(x))), each(2, (y, x) => f32(Math.atan2(y, x)))],
  sinh: [each(1, (x) => f32(Math.sinh(x)))],
  cosh: [each(1, (x) => f32(Math.cosh(x)))],
  tanh: [each(1, (x) => f32(Math.tanh(x)))],
  exp2: [each(1, (x) => f32(2 ** x))],
  log: [each(1, (x) => f32(Math.log(x)))],
  log2: [each(1, (x) => f32(Math.log2(x)))],
  pow: [each(2, (x, y) => (x < 0 ? NaN : f32(x ** y)))],
  inversesqrt: [each(1, (x) => f32(1 / Math.sqrt(x)))],
  sign: [each(1, Math.sign), ...whole(Math.sign, 1)],
  ceil: [each(1, Math.ceil)],
  trunc: [each(1, Math.trunc)],
  // The language leaves open where halves go. Apple’s GPU takes them away from 0, as here, and SwiftShader to the even side.
  round: [each(1, (x) => Math.sign(x) * Math.floor(Math.abs(x) + 0.5))],
  roundEven: [each(1, (x) => { const low = Math.floor(x); return x - low === 0.5 ? low + (low % 2 ? 1 : 0) : Math.floor(x + 0.5); })],
  asinh: [each(1, (x) => f32(Math.asinh(x)))],
  acosh: [each(1, (x) => f32(Math.acosh(x)))],
  atanh: [each(1, (x) => f32(Math.atanh(x)))],
  isnan: [test((x) => Number.isNaN(x))],
  isinf: [test((x) => Math.abs(x) === Infinity)],
  not: [{ each: true, gives: ([one, ...more]) => (!more.length && one?.scalar === 'bool' && one.size > 1 ? one : null), run: (a) => a.map((v) => (v ? 0 : 1)) }],
  floatBitsToInt: [bits('f32', 'i32')],
  floatBitsToUint: [bits('f32', 'u32')],
  intBitsToFloat: [bits('i32', 'f32')],
  uintBitsToFloat: [bits('u32', 'f32')],
  radians: [each(1, (x) => f32(x * f32(Math.PI / 180)))],
  degrees: [each(1, (x) => f32(x * f32(180 / Math.PI)))],
  mod: [each(2, (x, y) => f32(x - f32(y * Math.floor(f32(x / y)))), [1])],
  clamp: [each(3, (x, low, high) => Math.min(Math.max(x, low), high), [1, 2]), ...whole((x, low, high) => Math.min(Math.max(x, low), high), 3, [1, 2])],
  abs: whole(Math.abs, 1),
  min: whole(Math.min, 2, [1]),
  max: whole(Math.max, 2, [1]),
  normalize: [vectors(1, (a) => scaled(a, f32(1 / length(a))))],
  distance: [vectors(2, (a, b) => [length(a.map((v, i) => f32(v - b[i])))], () => FLOAT)],
  reflect: [vectors(2, (a, normal) => { const twice = f32(2 * dot(normal, a)); return a.map((v, i) => f32(v - f32(twice * normal[i]))); })],
  cross: [vectors(2, ([a, b, c], [x, y, z]) => [f32(f32(b * z) - f32(c * y)), f32(f32(c * x) - f32(a * z)), f32(f32(a * y) - f32(b * x))], undefined, 3)],
  refract: [{
    each: false,
    gives: ([a, b, c, ...more]) => (!more.length && a && b && c && a.scalar === 'f32' && sameType(a, b) && sameType(c, FLOAT) ? a : null),
    run(a, normal, [ratio]) {
      const along = dot(normal, a);
      const left = f32(1 - f32(f32(ratio * ratio) * f32(1 - f32(along * along))));
      const turn = f32(f32(ratio * along) + f32(Math.sqrt(left)));
      return a.map((v, i) => (left < 0 ? 0 : f32(f32(ratio * v) - f32(turn * normal[i]))));
    },
  }],
  faceforward: [vectors(3, (a, seen, normal) => (dot(normal, seen) < 0 ? [...a] : a.map((v) => -v)))],
  matrixCompMult: [{ each: true, gives: ([a, b, ...more]) => (!more.length && a?.columns && b && sameType(a, b) ? a : null), run: (a, b) => a.map((v, i) => f32(v * b[i])) }],
  outerProduct: [{
    each: false,
    gives: ([a, b, ...more]) => (!more.length && a?.scalar === 'f32' && a.size > 1 && !a.columns && b && sameType(a, b) ? { ...type('f32', a.size ** 2), columns: a.size } : null),
    run: (a, b) => b.flatMap((y) => a.map((x) => f32(x * y))),
  }],
  determinant: [{ each: false, gives: ([a, ...more]) => (!more.length && a?.columns ? FLOAT : null), run: (m) => [f32(determinant(m))] }],
  inverse: [{
    each: false,
    gives: ([a, ...more]) => (!more.length && a?.columns ? a : null),
    run(m) {
      const n = Math.sqrt(m.length);
      const whole = determinant(m);
      // Each number is what is left of the matrix without the other's row and column, by the whole.
      return m.map((_, i) => { const [row, column] = [i % n, Math.floor(i / n)]; return f32(((row + column) % 2 ? -1 : 1) * determinant(without(m, n, row, column)) / whole); });
    },
  }],
  transpose: [{
    each: false,
    gives: (types) => (types.length === 1 && types[0].columns ? types[0] : null),
    run: (m) => { const n = Math.sqrt(m.length); return m.map((_, i) => m[(i % n) * n + Math.floor(i / n)]); },
  }],
  all: [{
    each: false,
    gives: (types) => (types.length === 1 && types[0].scalar === 'bool' ? type('bool') : null),
    run: (a) => [a.every(Boolean) ? 1 : 0],
  }],
};

/** A matrix times a matrix or a column, a row times a matrix. Columns lie one after the other. */
export function times(a: Values, b: Values, n: number, row: boolean): number[] {
  // Each number is a row of the one times a column of the other.
  const [first, step] = row ? [() => 0, 1] : [(i: number) => i % n, n];
  const to = Array<number>(b.length / (row ? n : 1));
  for (let i = 0; i < to.length; i++) {
    const [from, column] = [first(i), row ? i * n : i - (i % n)];
    let sum = f32(a[from] * b[column]);
    for (let k = 1; k < n; k++) sum = f32(sum + f32(a[from + k * step] * b[column + k]));
    to[i] = sum;
  }
  return to;
}
