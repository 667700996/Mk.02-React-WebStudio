/**
 * # What a visitor's GLSL can do besides
 *
 * The grammar of expressions is shared by every front end of this compiler, and it knows what the site's own shaders need. Here is the
 * rest: matrices of any shape, whole numbers that are divided, parts picked by a number that only the run knows, and the other built-in
 * functions. Each becomes one operation that carries its own way of being computed, so the engines need to know nothing of it.
 *
 * Where a name means something that one pixel by itself cannot have, such as a picture or a neighbour, this says so, and says what to
 * write in its place.
 */

import type { Scope, Wider } from './expressions.ts';
import { operate } from './interpret.ts';
import { describeType, matrix, rowsOf, sameType, type, type Expr, type Func, type Operator, type Scalar, type Span, type Type, type Variable, type WiderExpr } from './ir.ts';
import { LIBRARY, times, type Values } from './library.ts';

const SIDES = [2, 3, 4] as const;
const TYPES: Record<string, Type> = {
  float: type('f32'), int: type('i32'), uint: type('u32'), bool: type('bool'),
  ...Object.fromEntries(([['vec', 'f32'], ['ivec', 'i32'], ['uvec', 'u32'], ['bvec', 'bool']] as const).flatMap(([name, scalar]) => SIDES.map((size) => [name + size, type(scalar, size)]))),
  ...Object.fromEntries(SIDES.flatMap((columns) => [[`mat${columns}`, matrix(columns, columns)], ...SIDES.map((rows) => [`mat${columns}x${rows}`, matrix(columns, rows)])])),
};
export const typeNamed: Scope['typeNamed'] = (name) => (Object.hasOwn(TYPES, name) ? TYPES[name] : undefined);

export const NO_PICTURE = 'there is no picture here. Compute a colour in its place, as with fract, sin or mix';

/** Functions that ask about more than one pixel, or about a picture. */
const ELSEWHERE = new Map([
  ...['dFdx', 'dFdy', 'fwidth'].map((name) => [name, 'compares a pixel with its neighbours, and one pixel is followed here'] as const),
  ...['texture', 'texelFetch', 'textureLod', 'textureSize', 'texture2D'].map((name) => [name, `reads a picture, and ${NO_PICTURE}`] as const),
]);

/** Converts without a change of size. */
const cut = (expr: Expr, scalar: Scalar): Expr => (expr.type.scalar === scalar ? expr : { start: expr.start, end: expr.end, op: 'convert', of: expr, type: { ...expr.type, scalar } });

const library = (name: string, args: Expr[], gives: Type, each: boolean, run: (...args: Values[]) => number[], { start, end }: Span): Expr =>
  ({ start, end, op: 'library', name, args, each, run, type: gives }) satisfies WiderExpr as unknown as Expr;

/** Something done to two numbers, for operands of which one may be a number and the other have many. */
const broad = (compute: (x: number, y: number) => number) => (x: Values, y: Values) =>
  (x.length > y.length ? x : y).map((_, i) => compute(x[x.length > 1 ? i : 0], y[y.length > 1 ? i : 0]));

/** `modf(x, whole)`: gives the fraction, and hands back what stands before the point. */
function modf(of: Type, { start, end }: Span): Func {
  const [x, whole] = (['x', 'whole'] as const).map((name): Variable => ({ name, type: of, space: 'local', offset: 0, constant: false, ...(name === 'whole' && { handed: 'out' }) }));
  const read = (variable: Variable): Expr => ({ start, end, op: 'read', variable, type: of });
  const cutOff = library('trunc', [read(x)], of, true, LIBRARY.trunc[0].run, { start, end });
  return {
    start, end, name: 'modf', params: [x, whole], returns: of, native: true,
    body: [
      { start, end, op: 'set', variable: whole, indices: null, value: cutOff },
      { start, end, op: 'return', value: { start, end, op: 'binary', operator: '-', left: read(x), right: read(whole), type: of } },
    ],
  };
}

type Settings = {
  fail(message: string, at: number): never;
  constantOf(expr: Expr): Values | null;
  /** The name of what the shader gives out, once it is declared. */
  output(): string | undefined;
  /** Told of every function that is made for a call. */
  made(func: Func): void;
};

export function createWider({ fail, constantOf, output, made }: Settings): Wider {
  const wider: Wider = {
    names: new Set([...Object.keys(LIBRARY), ...ELSEWHERE.keys(), 'modf']),

    instead(name) {
      if (/^iChannel\d$/.test(name)) return `${name} stands for a picture, and ${NO_PICTURE}`;
      if (!/^gl_Frag(?:Color|Data)$/.test(name)) return null;
      const given = output();
      return `${name} is the word of an older GLSL. ${given ? `Set ${given}` : 'Write out vec4 colour; above main, and set colour'} in its place`;
    },

    construct(target, args, span) {
      const [first] = args;
      if (args.length !== 1 || !first) return null;
      const [columns, rows] = [first.type.columns, rowsOf(first.type)];
      if (target.columns && sameType(target, first.type)) return first;
      if (target.columns && (columns || first.type.size === 1)) {
        // A number stands all along the diagonal. Of another matrix stays what both have, and the rest is as in the one that changes nothing.
        const given = columns ? first : (wider.construct(type('f32'), args, span) ?? cut(first, 'f32'));
        const place = Array.from({ length: target.size }, (_, i) => [Math.floor(i / rowsOf(target)), i % rowsOf(target)] as const);
        return library('mat', [given], target, false, (v) => place.map(([column, row]) => (columns && column < columns && row < rows ? v[column * rows + row] : column !== row ? 0 : columns ? 1 : v[0])), span);
      }
      if (target.scalar === 'bool' && first.type.scalar !== 'bool' && first.type.size === target.size) return library('bool', args, target, true, (v) => v.map((x) => (x === 0 ? 0 : 1)), span);
      // A longer vector is cut to size, and a matrix is laid out column after column.
      if (!target.columns && (columns ? first.type.size >= target.size : first.type.size > target.size)) {
        return { ...span, op: 'swizzle', of: cut(first, target.scalar), indices: Array.from({ length: target.size }, (_, i) => i), type: target };
      }
      return null;
    },

    call(name, args, span) {
      const why = ELSEWHERE.get(name);
      if (why) return fail(`${name} ${why}`, span.start);
      const forms = Object.hasOwn(LIBRARY, name) ? LIBRARY[name] : [];
      const types = args.map((arg) => arg.type);
      for (const form of forms) {
        const gives = form.gives(types);
        if (gives) return library(name, args, gives, form.each, form.run, span);
      }
      // Some have forms among the site's own, too: `abs`, `min` and `max` of floats.
      if (!forms.length || /^(abs|min|max)$/.test(name)) return null;
      return fail(`${name} does not take (${types.map(describeType).join(', ')})`, span.start);
    },

    native(name, [x], span) {
      if (name !== 'modf' || !x || x.type.scalar !== 'f32' || x.type.columns) return undefined;
      const func = modf(x.type, span);
      made(func);
      return [func];
    },

    operate(operator, left, right, span) {
      const [a, b] = [left.type, right.type];
      const numbers = a.scalar === b.scalar && a.scalar !== 'bool';
      if (a.columns || b.columns) {
        const one = a.size === 1 || b.size === 1;
        if (numbers && a.scalar === 'f32' && /^[-+*/]$/.test(operator) && (one || (operator !== '*' && sameType(a, b)))) {
          return library(operator, [left, right], a.columns ? a : b, false, broad((x, y) => operate(operator as Operator, x, y, 'f32')), span);
        }
        const meet = a.columns ?? a.size;
        if (numbers && operator === '*' && !one && meet === rowsOf(b)) {
          const gives = !a.columns ? type('f32', b.columns) : !b.columns ? type('f32', rowsOf(a)) : matrix(b.columns, rowsOf(a));
          return library('×', [left, right], gives, false, (x, y) => times(x, y, meet), span);
        }
        if (!/^[=!]=$/.test(operator) || !sameType(a, b)) return fail(`${describeType(a)} ${operator} ${describeType(b)} has no meaning`, left.start);
      }
      if ((operator === '/' || operator === '%') && a.scalar !== 'f32' && numbers && (a.size === b.size || a.size === 1 || b.size === 1)) {
        const compute = (x: number, y: number) => (y ? (operator === '/' ? Math.trunc(x / y) : x % y) + 0 : 0);
        return library(operator, [left, right], a.size >= b.size ? a : b, true, broad(compute), span);
      }
      if (operator === '%') return fail(`% is for whole numbers. Use mod for ${describeType(a)}`, left.start);
      if ((operator === '==' || operator === '!=') && sameType(a, b) && (a.size > 1 || a.scalar === 'bool')) {
        return library(operator, [left, right], type('bool'), false, (x, y) => [x.every((v, i) => v === y[i]) === (operator === '==') ? 1 : 0], span);
      }
      return null;
    },

    turn(operator, of, span) {
      const { scalar } = of.type;
      if (operator === '~') return /^[iu]32$/.test(scalar) ? library('~', [of], of.type, true, (v) => v.map((x) => (scalar === 'u32' ? ~x >>> 0 : ~x)), span) : fail('~ is for whole numbers', span.start);
      return scalar === 'u32' ? library('-', [of], of.type, true, (v) => v.map((x) => -x >>> 0), span) : null;
    },

    replace(target, value) {
      const picked = target as Expr | WiderExpr;
      if (picked.op !== 'library' || picked.name !== '[]') return null;
      const [of] = picked.args;
      const width = target.type.size;
      const count = of.type.size / width;
      const next = library('[] =', [...picked.args, value], of.type, false, (v, [i], [...part]) => { const from = Math.min(Math.max(i, 0), count - 1) * width; return v.map((x, k) => part[k - from] ?? x); }, value);
      return wider.replace(of, next) ?? { target: of, value: next };
    },

    pick(of, index, span) {
      if (index.type.size !== 1 || !/^[iu]32$/.test(index.type.scalar)) fail('An index is one whole number', index.start);
      const { size, columns, scalar } = of.type;
      if (size === 1) fail(`${describeType(of.type)} has no parts`, of.start);
      const [count, width] = columns ? [columns, size / columns] : [size, 1];
      const at = constantOf(index)?.[0];
      if (at === undefined) return library('[]', [of, index], type(scalar, width), false, (v, [i]) => v.slice(Math.min(Math.max(i, 0), count - 1) * width).slice(0, width), span);
      if (at < 0 || at >= count) fail(`${describeType(of.type)} has ${count} parts, counted from 0`, index.start);
      return { ...span, op: 'swizzle', of, indices: Array.from({ length: width }, (_, i) => at * width + i), type: type(scalar, width) };
    },
  };
  return wider;
}
