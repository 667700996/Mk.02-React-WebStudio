/**
 * # The quick runner
 *
 * The interpreter forgets nothing, and that is what makes it slow. Whoever only wants the colour of a pixel, a few thousand times with
 * another number in the text each time, runs the shader here. The tree becomes one function inside another: what an operation is gets
 * decided once, not each time.
 *
 * It keeps a single expression in view if it is asked to, and gives the interpreter's bits. A test holds the two against each other.
 */

import { cast, componentwise, operate, type Invocation } from './interpret.ts';
import { type Expr, type Fragment, type Func, type Operator, type Scalar, type Span, type Statement, type Type, type Variable, type WiderExpr, type WiderStatement } from './ir.ts';

type Values = readonly number[];
/** A number by itself needs no list around it. That is most of what makes this quick. */
type One = () => number;
type Many = () => Values;
/** What a variable holds, and whether anything was ever put there. */
type Cell = { one: number; many: Values; filled: boolean };
/** How a block ended: at its end, or by one of these. */
const [LEFT, WENT_ON, RETURNED] = [1, 2, 3];
type Step = () => number;

/** The expression to keep in view, by its place in the text. */
export type Watched = Span & { op: string };
/** The colour, and what the watched expression came to the first time, and how often it was asked. */
export type Quick = (invocation: Pick<Invocation, 'uniforms' | 'inputs'>) => { colour: Values; seen: Values | null; times: number };

const f32 = Math.fround;

/** An operation on two numbers, chosen beforehand. */
function operation(operator: Operator, scalar: Scalar): (a: number, b: number) => number {
  if (scalar === 'f32') {
    switch (operator) {
      case '+': return (a, b) => f32(a + b);
      case '-': return (a, b) => f32(a - b);
      case '*': return (a, b) => f32(a * b);
      case '/': return (a, b) => f32(a / b);
      case '<': return (a, b) => (a < b ? 1 : 0);
      case '>': return (a, b) => (a > b ? 1 : 0);
    }
  }
  return (a, b) => operate(operator, a, b, scalar);
}

const dot = (a: Values, b: Values) => {
  let sum = f32(a[0] * b[0]);
  for (let i = 1; i < a.length; i++) sum = f32(sum + f32(a[i] * b[i]));
  return sum;
};

export function quicken(shader: Fragment, watched?: Watched): Quick {
  const cells = new Map<Variable, Cell>();
  const functions = new Map<Func, Step>();
  const results = new Map<Func, Cell>();
  let seen: Values | null = null;
  let times = 0;

  const empty = ({ size }: Type): Cell => ({ one: 0, many: Array<number>(size).fill(0), filled: false });
  const cellOf = (variable: Variable) => cells.get(variable) ?? cells.set(variable, empty(variable.type)).get(variable)!;
  const clear = (cell: Cell) => {
    cell.one = 0;
    cell.many = cell.many.map(() => 0);
    cell.filled = false;
  };
  const fill = (cell: Cell, value: Values) => {
    cell.one = value[0];
    cell.many = value;
    cell.filled = true;
  };

  /** Keeps an expression in view, if it is the one. */
  function watch<T extends One | Many>(expr: Expr | WiderExpr, run: T): T {
    if (expr.op !== watched?.op || expr.start !== watched.start || expr.end !== watched.end) return run;
    return (() => {
      const value = run();
      if (!times++) seen = typeof value === 'number' ? [value] : value;
      return value;
    }) as T;
  }
  const one = (expr: Expr): One => watch(expr, makeOne(expr));
  /** Any value as a list, also a single number. */
  const many = (expr: Expr): Many => {
    if (expr.type.size > 1) return watch(expr, makeMany(expr));
    const run = one(expr);
    return () => [run()];
  };

  function makeOne(given: Expr): One {
    const expr = given as Expr | WiderExpr;
    switch (expr.op) {
      case 'const': { const [value] = expr.value; return () => value; }
      case 'read': { const cell = cellOf(expr.variable); return () => cell.one; }
      case 'swizzle': {
        if (expr.of.type.size === 1) return one(expr.of);
        const [[at], of] = [expr.indices, many(expr.of)];
        return () => of()[at];
      }
      case 'negate': { const of = one(expr.of); return expr.type.scalar === 'f32' ? () => -of() : () => -of() | 0; }
      case 'not': { const of = one(expr.of); return () => (of() ? 0 : 1); }
      case 'convert': { const [of, to, from] = [one(expr.of), expr.type.scalar, expr.of.type.scalar]; return () => cast(of(), to, from); }
      case 'binary': {
        const [left, right] = [one(expr.left), one(expr.right)];
        if (expr.operator === '&&') return () => left() && right();
        if (expr.operator === '||') return () => left() || right();
        const run = operation(expr.operator, expr.left.type.scalar);
        return () => run(left(), right());
      }
      case 'builtin': {
        if (expr.name === 'any') { const a = many(expr.args[0]); return () => (a().some(Boolean) ? 1 : 0); }
        if (expr.name === 'dot') { const [a, b] = expr.args.map(many); return () => dot(a(), b()); }
        if (expr.name === 'length') { const a = many(expr.args[0]); return () => { const v = a(); return f32(Math.sqrt(dot(v, v))); }; }
        const run = componentwise[expr.name] as (...parts: number[]) => number;
        const [a, b, c] = expr.args.map(one);
        return !b ? () => run(a()) : !c ? () => run(a(), b()) : () => run(a(), b(), c());
      }
      case 'select': { const [condition, yes, no] = [expr.condition, expr.yes, expr.no].map(one); return () => (condition() ? yes() : no()); }
      case 'comma': { const [before, last] = [expr.parts.slice(0, -1).map(many), one(expr.parts.at(-1)!)]; return () => { before.forEach((part) => part()); return last(); }; }
      case 'call': { const [run, cell] = [call(expr), resultOf(expr.callee)]; return () => { run(); return cell.one; }; }
      case 'library': { const [run, args] = [expr.run, expr.args.map(many)]; return () => run(...args.map((arg) => arg()))[0]; }
      default: throw new TypeError(`A visitor's shader has no ${expr.op} of one number`);
    }
  }

  function makeMany(given: Expr): Many {
    const expr = given as Expr | WiderExpr;
    const mapped = (of: Many, change: (v: number) => number): Many => () => {
      const from = of();
      const to = Array<number>(from.length);
      for (let i = 0; i < from.length; i++) to[i] = change(from[i]);
      return to;
    };
    switch (expr.op) {
      case 'const': return () => expr.value;
      case 'read': { const cell = cellOf(expr.variable); return () => cell.many; }
      case 'swizzle': {
        const { indices } = expr;
        if (expr.of.type.size === 1) { const of = one(expr.of); return () => { const v = of(); return indices.length === 2 ? [v, v] : indices.length === 3 ? [v, v, v] : indices.map(() => v); }; }
        const of = many(expr.of);
        const [i, j, k] = indices;
        if (indices.length === 2) return () => { const v = of(); return [v[i], v[j]]; };
        if (indices.length === 3) return () => { const v = of(); return [v[i], v[j], v[k]]; };
        return () => { const v = of(); return indices.map((at) => v[at]); };
      }
      case 'negate': return mapped(many(expr.of), expr.type.scalar === 'f32' ? (v) => -v : (v) => -v | 0);
      case 'not': return mapped(many(expr.of), (v) => (v ? 0 : 1));
      case 'convert': { const [to, from] = [expr.type.scalar, expr.of.type.scalar]; return mapped(many(expr.of), (v) => cast(v, to, from)); }
      case 'binary': {
        const [left, right, run] = [many(expr.left), many(expr.right), operation(expr.operator, expr.left.type.scalar)];
        return () => {
          const [a, b] = [left(), right()];
          const to = Array<number>(a.length);
          for (let i = 0; i < a.length; i++) to[i] = run(a[i], b[i]);
          return to;
        };
      }
      case 'builtin': {
        const run = componentwise[expr.name as keyof typeof componentwise] as (...parts: number[]) => number;
        const [first, second, third] = expr.args.map(many);
        return () => {
          const [a, b, c] = [first(), second?.(), third?.()];
          const to = Array<number>(a.length);
          for (let i = 0; i < a.length; i++) to[i] = run(a[i], b?.[i] as number, c?.[i] as number);
          return to;
        };
      }
      case 'construct': {
        if (expr.parts.every(({ type }) => type.size === 1)) {
          const [a, b, c, ...more] = expr.parts.map(one);
          if (!c) return () => [a(), b()];
          if (!more.length) return () => [a(), b(), c()];
          return () => [a(), b(), c(), ...more.map((part) => part())];
        }
        const parts = expr.parts.map(many);
        return () => parts.flatMap((part) => part());
      }
      case 'select': { const [condition, yes, no] = [one(expr.condition), many(expr.yes), many(expr.no)]; return () => (condition() ? yes() : no()); }
      case 'comma': { const parts = expr.parts.map(many); return () => parts.reduce<Values>((_, part) => part(), []); }
      case 'call': { const [run, cell] = [call(expr), resultOf(expr.callee)]; return () => { run(); return cell.many; }; }
      case 'library': {
        const [run, [a, b, ...more]] = [expr.run, expr.args.map(many)];
        return !b ? () => run(a()) : !more.length ? () => run(a(), b()) : () => run(a(), b(), ...more.map((arg) => arg()));
      }
      default: throw new TypeError(`A visitor's shader has no ${expr.op} of many numbers`);
    }
  }

  const resultOf = (func: Func) => results.get(func) ?? results.set(func, empty(func.returns ?? { scalar: 'f32', size: 1 })).get(func)!;

  /** What puts a value where it belongs: into a variable, or into some of its parts. */
  function put(variable: Variable, indices: readonly number[] | null, value: Expr | Many): Step {
    const cell = cellOf(variable);
    if (variable.type.size === 1) {
      const run = typeof value === 'function' ? () => value()[0] : one(value);
      return () => { cell.one = run(); cell.filled = true; return 0; };
    }
    const run = typeof value === 'function' ? value : many(value);
    if (!indices) return () => { cell.many = run(); cell.filled = true; return 0; };
    return () => {
      const from = run();
      const to = cell.many.slice();
      for (let i = 0; i < indices.length; i++) to[indices[i]] = from[i];
      cell.many = to;
      cell.filled = true;
      return 0;
    };
  }

  /** Runs a function, and hands back what it says it hands back. */
  function call({ callee, args, back }: Extract<Expr, { op: 'call' }>): Step {
    const params = callee.params.map(cellOf);
    const given = args.map((arg, i) => (callee.params[i].handed === 'out' ? null : callee.params[i].type.size === 1 ? one(arg) : many(arg)));
    const body = bodyOf(callee);
    const returns = back?.flatMap((place, i) => {
      const from = params[i];
      const single = callee.params[i].type.size === 1;
      return place ? [{ from, step: put(place.variable, place.indices, () => (single ? [from.one] : from.many)) }] : [];
    });
    return () => {
      // All of them first: one argument may be a call of the same function.
      const values = given.map((run) => run?.());
      for (let i = 0; i < params.length; i++) {
        const value = values[i];
        if (value === undefined) clear(params[i]);
        else {
          if (typeof value === 'number') params[i].one = value;
          else params[i].many = value;
          params[i].filled = true;
        }
      }
      body();
      if (returns) for (const { from, step } of returns) if (from.filled) step();
      return 0;
    };
  }

  /** Each function is made once. It may not call itself, so its variables have one place each. */
  function bodyOf(func: Func): Step {
    if (!functions.has(func)) functions.set(func, block(func.body, resultOf(func)));
    return functions.get(func)!;
  }

  function block(statements: Statement[], result: Cell): Step {
    const steps = statements.map((statement) => stepOf(statement, result));
    return () => {
      for (let i = 0; i < steps.length; i++) {
        const how = steps[i]();
        if (how) return how;
      }
      return 0;
    };
  }

  function stepOf(given: Statement, result: Cell): Step {
    const statement = given as Statement | WiderStatement;
    switch (statement.op) {
      case 'set': return put(statement.variable, statement.indices, statement.value);
      case 'if': {
        const [condition, then, otherwise] = [one(statement.condition), block(statement.then, result), block(statement.otherwise, result)];
        return () => (condition() ? then() : otherwise());
      }
      case 'return': {
        if (!statement.value) return () => RETURNED;
        if (statement.value.type.size === 1) { const run = one(statement.value); return () => { result.one = run(); return RETURNED; }; }
        const run = many(statement.value);
        return () => { result.many = run(); return RETURNED; };
      }
      case 'leave': { const how = statement.how === 'break' ? LEFT : WENT_ON; return () => how; }
      case 'do': { const run = call(statement.call as Extract<Expr, { op: 'call' }>); return () => run() && 0; }
      case 'loop': {
        const [first, next, body] = [statement.first, statement.next, statement.body].map((part) => block(part, result));
        const [condition, { late }] = [one(statement.condition), statement];
        return () => {
          first();
          for (let unasked = late; unasked || condition(); next()) {
            unasked = false;
            const how = body();
            if (how === RETURNED) return how;
            if (how === LEFT) break;
          }
          return 0;
        };
      }
      default: throw new TypeError('A visitor\'s shader has no particles to store');
    }
  }

  const start = block(shader.constants, empty({ scalar: 'f32', size: 1 }));
  const entry = bodyOf(shader.entry);
  const output = shader.interface.find(({ space }) => space === 'output')!;
  const inputs = [...cells.keys()].filter(({ space }) => space === 'input');
  const all = [...cells.values()];
  return ({ uniforms, inputs: given = {} }) => {
    all.forEach(clear);
    [seen, times] = [null, 0];
    for (const variable of shader.uniforms) fill(cellOf(variable), uniforms[variable.name].map((v) => cast(v, variable.type.scalar, variable.type.scalar)));
    for (const variable of inputs) fill(cellOf(variable), given[variable.slot!]);
    start();
    entry();
    return { colour: cellOf(output).many, seen, times };
  };
}
