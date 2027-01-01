/**
 * # What every line can be
 *
 * The interpreter runs a shader once, with numbers. This runs it once with everything it could ever
 * be given: each input is all the values between two limits, and so is every result. What comes out
 * is no measurement but a proof, for each expression the least and the greatest value that any
 * particle can see there, at any time, whatever the pointer does (`enclose.ts` has the arithmetic).
 *
 * Two things need more than that:
 *
 * * **Branches.** Both sides of an `if` are followed, each knowing what its condition says: past
 *   `if (x > 1.0) …` the rest goes on with an `x` of 1 at most.
 * * **Noise.** A function that begins by cutting space into cells is looked at in small pieces of a
 *   cell, one after the other. In a small piece its curves are nearly straight, and the sum of the
 *   pieces is far tighter than the whole at once.
 */

import { abs, add, another, anything, asNumber, between, compare, divide, down, either, exactly, exp, extreme, floor, fract, isAnything, multiply, narrowed, negate, roomier, settled, sqrt, step, truncated, up, wave, widened, type Reach } from './enclose.ts';
import { assignedBy, operate } from './interpret.ts';
import { isComparison, type Comparison, type Expr, type Func, type Operator, type Scalar, type Shader, type Statement, type Variable } from './ir.ts';

type Values = Reach[];
export type Limits = readonly [low: number, high: number];

export type Premises = {
  /** The limits of every uniform, by component. */
  uniforms: Readonly<Record<string, readonly Limits[]>>;
  /** The limits of a particle's state before the step. */
  state: readonly Limits[];
};

/** What an expression can be, over all the times it is evaluated. Without ends: anything, and no number at all. */
export type Range = { low: number; high: number };
/** Where a number can be lost, though what it is computed from is sound. */
export type Doubt = { node: Expr; what: 'nan' | 'infinite' };

export type Ranges = {
  of: ReadonlyMap<Expr | Statement, readonly Range[]>;
  /** The particle after the step. */
  state: readonly Range[];
  doubts: Doubt[];
};

/** Pieces of a cell, along each side. */
const PIECES = 4;

type Memory = Map<Variable, Values>;

const LEFT_OUT: Record<Comparison, Comparison> = { '<': '>=', '>': '<=', '<=': '>', '>=': '<', '==': '!=', '!=': '==' };
const MIRRORED: Record<Comparison, Comparison> = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '==': '==', '!=': '!=' };

export function rangesOf(shader: Shader, { uniforms, state }: Premises): Ranges {
  const found = new Map<Expr | Statement, Range[]>();
  const doubts = new Map<Expr, Doubt>();
  const known = new Map<Variable, Values>(shader.uniforms.map((variable) => {
    const limits = uniforms[variable.name];
    if (limits?.length !== variable.type.size) throw new RangeError(`Uniform ${variable.name} needs ${variable.type.size} limits`);
    return [variable, limits.map((limit) => within(limit, variable.type.scalar))];
  }));
  const particle = state.map((limit) => within(limit, 'f32'));
  let after: Values = particle;
  /** The state at each `return` that leaves the shader early. */
  const left: Values[] = [];
  let memory: Memory = new Map();
  /** The piece that is looked at, for the first floor of a function that cuts space into cells. */
  let piece: { at: number[]; taken: boolean } | null = null;
  /** The condition that a variable holds the answer to, and what it was about. */
  const stands = new Map<Variable, { answer: Values; condition: Expr; reads: Map<Variable, Values> }>();
  /** What such functions gave before. */
  const seen = new Map<Func, Array<{ given: Values[]; gives: Values }>>();

  function note(node: Expr | Statement, values: Values): Values {
    const range = found.get(node);
    if (!range) found.set(node, values.map(({ low, high }) => ({ low, high })));
    else values.forEach(({ low, high }, i) => {
      range[i].low = Math.min(range[i].low, low);
      range[i].high = Math.max(range[i].high, high);
    });
    return values;
  }

  /** Remembers where a number is first lost: when nothing that goes into it was. */
  function result(node: Expr, values: Values, ...from: Values[]): Values {
    if (values.some(isAnything) && !from.some((input) => input.some(isAnything)) && !doubts.has(node)) {
      const none = node.op === 'builtin' ? node.name === 'sqrt' : node.op === 'binary' && node.operator === '/' && from.every((input) => input.some(({ low, high }) => low <= 0 && high >= 0));
      doubts.set(node, { node, what: none ? 'nan' : 'infinite' });
    }
    return note(node, values);
  }

  function read(variable: Variable): Values {
    const now = memory.get(variable) ?? known.get(variable);
    if (now) return now;
    if (variable.space === 'input') return particle;
    if (variable.space === 'index') return Array.from({ length: variable.type.size }, () => anything('u32'));
    return Array.from({ length: variable.type.size }, () => exactly(0));
  }

  function evaluate(expr: Expr): Values {
    switch (expr.op) {
      case 'const': return result(expr, constant(expr));
      case 'read': return note(expr, read(expr.variable));
      case 'element': evaluate(expr.index); return note(expr, particle);
      case 'texel': evaluate(expr.at); return note(expr, Array.from({ length: expr.type.size }, () => anything('f32')));
      case 'swizzle': {
        const of = evaluate(expr.of);
        return note(expr, expr.indices.map((i) => of[i]));
      }
      case 'negate': {
        const of = evaluate(expr.of);
        return result(expr, of.map((x) => (expr.type.scalar === 'f32' ? negate(x) : whole('-', exactly(0), x, expr.type.scalar))), of);
      }
      case 'not': return note(expr, evaluate(expr.of).map(({ low, high }) => truth(low === 0, high === 1)));
      case 'convert': {
        const of = evaluate(expr.of);
        return result(expr, of.map((x) => convert(x, expr.of.type.scalar, expr.type.scalar)), of);
      }
      case 'construct': return note(expr, expr.parts.flatMap(evaluate));
      case 'binary': {
        const left = evaluate(expr.left);
        const right = evaluate(expr.right);
        return result(expr, left.map((a, i) => binary(expr.operator, a, right[i], expr.left.type.scalar)), left, right);
      }
      case 'builtin': {
        const args = expr.args.map(evaluate);
        return result(expr, builtin(expr.name, args), ...args);
      }
      case 'call': return note(expr, call(expr.callee, expr.args.map(evaluate)));
    }
  }

  function builtin(name: Extract<Expr, { op: 'builtin' }>['name'], args: Values[]): Values {
    const [a, b, c] = args;
    switch (name) {
      case 'dot': return [dot(a, b)];
      case 'length': return [sqrt(dot(a, a))];
      case 'any': return [truth(a.some(({ high }) => high === 1), a.every(({ low }) => low === 0))];
      case 'floor': {
        const cut = piece && !piece.taken && a.length === piece.at.length && a.every(({ line, table }) => line && !table) ? piece : null;
        if (cut) cut.taken = true;
        return a.map((x, i) => floor(x, cut ? [cut.at[i] / PIECES, (cut.at[i] + 1) / PIECES] : undefined));
      }
      case 'abs': return a.map(abs);
      case 'fract': return a.map(fract);
      case 'exp': return a.map(exp);
      case 'sin': return a.map((x) => wave(x, Math.PI / 2));
      case 'cos': return a.map((x) => wave(x, 0));
      case 'sqrt': return a.map(sqrt);
      case 'min': case 'max': return a.map((x, i) => extreme(x, b[i], name === 'max'));
      case 'step': return a.map((edge, i) => step(edge, b[i]));
      case 'mix': return a.map((x, i) => {
        const way = add(x, multiply(add(b[i], x, -1), c[i]));
        if (isAnything(way)) return way;
        // It may be computed as x(1 − c) + bc as well, which is rounded elsewhere.
        const slack = 2 ** -20 * Math.max(-x.low, x.high, -b[i].low, b[i].high) * (1 + Math.max(-c[i].low, c[i].high));
        const both = add(way, between(-slack, slack));
        return c[i].low < 0 || c[i].high > 1 ? both : narrowed(both, down(Math.min(x.low, b[i].low) - slack), up(Math.max(x.high, b[i].high) + slack));
      });
      case 'select': return a.map((no, i) => (c[i].high === 0 ? no : c[i].low === 1 ? b[i] : either(no, b[i])));
      case 'smoothstep': return a.map((low, i) => {
        const t = extreme(extreme(divide(add(c[i], low, -1), add(b[i], low, -1)), exactly(0), true), exactly(1), false);
        // Rounding can lift it a little above 1.
        return narrowed(multiply(multiply(t, t), add(exactly(3), multiply(exactly(2), t), -1)), 0, 1 + 2 ** -20);
      });
    }
  }

  /** A function is followed anew at every call: what it gives depends on what it is given. */
  function call(func: Func, args: Values[]): Values {
    const outer = memory;
    const inner = (): Values => {
      memory = new Map(func.params.map((param, i) => [param, args[i]]));
      const given = body(func);
      memory = outer;
      return given;
    };
    const cells = cellsOf(func);
    if (!cells || piece) return inner();
    // It is asked again and again for places close to each other. What it gives for all of them holds for each.
    const past = seen.get(func) ?? [];
    const same = past.find(({ given }) => given.every((values, i) => values.every((x, k) => x.low <= args[i][k].low && x.high >= args[i][k].high && (!x.whole || args[i][k].whole))));
    if (same) return same.gives.map(another);
    const given = args = args.map((values) => values.map(roomier));
    let sum: Values | null = null;
    for (let n = 0; n < PIECES ** cells; n++) {
      piece = { at: Array.from({ length: cells }, (_, k) => Math.floor(n / PIECES ** k) % PIECES), taken: false };
      const one = inner();
      sum = sum ? sum.map((x, i) => either(x, one[i])) : one;
    }
    piece = null;
    seen.set(func, [...past, { given, gives: sum! }]);
    return sum!;
  }

  function body(func: Func): Values {
    const given: Values[] = [];
    run(func.body, given);
    return given.length ? given.reduce((all, one) => all.map((x, i) => either(x, one[i]))).map(settled) : [];
  }

  /** Whether the end of the statements can be reached. What is returned on the way goes to `given`. */
  function run(statements: Statement[], given: Values[]): boolean {
    for (const statement of statements) {
      switch (statement.op) {
        case 'set': {
          const value = evaluate(statement.value);
          // As they are before this is written: a condition may ask for the variable that takes its answer.
          if (statement.variable.type.scalar === 'bool' && !statement.indices) stands.set(statement.variable, { answer: value, condition: statement.value, reads: new Map(readBy(statement.value).map((variable) => [variable, read(variable)])) });
          const next = statement.indices ? [...read(statement.variable)] : value;
          statement.indices?.forEach((at, i) => (next[at] = value[i]));
          memory.set(statement.variable, next);
          note(statement, next);
          if (statement.variable.space === 'output') after = next;
          break;
        }
        case 'store':
          evaluate(statement.index);
          after = note(statement, evaluate(statement.value));
          break;
        case 'return':
          if (!statement.value) left.push(after);
          given.push(note(statement, statement.value ? evaluate(statement.value) : []));
          return false;
        case 'if': {
          const [condition] = note(statement, evaluate(statement.condition));
          const before = memory;
          const was = after;
          const ways = ([[condition.high === 1, true, statement.then], [condition.low === 0, false, statement.otherwise]] as const).flatMap(([possible, yes, branch]) => {
            if (!possible) return [];
            memory = new Map(before);
            after = was;
            suppose(statement.condition, yes);
            return run([...branch], given) ? [{ memory, after }] : [];
          });
          memory = before;
          if (!ways.length) return false;
          after = ways.map((way) => way.after).reduce((all, one) => all.map((x, i) => either(x, one[i])));
          const touched = new Set([...assignedBy(statement), ...(ways.length === 1 ? ways[0].memory.keys() : [])]);
          for (const variable of touched) {
            if (!ways.every((way) => way.memory.has(variable))) continue; // Its own to one branch.
            memory.set(variable, ways.map((way) => way.memory.get(variable)!).reduce((all, one) => all.map((x, i) => either(x, one[i]))));
          }
          break;
        }
      }
    }
    return true;
  }

  /** Goes on in the knowledge that a condition holds, or that it fails. */
  function suppose(condition: Expr, yes: boolean): void {
    if (condition.op === 'read') {
      const from = stands.get(condition.variable);
      // Neither of them may have been written since.
      if (!from || read(condition.variable) !== from.answer || ![...from.reads].every(([variable, values]) => read(variable) === values)) return;
      stands.delete(condition.variable); // Two that name each other would ask for ever.
      suppose(from.condition, yes);
      stands.set(condition.variable, from);
      return;
    }
    if (condition.op === 'not') return suppose(condition.of, !yes);
    if (condition.op === 'builtin' && condition.name === 'any' && !yes) return suppose(condition.args[0], false);
    if (condition.op !== 'binary') return;
    const { operator, left, right } = condition;
    if (operator === '&&' ? yes : operator === '||' ? !yes : false) {
      suppose(left, yes);
      suppose(right, yes);
      return;
    }
    if (!isComparison(operator)) return;
    // Quietly: this looks at values again and computes none.
    const [a, b] = [look(left), look(right)];
    if (!a || !b || a.length > 1 && yes && condition.type.size === 1) return;
    const holds = yes ? operator : LEFT_OUT[operator];
    narrow(left, holds, b);
    narrow(right, MIRRORED[holds], a);
  }

  /** The values of an expression that only names a variable, a part of one, or a number. */
  function look(expr: Expr): Values | null {
    if (expr.op === 'const') return constant(expr);
    if (expr.op === 'read') return read(expr.variable);
    if (expr.op === 'construct') return expr.parts.map(look).reduce<Values | null>((all, part) => (all && part ? [...all, ...part] : null), []);
    const of = expr.op === 'swizzle' ? look(expr.of) : null;
    return of && expr.op === 'swizzle' ? expr.indices.map((i) => of[i]) : null;
  }

  function narrow(expr: Expr, operator: Comparison, than: Values): void {
    const indices = expr.op === 'swizzle' ? expr.indices : than.map((_, i) => i);
    const of = expr.op === 'swizzle' ? expr.of : expr;
    if (of.op !== 'read' || operator === '!=') return;
    const values = [...read(of.variable)];
    indices.forEach((at, i) => {
      const { low, high } = than[i];
      const [least, most] = operator === '==' ? [low, high] : operator === '<' || operator === '<=' ? [-Infinity, high] : [low, Infinity];
      values[at] = narrowed(values[at], operator === '>' && of.type.scalar !== 'f32' ? least + 1 : operator === '>' ? up(least, 1) : least, operator === '<' && of.type.scalar !== 'f32' ? most - 1 : operator === '<' ? down(most, -1) : most);
    });
    memory.set(of.variable, values);
  }

  if (run(shader.entry.body, [])) left.push(after);
  return { of: found, state: left.reduce((all, one) => all.map((x, i) => either(x, one[i]))).map(({ low, high }) => ({ low, high })), doubts: [...doubts.values()] };
}

/** The variables that an expression names. */
function readBy(expr: Expr): Variable[] {
  switch (expr.op) {
    case 'const': case 'texel': case 'element': return [];
    case 'read': return [expr.variable];
    case 'binary': return [expr.left, expr.right].flatMap(readBy);
    case 'construct': return expr.parts.flatMap(readBy);
    case 'builtin': case 'call': return expr.args.flatMap(readBy);
    default: return readBy(expr.of);
  }
}

const truth = (yes: boolean, no: boolean): Reach => (yes && no ? anything('bool') : exactly(Number(yes)));
const constant = ({ value, type }: Extract<Expr, { op: 'const' }>): Values => value.map((x) => (type.scalar === 'f32' ? within([x, x], 'f32') : exactly(x, true)));

function within(limits: Limits, scalar: Scalar): Reach {
  // What reaches a GPU has 32 bits, and rounding never turns two numbers round.
  if (scalar === 'f32') return between(...(limits.map(Math.fround) as [number, number]));
  const all = anything(scalar);
  return between(Math.max(all.low, limits[0]), Math.min(all.high, limits[1]), true);
}

function dot(a: Values, b: Values): Reach {
  return a.map((x, i) => multiply(x, b[i])).reduce((sum, x) => add(sum, x));
}

function convert(x: Reach, from: Scalar, to: Scalar): Reach {
  if (from === to || to === 'bool') return x;
  if (from === 'bool') return asNumber(x);
  if (to === 'f32') return widened(x);
  if (from === 'f32') return truncated(x, to);
  const all = anything(to);
  return x.low >= all.low && x.high <= all.high ? x : all;
}

/** Whole numbers of 32 bits, which start again from the other end when they grow too large. */
function whole(operator: Operator, a: Reach, b: Reach, scalar: Scalar): Reach {
  if (a.low === a.high && b.low === b.high) return exactly(operate(operator, a.low, b.low, scalar), true);
  const all = anything(scalar);
  if (operator === '&' && a.low >= 0 && b.low >= 0) return narrowed(all, 0, Math.min(a.high, b.high));
  if (operator === '>>' && b.low === b.high) return narrowed(all, operate('>>', a.low, b.low, scalar), operate('>>', a.high, b.low, scalar));
  const ends = operator === '+' ? [a.low + b.low, a.high + b.high] : operator === '-' ? [a.low - b.high, a.high - b.low] : operator === '*' && a.low >= 0 && b.low >= 0 ? [a.low * b.low, a.high * b.high] : null;
  return ends && ends[0] >= all.low && ends[1] <= all.high ? narrowed(all, ends[0], ends[1]) : all;
}

function binary(operator: Operator, a: Reach, b: Reach, scalar: Scalar): Reach {
  if (isComparison(operator)) return compare(operator, a, b);
  if (operator === '&&') return truth(a.high === 1 && b.high === 1, a.low === 0 || b.low === 0);
  if (operator === '||') return truth(a.high === 1 || b.high === 1, a.low === 0 && b.low === 0);
  if (operator === '^^') {
    const differ = (a.high === 1 && b.low === 0) || (a.low === 0 && b.high === 1);
    return truth(differ, (a.high === 1 && b.high === 1) || (a.low === 0 && b.low === 0));
  }
  if (scalar !== 'f32') return whole(operator, a, b, scalar);
  switch (operator) {
    case '+': return add(a, b);
    case '-': return add(a, b, -1);
    case '*': return multiply(a, b);
    default: return divide(a, b);
  }
}

/** The size of the vector that a function cuts into cells before anything else, if it does. */
const cells = new WeakMap<Func, number>();
function cellsOf(func: Func): number {
  let size = cells.get(func);
  if (size === undefined) {
    size = 0;
    const first = func.body.find((statement) => statement.op === 'set' && !(statement.value.op === 'const' || statement.value.op === 'construct'));
    if (first?.op === 'set' && first.value.op === 'builtin' && first.value.name === 'floor') size = first.value.type.size > 1 ? first.value.type.size : 0;
    cells.set(func, size);
  }
  return size;
}
