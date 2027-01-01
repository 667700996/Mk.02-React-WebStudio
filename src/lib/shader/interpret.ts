/**
 * # Shader interpreter
 *
 * Runs one invocation of a shader and forgets nothing. Every expression evaluated becomes an event that holds its value and the events it
 * was computed from, so the finished trace is a graph: forwards it replays the run, backwards it answers why a number is what it is.
 *
 * Arithmetic has the GPU's 32 bits, not JavaScript's 64: every result is rounded as it is produced, and for + − × ÷ a double rounded once
 * gives exactly the 32-bit answer. This is not pedantry. The noise in this site's shader multiplies by 0.142857142857, which lies just
 * above one seventh in 32 bits and just below it in 64; for 5 of its 289 hash values that picks another gradient, and a port in double
 * precision is pixels off within a second.
 *
 * The last bit is still the GPU's own: both languages let it fuse a product with a sum, or divide a little less than exactly.
 */

import { cos, exp, sin } from './elementary.ts';
import { rounded as f32, roundedBy, whole } from './rounding.ts';
import { LAST_SIGNED, LAST_UNSIGNED, type Expr, type Fragment, type Func, type Operator, type Scalar, type Shader, type Span, type Statement, type Type, type Variable, type WiderExpr, type WiderStatement } from './ir.ts';

type Values = readonly number[];

/**
 * After an `if`, each variable its branches could have written passes through a join. A value is then known to depend on the condition
 * even when the branch that would have changed it was not taken, a dependence that a plain record of what ran cannot show.
 */
type Join = { op: 'join'; start: number; end: number };

export type TraceNode = Expr | Statement | Join | WiderExpr | WiderStatement;

export type Call = { func: Func; /** Index of the calling call, or −1. */ parent: number; /** Event of each argument. */ args: number[] };

export type Trace<S extends Shader | Fragment = Shader> = {
  shader: S;
  nodes: TraceNode[];
  values: Values[];
  /** The events each event read. Always earlier ones, so event order is a topological order. */
  inputs: number[][];
  /** The `if` that decided this event would happen, or −1. */
  control: number[];
  /** Which call each event belongs to. */
  call: Int32Array;
  calls: Call[];
  /** The statement events, in order: what a debugger steps through. */
  steps: number[];
};

export type Invocation = {
  /** Uniform values by variable name. */
  uniforms: Readonly<Record<string, Values>>;
  /** The particle buffer, four floats each, as it was before the dispatch. A fragment shader sees none. */
  state?: ArrayLike<number>;
  index?: number;
  /** What the pipeline hands to this invocation, by slot. */
  inputs?: Readonly<Record<string, Values>>;
  /** What if? Other values than these expressions would have had, by how often each had been evaluated before. */
  turned?: ReadonlyMap<TraceNode, ReadonlyMap<number, Values>>;
  /** The one texture a shader here reads: its size, and what it holds at a whole-numbered place. */
  texture?: { width: number; height: number; at(x: number, y: number): Values };
};

/** Brings a JavaScript number into the range of a shader type, as a conversion would. */
export function cast(value: number, to: Scalar, from: Scalar = 'f32'): number {
  if (to === 'f32') return f32(value);
  if (to === 'bool') return value ? 1 : 0;
  if (from !== 'f32') return to === 'u32' ? value >>> 0 : value | 0;
  if (Number.isNaN(value)) return 0; // WGSL leaves NaN open; 0 is what WebAssembly does.
  // Float to integer truncates and clamps, as WGSL specifies: to the last float that still fits.
  const [low, high] = to === 'u32' ? [0, LAST_UNSIGNED] : [-(2 ** 31), LAST_SIGNED];
  return Math.min(high, Math.max(low, Math.trunc(value))) + 0;
}

export function operate(operator: Operator, a: number, b: number, scalar: Scalar): number {
  switch (operator) {
    case '<': return a < b ? 1 : 0;
    case '>': return a > b ? 1 : 0;
    case '<=': return a <= b ? 1 : 0;
    case '>=': return a >= b ? 1 : 0;
    case '==': return a === b ? 1 : 0;
    case '!=': return a !== b ? 1 : 0;
    case '&&': return a && b;
    case '||': return a || b;
    case '^^': return a === b ? 0 : 1;
  }
  if (scalar === 'f32') return f32(operator === '+' ? a + b : operator === '-' ? a - b : operator === '*' ? a * b : a / b);
  let bits: number;
  switch (operator) {
    case '+': bits = a + b; break;
    case '-': bits = a - b; break;
    case '*': bits = Math.imul(a, b); break;
    case '&': bits = a & b; break;
    case '|': bits = a | b; break;
    case '^': bits = a ^ b; break;
    case '<<': bits = a << b; break;
    default: bits = scalar === 'u32' ? a >>> b : a >> b;
  }
  return scalar === 'u32' ? bits >>> 0 : bits | 0;
}

/** The built-in functions, one component at a time. `dot`, `length` and `any` join components and stand apart. */
export const componentwise = {
  floor: (x: number) => Math.floor(x),
  abs: (x: number) => Math.abs(x),
  fract: (x: number) => f32(x - Math.floor(x)),
  exp: roundedBy(exp, Math.exp), sin: roundedBy(sin, Math.sin), cos: roundedBy(cos, Math.cos),
  sqrt: (x: number) => f32(Math.sqrt(x)),
  min: (a: number, b: number) => Math.min(a, b),
  max: (a: number, b: number) => Math.max(a, b),
  step: (edge: number, x: number) => (x < edge ? 0 : 1),
  // Specified as a × (1 − t) + b × t; every GPU tried computes this instead, and it rounds differently.
  mix: (a: number, b: number, t: number) => f32(a + f32(f32(b - a) * t)),
  smoothstep: (low: number, high: number, x: number) => {
    const t = Math.min(Math.max(f32(f32(x - low) / f32(high - low)), 0), 1);
    return f32(f32(t * t) * f32(3 - f32(2 * t)));
  },
  select: (no: number, yes: number, condition: number) => (condition ? yes : no),
} as const;

/** Variables a list of statements may assign, nested branches included. */
const assigned = new WeakMap<object, Variable[]>();
export function assignedBy(given: Statement): Variable[] {
  const statement = given as Statement | WiderStatement;
  let found = assigned.get(statement);
  if (!found) {
    const list = statement.op === 'set' ? [statement.variable, ...handedBack(statement.value)]
      : statement.op === 'if' ? [...handedBack(statement.condition), ...[...statement.then, ...statement.otherwise].flatMap(assignedBy)]
      : statement.op === 'loop' ? [...handedBack(statement.condition), ...[...statement.first, ...statement.next, ...statement.body].flatMap(assignedBy)]
      : statement.op === 'do' ? handedBack(statement.call) : statement.op === 'return' && statement.value ? handedBack(statement.value) : [];
    found = [...new Set(list)];
    assigned.set(statement, found);
  }
  return found;
}

/** What an expression writes to: the calls in it hand values back, and may set the shader's output. */
const handed = new WeakMap<object, Variable[]>();
export function handedBack(expr: Expr): Variable[] {
  let found = handed.get(expr);
  if (!found) handed.set(expr, (found = findHandedBack(expr)));
  return found;
}

const outputsOf = (func: Func) => [...new Set(func.body.flatMap(assignedBy))].filter(({ space }) => space === 'output');

function findHandedBack(given: Expr): Variable[] {
  const expr = given as Expr | WiderExpr;
  switch (expr.op) {
    case 'const': case 'read': case 'element': case 'texel': return [];
    case 'binary': return [...handedBack(expr.left), ...handedBack(expr.right)];
    case 'select': return [expr.condition, expr.yes, expr.no].flatMap(handedBack);
    case 'construct': case 'comma': return expr.parts.flatMap(handedBack);
    case 'call': return [...expr.args.flatMap(handedBack), ...(expr.back ?? []).flatMap((place) => (place ? [place.variable] : [])), ...outputsOf(expr.callee)];
    case 'builtin': case 'library': return expr.args.flatMap(handedBack);
    default: return handedBack(expr.of);
  }
}

/** Whether statements can end early what they are in: the function, or the round of a loop. */
const escapes = (statements: Statement[], round = true): boolean =>
  (statements as Array<Statement | WiderStatement>).some((statement) => statement.op === 'return' || (round && statement.op === 'leave')
    || (statement.op === 'if' && (escapes(statement.then, round) || escapes(statement.otherwise, round))) || (statement.op === 'loop' && escapes(statement.body, false)));

/** Events that a run may have. A step of the field has 3,700. */
const MOST_EVENTS = 1_000_000;

const zeros = ({ size }: Type) => Array<number>(size).fill(0);

export type Run<S extends Shader | Fragment = Shader> = {
  /** The particle's new state, from a shader that updates one. */
  state: number[];
  /** What it hands on to the pipeline, by slot. */
  outputs: Record<string, Values>;
  trace: Trace<S>;
};

/** Runs `shader` once, and keeps the full trace. */
export function interpret<S extends Shader | Fragment = Shader>(shader: S, { uniforms, state = [], index = 0, inputs = {}, texture, turned }: Invocation): Run<S> {
  const nodes: TraceNode[] = [];
  const values: Values[] = [];
  const sources: number[][] = [];
  const control: number[] = [];
  const owner: number[] = [];
  const calls: Call[] = [];
  const steps: number[] = [];
  /** How often each expression has had a value, where that matters. */
  const evaluated = new Map<TraceNode, number>();

  /** The event that last wrote each variable. A language without recursion needs no stack of these. */
  const written = new Map<Variable, number>();
  let deciding = -1;
  let current = -1;
  /** In the head of a loop and in the language's own functions nobody steps from statement to statement. */
  let quiet = false;
  const particle = (at: number) => Array.from({ length: 4 }, (_, k) => state[at * 4 + k]);
  let result = particle(index);

  function record(node: TraceNode, value: Values, from: number[]): number {
    if (nodes.length === MOST_EVENTS) throw new RangeError('This run is too long to be written down');
    const turn = turned?.get(node);
    if (turn) {
      const before = evaluated.get(node) ?? 0;
      evaluated.set(node, before + 1);
      value = turn.get(before) ?? value;
    }
    nodes.push(node);
    values.push(value);
    sources.push(from);
    control.push(deciding);
    owner.push(current);
    return nodes.length - 1;
  }

  const step = (event: number) => void (quiet || steps.push(event));

  function given({ name, slot, type: { size } }: Variable): Values {
    const value = inputs[slot!];
    if (value?.length !== size) throw new RangeError(`Input ${name} needs ${size} values`);
    return value;
  }

  function readVariable(variable: Variable): Values {
    const event = written.get(variable);
    if (event !== undefined) return values[event];
    if (variable.space === 'input') return variable.slot === undefined ? particle(index) : given(variable);
    if (variable.space === 'index') return [index, 0, 0].slice(0, variable.type.size);
    if (variable.space !== 'uniform') return zeros(variable.type);
    const value = uniforms[variable.name];
    if (value?.length !== variable.type.size) throw new RangeError(`Uniform ${variable.name} needs ${variable.type.size} values`);
    return value.map((v) => cast(v, variable.type.scalar, variable.type.scalar));
  }

  function evaluate(given: Expr): number {
    const expr = given as Expr | WiderExpr;
    switch (expr.op) {
      case 'const':
        return record(expr, whole() && expr.said !== undefined ? expr.value.map(() => expr.said!) : expr.value, []);
      case 'read': {
        const event = written.get(expr.variable);
        return record(expr, readVariable(expr.variable), event === undefined ? [] : [event]);
      }
      case 'element': {
        const at = evaluate(expr.index);
        return record(expr, particle(values[at][0]), [at]);
      }
      case 'texel': {
        const at = evaluate(expr.at);
        if (!texture) throw new RangeError(`Nothing to read ${expr.variable.name} from`);
        const [x, y] = expr.normalised ? [values[at][0] * texture.width, values[at][1] * texture.height].map(Math.floor) : values[at];
        return record(expr, texture.at(x, y), [at]);
      }
      case 'swizzle': {
        const of = evaluate(expr.of);
        return record(expr, expr.indices.map((i) => values[of][i]), [of]);
      }
      case 'negate': {
        const of = evaluate(expr.of);
        return record(expr, values[of].map((v) => (expr.type.scalar === 'f32' ? -v : -v | 0)), [of]);
      }
      case 'not': {
        const of = evaluate(expr.of);
        return record(expr, values[of].map((v) => (v ? 0 : 1)), [of]);
      }
      case 'convert': {
        const of = evaluate(expr.of);
        return record(expr, values[of].map((v) => cast(v, expr.type.scalar, expr.of.type.scalar)), [of]);
      }
      case 'binary': {
        const left = evaluate(expr.left);
        // && and || stop early: what was never evaluated had no say in the answer.
        const stops = (expr.operator === '&&' && !values[left][0]) || (expr.operator === '||' && values[left][0]);
        const right = stops ? left : /^(?:&&|\|\|)$/.test(expr.operator) ? under(left, () => evaluate(expr.right)) : evaluate(expr.right);
        if (/^(?:&&|\|\|)$/.test(expr.operator)) join(handedBack(expr.right), expr, left);
        if (stops) return record(expr, values[left], [left]);
        const { scalar } = expr.left.type;
        return record(expr, values[left].map((a, i) => operate(expr.operator, a, values[right][i], scalar)), [left, right]);
      }
      case 'builtin': {
        const args = expr.args.map(evaluate);
        const [a, b, c] = args.map((event) => values[event]);
        if (expr.name === 'any') return record(expr, [a.some(Boolean) ? 1 : 0], args);
        const dot = (p: Values, q: Values) => p.slice(1).reduce((sum, v, i) => f32(sum + f32(v * q[i + 1])), f32(p[0] * q[0]));
        if (expr.name === 'dot') return record(expr, [dot(a, b)], args);
        if (expr.name === 'length') return record(expr, [f32(Math.sqrt(dot(a, a)))], args);
        const apply = componentwise[expr.name] as (...parts: number[]) => number;
        return record(expr, a.map((v, i) => apply(v, b?.[i], c?.[i])), args);
      }
      case 'construct': {
        const parts = expr.parts.map(evaluate);
        return record(expr, parts.flatMap((event) => values[event]), parts);
      }
      case 'call': {
        // What is only handed back has no value on the way in.
        const args = expr.args.map((arg, i) => (expr.callee.params[i].handed === 'out' ? -1 : evaluate(arg)));
        const { returned, ending } = invoke(expr.callee, args);
        const event = returned < 0 ? -1 : record(expr, values[returned], [returned]);
        // Whatever ended the function had a say in all that it leaves behind.
        if ('constants' in shader) join(outputsOf(expr.callee), expr, ending);
        under(ending, () => expr.back?.forEach((place, i) => {
          const last = place && written.get(expr.callee.params[i]);
          if (place && last !== undefined) step(put({ ...expr.args[i], ...place, op: 'set', how: 'unseen', value: expr.args[i] } as Statement & { op: 'set' }, last!));
        }));
        return event;
      }
      case 'select': {
        const condition = evaluate(expr.condition);
        const chosen = under(condition, () => evaluate(values[condition][0] ? expr.yes : expr.no));
        join([...handedBack(expr.yes), ...handedBack(expr.no)], expr, condition);
        return record(expr, values[chosen], [chosen]); // The condition decided it, as an `if` would have.
      }
      case 'comma': {
        const last = expr.parts.map(evaluate).at(-1)!;
        return record(expr, values[last], [last]);
      }
      case 'library': {
        const args = expr.args.map(evaluate);
        return record(expr, expr.run(...args.map((event) => values[event])), args);
      }
    }
  }

  /** Does something of which `event` decided whether it is done. */
  function under<T>(event: number, task: () => T): T {
    const outer = deciding;
    deciding = event;
    const result = task();
    deciding = outer;
    return result;
  }

  /** Runs a function body. `returned`: the event of its `return`, or −1 when it returns nothing. `ending`: what decided that it ended there. */
  function invoke(func: Func, args: number[]): { returned: number; ending: number } {
    const outer = [current, deciding, quiet] as const;
    calls.push({ func, parent: current, args });
    [current, quiet] = [calls.length - 1, func.native ?? false];
    func.params.forEach((param, i) => {
      if (args[i] >= 0) written.set(param, args[i]);
      else written.delete(param);
    });
    const returned = run(func.body);
    const ending = deciding;
    [current, deciding, quiet] = outer;
    return { returned: typeof returned === 'number' ? returned : -1, ending };
  }

  /** Puts the value of an event into a variable, or into some of its components. */
  function put(statement: Extract<Statement, { op: 'set' }>, value: number): number {
    const { variable, indices } = statement;
    const from = [value];
    let next = values[value];
    if (indices) {
      const before = written.get(variable);
      if (before !== undefined) from.push(before);
      const whole = [...readVariable(variable)];
      indices.forEach((component, i) => (whole[component] = values[value][i]));
      next = whole;
    }
    const event = record(statement, next, from);
    written.set(variable, event);
    if (variable.space === 'output') result = [...next];
    return event;
  }

  /** After code that may not have run, or not as often: what it could have changed depends on what decided it. */
  function join(variables: Variable[], { start, end }: Span, decided = deciding) {
    if (!variables.length) return;
    under(decided, () => {
      for (const variable of variables) {
        const before = written.get(variable);
        if (before !== undefined) written.set(variable, record({ op: 'join', start, end }, values[before], [before]));
      }
    });
  }

  /** Returns the event of the `return` that ended the block, how else it was left, or null when it ran to its end. */
  function run(statements: Statement[]): number | 'break' | 'continue' | null {
    for (const given of statements) {
      const statement = given as Statement | WiderStatement;
      switch (statement.op) {
        case 'set':
          step(put(statement, evaluate(statement.value)));
          break;
        case 'store': {
          const at = evaluate(statement.index);
          const value = evaluate(statement.value);
          if (values[at][0] !== index) throw new RangeError('A particle may only write itself');
          step(record(statement, values[value], [value, at]));
          result = [...values[value]];
          break;
        }
        case 'return': {
          const value = statement.value ? evaluate(statement.value) : null;
          const event = record(statement, value === null ? [] : values[value], value === null ? [] : [value]);
          step(event);
          return event;
        }
        case 'if': {
          const outer = deciding;
          const condition = evaluate(statement.condition);
          const event = record(statement, values[condition], [condition]);
          step(event);
          deciding = event;
          const returned = run(values[condition][0] ? statement.then : statement.otherwise);
          if (returned !== null) return returned;
          join(assignedBy(statement), statement);
          // Whatever follows an `if` that could have returned happens only because it did not.
          if (!escapes([statement])) deciding = outer;
          break;
        }
        case 'do':
          evaluate(statement.call);
          break;
        case 'leave':
          return statement.how;
        case 'loop': {
          const outer = deciding;
          head(statement.first);
          for (let round = 0; ; round++) {
            if (round || !statement.late) {
              const counter = statement.counter && written.get(statement.counter);
              const condition = evaluate(statement.condition);
              // The event has the counter's value: it is what tells one round from another.
              const event = record(statement, statement.counter ? readVariable(statement.counter) : values[condition], counter === null || counter === undefined ? [condition] : [counter, condition]);
              step(event);
              deciding = event;
              if (!values[condition][0]) break;
            }
            const left = run(statement.body);
            if (typeof left === 'number') return left;
            if (left === 'break') break;
            head(statement.next);
          }
          join(assignedBy(statement as unknown as Statement), statement);
          if (!escapes([statement as unknown as Statement])) deciding = outer;
        }
      }
    }
    return null;
  }

  function head(statements: Statement[]) {
    const outer = quiet;
    quiet = true;
    run(statements);
    quiet = outer;
  }

  if ('constants' in shader) run(shader.constants);
  const last = invoke(shader.entry, []).returned;
  const outputs: Run['outputs'] = {};
  for (const variable of shader.interface) if (variable.space === 'output' && variable.slot) outputs[variable.slot] = readVariable(variable);
  if (shader.returnSlot) outputs[shader.returnSlot] = values[last];
  return { state: result, outputs, trace: { shader, nodes, values, inputs: sources, control, call: Int32Array.from(owner), calls, steps } };
}
