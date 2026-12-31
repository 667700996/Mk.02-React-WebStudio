/**
 * # Somebody else's shader
 *
 * The GLSL front end reads what this site's particles are written in, and no more. This one reads a
 * fragment shader that a visitor brings: with loops, matrices, macros, `?:`, parameters that are
 * handed back, and the rest of the built-in functions. The result goes to the interpreter, which
 * then explains any pixel of it.
 *
 * One rule stands: every loop must say how often it runs at most, so that a page never runs a shader
 * without an end. From that follows the most work that a pixel can be, and there is a limit to it.
 */

import type { Scope, Wider } from './expressions.ts';
import { cast, assignedBy, operate } from './interpret.ts';
import {
  describeType, isComparison, sameType, type,
  type Expr, type Fragment, type Func, type Operator, type Scalar, type Span, type Statement, type Type, type Variable, type WiderExpr, type WiderStatement,
} from './ir.ts';
import { ShaderError } from './lexer.ts';
import { LIBRARY, times, type Values } from './library.ts';
import { preprocess } from './preprocess.ts';
import { RESERVED_GLSL } from './reserved.ts';
import { createFrontend, type Frontend } from './statements.ts';

/** Rounds that a loop may have, and operations that a pixel may cost if every loop runs to its end. */
const MOST_ROUNDS = 1024;
const MOST_WORK = 400_000;
/** A page has to typeset it, and a link may bring anything. */
const MOST_LINES = 1200;
const MOST_TEXT = 40_000;

const TYPES: Record<string, Type> = {
  float: type('f32'), int: type('i32'), uint: type('u32'), bool: type('bool'),
  ...Object.fromEntries(([['vec', 'f32'], ['ivec', 'i32'], ['uvec', 'u32'], ['bvec', 'bool']] as const).flatMap(([name, scalar]) => [2, 3, 4].map((size) => [name + size, type(scalar, size)]))),
  ...Object.fromEntries([2, 3, 4].flatMap((n) => [`mat${n}`, `mat${n}x${n}`].map((name) => [name, { ...type('f32', n * n), columns: n }]))),
};
const PRECISION = /^(?:highp|mediump|lowp)$/;
/** Words that a later GLSL took: names are free to use them in this one. */
const RESERVED: ReadonlySet<string> = new Set([...RESERVED_GLSL].filter((word) => !/^(?:buffer|shared|precise)$/.test(word)));
const typeNamed: Scope['typeNamed'] = (name) => (Object.hasOwn(TYPES, name) ? TYPES[name] : undefined);

/** What the page can tell a shader, under the names in use. Places are in pixels, y up. */
const GIVEN: Array<[names: RegExp, what: Given]> = [
  [/^(?:u_|i|u)?resolution$/i, 'resolution'], [/^(?:u_|i|u)?(?:global)?time$/i, 'time'], [/^(?:u_|i|u)?(?:pointer|mouse)$/i, 'pointer'], [/^(?:u_|i|u)?frame$/i, 'frame'],
];
export type Given = 'resolution' | 'time' | 'pointer' | 'frame';
export const givenBy = (name: string) => GIVEN.find(([names]) => names.test(name))?.[1];

/** Shadertoy's shaders use these without a word. */
const TOY = [['iResolution', type('f32', 3)], ['iTime', type('f32')], ['iMouse', type('f32', 4)], ['iFrame', type('i32')]] as const;

/** Functions that ask about more than one pixel, or about a picture. */
const ELSEWHERE = new Map([
  ...['dFdx', 'dFdy', 'fwidth'].map((name) => [name, 'compares a pixel with its neighbours, and one pixel is followed here'] as const),
  ...['texture', 'texelFetch', 'textureLod', 'textureSize', 'texture2D'].map((name) => [name, 'reads a picture, and there is none here'] as const),
]);

/** Operations in a part of the tree, with every loop run to its end and every call written out. */
function workOf(root: unknown): number {
  const known = new Map<object, number>();
  const visit = (part: unknown): number => {
    if (typeof part !== 'object' || part === null) return 0;
    if (Array.isArray(part)) return part.reduce((sum: number, each) => sum + visit(each), 0);
    const node = part as { op?: string; rounds?: number };
    if (known.has(node)) return known.get(node)!;
    let sum = node.op ? 1 : 0;
    for (const [key, value] of Object.entries(node)) if (!/^(?:variable|type|counter|back|params)$/.test(key)) sum += visit(value);
    if (node.op === 'loop') sum *= node.rounds!;
    known.set(node, sum);
    return sum;
  };
  return visit(root);
}

/** `trusted`: written by this page itself, so it may be as long as it likes. */
export function compileFragment(source: string, trusted = false): Fragment {
  if (!trusted && (source.length > MOST_TEXT || source.split('\n').length > MOST_LINES)) throw new ShaderError(`A shader may have ${MOST_LINES.toLocaleString('en-US')} lines and ${MOST_TEXT.toLocaleString('en-US')} letters here`, source, 0);
  /** The value of each constant that can be known by reading. */
  const settled = new Map<Variable, Values>();
  let loops = 0;

  function constantOf(expr: Expr): Values | null {
    const node = expr as Expr | WiderExpr;
    switch (node.op) {
      case 'const': return node.value;
      case 'read': return settled.get(node.variable) ?? null;
      case 'negate': return constantOf(node.of)?.map((v) => (node.type.scalar === 'f32' ? -v : -v | 0)) ?? null;
      case 'convert': return constantOf(node.of)?.map((v) => cast(v, node.type.scalar, node.of.type.scalar)) ?? null;
      case 'swizzle': { const of = constantOf(node.of); return of && node.indices.map((i) => of[i]); }
      case 'binary': case 'library': {
        const args = (node.op === 'binary' ? [node.left, node.right] : node.args).map(constantOf);
        if (!args.every((arg) => arg !== null)) return null;
        return node.op === 'library' ? node.run(...args) : args[0].map((a, i) => operate(node.operator, a, args[1][i], node.left.type.scalar));
      }
      default: return null;
    }
  }

  const library = (name: string, args: Expr[], gives: Type, each: boolean, run: (...args: Values[]) => number[], span: Span): Expr =>
    ({ ...span, op: 'library', name, args, each, run, type: gives }) satisfies WiderExpr as unknown as Expr;

  const wider: Wider = {
    names: new Set([...Object.keys(LIBRARY), ...ELSEWHERE.keys()]),

    construct(target, args, span) {
      const [first] = args;
      if (args.length !== 1 || !first) return null;
      if (target.columns && sameType(target, first.type)) return first;
      if (target.columns && first.type.size === 1) return library('mat', [wider.construct(type('f32'), args, span) ?? first], target, false, ([v]) => Array.from({ length: target.size }, (_, i) => (i % (target.columns! + 1) ? 0 : v)), span);
      if (target.columns && first.type.columns) {
        // The corner that both have; the rest is as in the matrix that changes nothing.
        const [n, m] = [target.columns, first.type.columns];
        return library('mat', args, target, false, (v) => Array.from({ length: n * n }, (_, i) => { const [row, column] = [i % n, Math.floor(i / n)]; return row < m && column < m ? v[column * m + row] : row === column ? 1 : 0; }), span);
      }
      if (target.scalar === 'bool' && first.type.scalar !== 'bool' && first.type.size === target.size) return library('bool', args, target, true, (v) => v.map((x) => (x === 0 ? 0 : 1)), span);
      // A longer vector is cut to size.
      if (!first.type.columns && first.type.size > target.size) return { ...span, op: 'swizzle', of: cut(first, target.scalar), indices: Array.from({ length: target.size }, (_, i) => i), type: target };
      return null;
    },

    call(name, args, span) {
      const why = ELSEWHERE.get(name);
      if (why) return front.cursor.fail(`${name} ${why}`, span.start);
      const forms = Object.hasOwn(LIBRARY, name) ? LIBRARY[name] : [];
      const types = args.map((arg) => arg.type);
      for (const form of forms) {
        const gives = form.gives(types);
        if (gives) return library(name, args, gives, form.each, form.run, span);
      }
      // Some have forms among the site's own, too: `abs`, `min` and `max` of floats.
      if (!forms.length || /^(abs|min|max)$/.test(name)) return null;
      return front.cursor.fail(`${name} does not take (${types.map(describeType).join(', ')})`, span.start);
    },

    operate(operator, left, right, span) {
      const [a, b] = [left.type, right.type];
      if (a.columns || b.columns) {
        const n = (a.columns ?? b.columns)!;
        const each = (compute: (x: number, y: number) => number) => (x: Values, y: Values) => (x.length > 1 ? x : y).map((_, i) => compute(x[x.length > 1 ? i : 0], y[y.length > 1 ? i : 0]));
        const alike = sameType(a, b) || a.size === 1 || b.size === 1;
        if (a.scalar === 'f32' && b.scalar === 'f32' && alike && /^[-+*/]$/.test(operator) && !(operator === '*' && a.size === b.size)) {
          return library(operator, [left, right], a.columns ? a : b, false, each((x, y) => operate(operator as Operator, x, y, 'f32')), span);
        }
        const inner = (type: Type) => type.columns === n || (!type.columns && type.scalar === 'f32' && type.size === n);
        if (operator === '*' && inner(a) && inner(b)) return library('×', [left, right], !a.columns ? a : b, false, (x, y) => times(x, y, n, !a.columns), span);
        return front.cursor.fail(`${describeType(a)} ${operator} ${describeType(b)} has no meaning`, left.start);
      }
      if ((operator === '/' || operator === '%') && a.scalar !== 'f32' && a.scalar === b.scalar && a.scalar !== 'bool' && (a.size === b.size || a.size === 1 || b.size === 1)) {
        const compute = (x: number, y: number) => (y ? (operator === '/' ? Math.trunc(x / y) : x % y) + 0 : 0);
        return library(operator, [left, right], a.size >= b.size ? a : b, true, (x, y) => (x.length > y.length ? x : y).map((_, i) => compute(x[x.length > 1 ? i : 0], y[y.length > 1 ? i : 0])), span);
      }
      if (operator === '%') return front.cursor.fail(`% is for whole numbers. Use mod for ${describeType(a)}`, left.start);
      if ((operator === '==' || operator === '!=') && sameType(a, b) && (a.size > 1 || a.scalar === 'bool')) {
        return library(operator, [left, right], type('bool'), false, (x, y) => [x.every((v, i) => v === y[i]) === (operator === '==') ? 1 : 0], span);
      }
      return null;
    },

    turn(operator, of, span) {
      const { scalar } = of.type;
      if (operator === '~') return /^[iu]32$/.test(scalar) ? library('~', [of], of.type, true, (v) => v.map((x) => (scalar === 'u32' ? ~x >>> 0 : ~x)), span) : front.cursor.fail('~ is for whole numbers', span.start);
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
      if (index.type.size !== 1 || !/^[iu]32$/.test(index.type.scalar)) front.cursor.fail('An index is one whole number', index.start);
      const { size, columns: n, scalar } = of.type;
      if (size === 1) front.cursor.fail(`${describeType(of.type)} has no parts`, of.start);
      const [count, width] = n ? [n, n] : [size, 1];
      const at = constantOf(index)?.[0];
      if (at === undefined) return library('[]', [of, index], type(scalar, width), false, (v, [i]) => v.slice(Math.min(Math.max(i, 0), count - 1) * width).slice(0, width), span);
      if (at < 0 || at >= count) front.cursor.fail(`${describeType(of.type)} has ${count} parts, counted from 0`, index.start);
      return { ...span, op: 'swizzle', of, indices: Array.from({ length: width }, (_, i) => at * width + i), type: type(scalar, width) };
    },
  };

  /** Converts without a change of size. */
  const cut = (expr: Expr, scalar: Scalar): Expr => (expr.type.scalar === scalar ? expr : { start: expr.start, end: expr.end, op: 'convert', of: expr, type: { ...expr.type, scalar } });

  /** `float a = 1.0, b;` The type has been read. Without a value a variable is there and does nothing yet. */
  function declare({ cursor, define, local, expression, settle }: Frontend, declared: Type, constant: boolean, start: number, close = ';'): Statement[] {
    const made: Statement[] = [];
    do {
      const own = made.length ? cursor.token.start : start;
      const name = cursor.name();
      if (cursor.is('[')) cursor.fail('Arrays are not followed here');
      const variable = local(name, declared, constant);
      if (cursor.accept('=')) {
        const value = settle(expression(), declared.scalar);
        if (!sameType(declared, value.type)) cursor.fail(`${name} is ${describeType(declared)}, its value ${describeType(value.type)}`, value.start);
        const known = constant && constantOf(value);
        if (known) settled.set(variable, known);
        made.push({ start: own, end: cursor.last, op: 'set', variable, indices: null, value });
      } else if (constant) cursor.fail(`${name} is constant and needs a value`);
      define(name, variable);
    } while (cursor.accept(','));
    if (close === ';') cursor.expect(close);
    // All of them end with the line, so that something can be put after it.
    return made.map((each) => ({ ...each, end: cursor.last }));
  }

  /** `i++`, `--i`, `i += 2`: whatever changes a variable. */
  function change(front: Frontend, close: string): Statement {
    const { cursor } = front;
    const step = (text: string) => text === '++' || text === '--';
    const { start, text } = cursor.token;
    const before = step(text) && cursor.next().text;
    if (!before && !(cursor.token.kind === 'name' && step(cursor.after.text))) return front.assignment(close);
    const at = cursor.token;
    const name = cursor.name();
    const sign = before || cursor.next().text;
    const variable = front.scopes.findLast((scope) => scope.has(name))?.get(name);
    if (!variable || 'struct' in variable) return cursor.fail(`Nothing called ${name} is known here`, at.start);
    if (variable.constant) cursor.fail(`${name} cannot be changed`, at.start);
    if (variable.type.scalar === 'bool' || variable.type.columns) cursor.fail(`${describeType(variable.type)} cannot be counted`, at.start);
    if (close === ';') cursor.expect(close);
    const span = { start, end: cursor.last };
    const { scalar, size } = variable.type;
    const one: Expr = { ...span, op: 'const', type: variable.type, value: Array<number>(size).fill(scalar === 'f32' || sign === '++' ? 1 : scalar === 'u32' ? 2 ** 32 - 1 : -1) };
    const value: Expr = { ...span, op: 'binary', operator: scalar === 'f32' && sign === '--' ? '-' : '+', left: { ...span, op: 'read', variable, type: variable.type }, right: one, type: variable.type };
    return { ...span, op: 'set', variable, indices: null, value };
  }

  /** How often a loop runs at most, from its first line alone. */
  function roundsOf(first: Statement, condition: Expr, next: Statement, fail: (message: string) => never): number {
    if (first.op !== 'set' || next.op !== 'set' || next.variable !== first.variable || next.value.op !== 'binary') return fail('A loop has to change its own counter by a fixed step');
    const { variable: counter, value: { operator, right, left } } = next;
    const [from, step] = [constantOf(first.value), constantOf(right)];
    if (!from || !step || left.op !== 'read' || left.variable !== counter) return fail('A loop has to start and to step by numbers that are known beforehand');
    /** The parts that all have to hold, as far as they weigh the counter against a constant. */
    const bounds: Array<(at: number) => number> = [];
    const collect = (expr: Expr): void => {
      if (expr.op !== 'binary') return;
      if (expr.operator === '&&') return [expr.left, expr.right].forEach(collect);
      const { scalar } = expr.left.type;
      const [a, b] = [constantOf(expr.left), constantOf(expr.right)];
      const isCounter = (side: Expr) => side.op === 'read' && side.variable === counter;
      if (isComparison(expr.operator) && (isCounter(expr.left) ? b : isCounter(expr.right) && a)) bounds.push((at) => operate(expr.operator, a?.[0] ?? at, b?.[0] ?? at, scalar));
    };
    collect(condition);
    let rounds = 0;
    for (let at = from[0]; bounds.length && bounds.every((holds) => holds(at)); at = operate(operator, at, step[0], counter.type.scalar)) if (++rounds > MOST_ROUNDS) break;
    if (!bounds.length || rounds > MOST_ROUNDS) return fail(`A loop has to say how often it runs at most: a constant, up to ${MOST_ROUNDS}`);
    return rounds;
  }

  function loop(front: Frontend, returns: Type | null): Statement[] {
    const { cursor, scopes } = front;
    const { start } = cursor.token;
    const fail = (message: string) => cursor.fail(message, start);
    cursor.next();
    cursor.expect('(');
    scopes.push(new Map());
    const from = cursor.token.start;
    const declared = typeNamed(cursor.token.text);
    if (!declared || declared.size !== 1 || declared.scalar === 'bool') return fail('A loop counts with a variable of its own here, as in for (int i = 0; i < 8; i++)');
    cursor.next();
    const [first, ...more] = declare(front, declared, false, from);
    if (!first || more.length || first.op !== 'set') return fail('A loop has one counter here, with a first value');
    const condition = front.expression();
    if (!sameType(condition.type, type('bool'))) cursor.fail('A condition must be a bool', condition.start);
    cursor.expect(';');
    const next = change(front, ')');
    cursor.expect(')');
    const end = cursor.last;
    const rounds = roundsOf(first, condition, next, fail);
    loops += 1;
    const body = cursor.is('{') ? front.block(returns) : front.enclosed(returns);
    loops -= 1;
    scopes.pop();
    if (body.flatMap(assignedBy).includes(first.variable)) fail('A loop may not change its counter on the way');
    return [{ start, end, op: 'loop', first, counter: first.variable, condition, next, body, rounds } satisfies WiderStatement as unknown as Statement];
  }

  const front = createFrontend(source, {
    typeNamed,
    abstractLiterals: false,
    overloads: true,
    reserved: RESERVED,
    kept: /^(gl_|_?webgl_)|__/,
    texel: '',
    tokens: preprocess(source),
    wider,
    declaration: () => null,
    statement(front, returns) {
      const { cursor } = front;
      const { start, text, kind } = cursor.token;
      if (kind === 'name' && (cursor.is('const') || PRECISION.test(text) || (typeNamed(text) && cursor.after.text !== '('))) {
        const constant = cursor.accept('const');
        return declare(front, takeType(), constant, start);
      }
      if (cursor.is('{')) return front.block(returns);
      if (cursor.accept(';')) return [];
      if (cursor.is('for')) return loop(front, returns);
      if (cursor.is('while') || cursor.is('do')) cursor.fail('Only for says beforehand how often it runs, so it is the only loop here');
      if (cursor.is('discard')) cursor.fail('Every pixel has a colour here, so none can be discarded');
      if (cursor.is('switch')) cursor.fail('switch is not followed here; if does the same');
      if (cursor.is('break') || cursor.is('continue')) {
        if (!loops) cursor.fail(`${text} belongs in a loop`);
        cursor.next();
        cursor.expect(';');
        return [{ start, end: cursor.last, op: 'leave', how: text as 'break' | 'continue' } satisfies WiderStatement as unknown as Statement];
      }
      if (cursor.is('if') || cursor.is('return')) return null;
      if (kind === 'name' && cursor.after.text === '(') {
        const call = front.expression();
        if (call.op !== 'call') cursor.fail('This does nothing', start);
        cursor.expect(';');
        return [{ start, end: cursor.last, op: 'do', call } satisfies WiderStatement as unknown as Statement];
      }
      return [change(front, ';')];
    },
  });
  const { cursor, define, defineFunction, local } = front;
  const uniforms: Variable[] = [];
  const constants: Statement[] = [];
  const connected: Variable[] = [];

  function takeType(): Type {
    while (PRECISION.test(cursor.token.text)) cursor.next();
    const declared = typeNamed(cursor.token.text);
    if (!declared) return cursor.fail(cursor.is('struct') ? 'Structs are not followed here' : `Expected a type, found ${cursor.token.text}`);
    cursor.next();
    return declared;
  }

  const connect = (name: string, declared: Type, space: 'input' | 'output', slot: string): Variable => {
    const variable: Variable = { name, type: declared, space, offset: 0, constant: false, slot };
    connected.push(variable);
    return variable;
  };
  const give = (name: string, declared: Type, at: number) => {
    const what = givenBy(name) ?? cursor.fail(`Nobody here has a value for ${name}. There is u_resolution, u_time, u_pointer and u_frame`, at);
    const most = { resolution: 3, time: 1, pointer: 4, frame: 1 }[what];
    if (declared.columns || declared.scalar === 'bool' || declared.size > most || (declared.size === 1) !== (most === 1)) cursor.fail(`${name} is not ${describeType(declared)} here`, at);
    const variable: Variable = { name, type: declared, space: 'uniform', offset: uniforms.length * 16, constant: true };
    uniforms.push(variable);
    define(name, variable);
  };

  define('gl_FragCoord', { ...connect('gl_FragCoord', type('f32', 4), 'input', 'place'), constant: true });
  const toy = /\bmainImage\s*\(/.test(source) && !/\bvoid\s+main\s*\(/.test(source);
  if (toy) for (const [name, declared] of TOY) give(name, declared, 0);

  while (cursor.token.kind !== 'end') {
    const { start } = cursor.token;
    if (cursor.accept(';')) continue;
    if (cursor.accept('precision')) {
      takeType();
      cursor.expect(';');
      continue;
    }
    if (cursor.accept('layout')) while (!cursor.accept(')')) if (cursor.next().kind === 'end') cursor.fail('Expected )');
    if (cursor.accept('uniform')) {
      const declared = /^sampler/.test(cursor.token.text) ? cursor.fail('There is no picture here to read from') : takeType();
      do give(cursor.token.text, declared, cursor.token.start);
      while (cursor.next() && cursor.accept(','));
      cursor.expect(';');
      continue;
    }
    if (cursor.is('in') || cursor.is('varying')) cursor.fail('Nothing is handed to this shader but the place of its pixel, in gl_FragCoord');
    if (cursor.accept('out')) {
      const declared = takeType();
      if (!sameType(declared, type('f32', 4)) || connected.length > 1) cursor.fail('A shader gives one vec4 here, its colour', start);
      const name = cursor.name();
      define(name, connect(name, declared, 'output', 'target'));
      cursor.expect(';');
      continue;
    }
    if (cursor.accept('const')) {
      constants.push(...declare(front, takeType(), true, start));
      continue;
    }

    const returns = cursor.accept('void') ? null : takeType();
    const at = cursor.token.start;
    const name = cursor.name();
    if (!cursor.is('(')) cursor.fail('A variable that every function can change is not followed here; make it const, or hand it over', at);
    const params: Variable[] = [];
    cursor.expect('(');
    if (cursor.is('void')) cursor.next();
    if (!cursor.accept(')')) {
      do {
        cursor.accept('const');
        const handed = cursor.accept('in') ? undefined : cursor.accept('out') ? 'out' : cursor.accept('inout') ? 'inout' : undefined;
        const declared = takeType();
        params.push({ ...local(cursor.name(), declared, false), ...(handed && { handed }) });
        if (cursor.is('[')) cursor.fail('Arrays are not followed here');
      } while (cursor.accept(','));
      cursor.expect(')');
    }
    if (cursor.is(';')) cursor.fail(`Put ${name} itself before its first use; a promise of it is not followed here`, at);
    const entry = name === (toy ? 'mainImage' : 'main');
    if (entry && toy) {
      if (params.length !== 2 || params[0].handed !== 'out' || !sameType(params[0].type, type('f32', 4)) || !sameType(params[1].type, type('f32', 2))) cursor.fail('Expected mainImage(out vec4 colour, in vec2 place)', at);
      params.splice(0, 2, connect(params[0].name, params[0].type, 'output', 'target'), connect(params[1].name, params[1].type, 'input', 'corner'));
    }
    defineFunction(name, params, returns, start, entry);
  }

  const functions: Func[] = [...front.functions.values()].flat();
  const entry = front.functions.get(toy ? 'mainImage' : 'main')?.[0] ?? cursor.fail('There is no main function yet', 0);
  if (!connected.some(({ space }) => space === 'output')) cursor.fail('Nothing is given out yet. Write out vec4 colour; above, and set it in main', entry.start);
  const work = workOf([constants, entry]);
  if (work > MOST_WORK && !trusted) cursor.fail(`This may take ${work.toLocaleString('en-US')} operations for one pixel. The most here is ${MOST_WORK.toLocaleString('en-US')}`, entry.start);
  return { language: 'glsl', stage: 'own', source, functions, entry, interface: connected, returnSlot: null, uniforms, resources: [], uniformSize: uniforms.length * 16, constants, work };
}

/** What the page tells a shader about a moment. Sizes and places in pixels. */
export type Moment = { width: number; height: number; time: number; frame: number; pointer: { x: number; y: number } };

/** The value of each of its uniforms, and where its pixel is, for the interpreter. */
export function invocationFor({ uniforms }: Fragment, { width, height, time, frame, pointer }: Moment, x: number, y: number) {
  const values: Record<Given, number[]> = { resolution: [width, height, 1], time: [time], pointer: [pointer.x, pointer.y, 0, 0], frame: [frame] };
  return {
    uniforms: Object.fromEntries(uniforms.map(({ name, type: { size } }) => [name, values[givenBy(name)!].slice(0, size)])),
    // The centre of the pixel, at half the depth, as on a triangle that covers the picture.
    inputs: { place: [x + 0.5, y + 0.5, 0.5, 1], corner: [x + 0.5, y + 0.5] },
  };
}
