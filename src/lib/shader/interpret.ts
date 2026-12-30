/**
 * # Shader interpreter
 *
 * Runs one invocation of a shader and forgets nothing. Every expression evaluated becomes an
 * event that holds its value and the events it was computed from, so the finished trace is a
 * graph: forwards it replays the run, backwards it answers why a number is what it is.
 *
 * Arithmetic has the GPU's 32 bits, not JavaScript's 64: every result is rounded as it is
 * produced, and for + − × ÷ a double rounded once gives exactly the 32-bit answer. This is not
 * pedantry. The noise in this site's shader multiplies by 0.142857142857, which lies just above
 * one seventh in 32 bits and just below it in 64; for 5 of its 289 hash values that picks another
 * gradient, and a port in double precision is pixels off within a second.
 *
 * The last bit is still the GPU's own: both languages let it fuse a product with a sum, or divide
 * a little less than exactly.
 */

import { LAST_SIGNED, LAST_UNSIGNED, type Expr, type Func, type Operator, type Scalar, type Shader, type Statement, type Type, type Variable } from './ir.ts';

type Values = readonly number[];

/**
 * After an `if`, each variable its branches could have written passes through a join. A value is
 * then known to depend on the condition even when the branch that would have changed it was not
 * taken, a dependence that a plain record of what ran cannot show.
 */
type Join = { op: 'join'; start: number; end: number };

export type TraceNode = Expr | Statement | Join;

export type Call = { func: Func; /** Index of the calling call, or −1. */ parent: number; /** Event of each argument. */ args: number[] };

export type Trace = {
  shader: Shader;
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
  /** The one texture a shader here reads: its size, and what it holds at a whole-numbered place. */
  texture?: { width: number; height: number; at(x: number, y: number): Values };
};

const f32 = Math.fround;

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
  exp: (x: number) => f32(Math.exp(x)),
  sin: (x: number) => f32(Math.sin(x)),
  cos: (x: number) => f32(Math.cos(x)),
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
} as const;

/** Variables a list of statements may assign, nested branches included. */
const assigned = new WeakMap<Statement, Variable[]>();
function assignedBy(statement: Statement): Variable[] {
  if (statement.op === 'set') return [statement.variable];
  if (statement.op !== 'if') return [];
  let found = assigned.get(statement);
  if (!found) {
    found = [...new Set([...statement.then, ...statement.otherwise].flatMap(assignedBy))];
    assigned.set(statement, found);
  }
  return found;
}

const returns = (statements: Statement[]): boolean =>
  statements.some((statement) => statement.op === 'return' || (statement.op === 'if' && (returns(statement.then) || returns(statement.otherwise))));

const zeros = ({ size }: Type) => Array<number>(size).fill(0);

export type Run = {
  /** The particle's new state, from a shader that updates one. */
  state: number[];
  /** What it hands on to the pipeline, by slot. */
  outputs: Record<string, Values>;
  trace: Trace;
};

/** Runs `shader` once, and keeps the full trace. */
export function interpret(shader: Shader, { uniforms, state = [], index = 0, inputs = {}, texture }: Invocation): Run {
  const nodes: TraceNode[] = [];
  const values: Values[] = [];
  const sources: number[][] = [];
  const control: number[] = [];
  const owner: number[] = [];
  const calls: Call[] = [];
  const steps: number[] = [];

  /** The event that last wrote each variable. A language without recursion needs no stack of these. */
  const written = new Map<Variable, number>();
  let deciding = -1;
  let current = -1;
  const particle = (at: number) => Array.from({ length: 4 }, (_, k) => state[at * 4 + k]);
  let result = particle(index);

  function record(node: TraceNode, value: Values, from: number[]): number {
    nodes.push(node);
    values.push(value);
    sources.push(from);
    control.push(deciding);
    owner.push(current);
    return nodes.length - 1;
  }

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

  function evaluate(expr: Expr): number {
    switch (expr.op) {
      case 'const':
        return record(expr, expr.value, []);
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
        if ((expr.operator === '&&' && !values[left][0]) || (expr.operator === '||' && values[left][0])) {
          return record(expr, values[left], [left]);
        }
        const right = evaluate(expr.right);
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
        const args = expr.args.map(evaluate);
        const returned = invoke(expr.callee, args);
        return record(expr, values[returned], [returned]);
      }
    }
  }

  /** Runs a function body and returns the event of its `return`, or −1 when it returns nothing. */
  function invoke(func: Func, args: number[]): number {
    const outer = [current, deciding] as const;
    calls.push({ func, parent: current, args });
    current = calls.length - 1;
    func.params.forEach((param, i) => {
      if (param.space === 'local') written.set(param, args[i]);
    });
    const returned = run(func.body);
    [current, deciding] = outer;
    return returned ?? -1;
  }

  /** Returns the event of the `return` that ended the block, or null when it ran to its end. */
  function run(statements: Statement[]): number | null {
    for (const statement of statements) {
      switch (statement.op) {
        case 'set': {
          const { variable, indices } = statement;
          const value = evaluate(statement.value);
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
          steps.push(event);
          written.set(variable, event);
          if (variable.space === 'output') result = [...next];
          break;
        }
        case 'store': {
          const at = evaluate(statement.index);
          const value = evaluate(statement.value);
          if (values[at][0] !== index) throw new RangeError('A particle may only write itself');
          steps.push(record(statement, values[value], [value, at]));
          result = [...values[value]];
          break;
        }
        case 'return': {
          const value = statement.value ? evaluate(statement.value) : null;
          const event = record(statement, value === null ? [] : values[value], value === null ? [] : [value]);
          steps.push(event);
          return event;
        }
        case 'if': {
          const outer = deciding;
          const condition = evaluate(statement.condition);
          const event = record(statement, values[condition], [condition]);
          steps.push(event);
          deciding = event;
          const returned = run(values[condition][0] ? statement.then : statement.otherwise);
          if (returned !== null) return returned;
          for (const variable of assignedBy(statement)) {
            const before = written.get(variable);
            if (before !== undefined) written.set(variable, record({ op: 'join', start: statement.start, end: statement.end }, values[before], [before]));
          }
          // Whatever follows an `if` that could have returned happens only because it did not.
          if (!returns([statement])) deciding = outer;
          break;
        }
      }
    }
    return null;
  }

  const last = invoke(shader.entry, []);
  const outputs: Run['outputs'] = {};
  for (const variable of shader.interface) if (variable.space === 'output' && variable.slot) outputs[variable.slot] = readVariable(variable);
  if (shader.returnSlot) outputs[shader.returnSlot] = values[last];
  return { state: result, outputs, trace: { shader, nodes, values, inputs: sources, control, call: Int32Array.from(owner), calls, steps } };
}
