/**
 * # Expression graph
 *
 * One number, and all the arithmetic behind it, as a graph in which nothing appears twice. A node is an operation on earlier nodes. Asked
 * for one that exists, the graph gives back the old one, so two ways of writing the same computation arrive at the same number: comparing
 * two programs, however large, is comparing two integers.
 *
 * For that, what is equal must also look equal, and each node is brought into one chosen form first. Only rules that hold to the last bit
 * are used: a + b is b + a in 32-bit arithmetic, but (a + b) + c is *not* a + (b + c), and x + 0 is not x if x is −0. A NaN counts as a
 * NaN, whatever its bits: both languages leave those open.
 */

import { cast, componentwise, operate } from './interpret.ts';
import type { Operator, Scalar } from './ir.ts';

export type NodeOp =
  | 'const' | 'input' | '+' | '*' | '/' | '&' | '|' | '^' | '<<' | '>>' | '<' | '<=' | '==' | 'and' | 'or' | 'not'
  | 'negate' | 'convert' | 'select' | 'floor' | 'abs' | 'exp' | 'sin' | 'cos' | 'sqrt' | 'min' | 'max';

/** `value` is a constant's; `name` an input's. The arguments are positions of earlier nodes. */
export type GraphNode = { op: NodeOp; scalar: Scalar; args: readonly number[]; value: number; name: string };

export type Graph = ReturnType<typeof createGraph>;

/** Nodes a graph may have. The field's has about 3,900. */
const LARGEST = 60_000;

const powerOfTwo = (value: number) => value > 0 && Number.isInteger(Math.log2(value)) && value > 2 ** -120 && value < 2 ** 120;

export function createGraph() {
  const nodes: GraphNode[] = [];
  const known = new Map<string, number>();

  function make(op: NodeOp, scalar: Scalar, args: readonly number[], value = 0, name = ''): number {
    const key = `${op} ${scalar} ${args.join()} ${Object.is(value, -0) ? '-0' : value} ${name}`;
    let id = known.get(key);
    if (id === undefined) {
      if (nodes.length >= LARGEST) throw new RangeError('Too large to follow');
      id = nodes.push({ op, scalar, args, value, name }) - 1;
      known.set(key, id);
    }
    return id;
  }

  const constant = (value: number, scalar: Scalar) => make('const', scalar, [], value);
  const input = (name: string, scalar: Scalar) => make('input', scalar, [], 0, name);
  const valueOf = (id: number) => (nodes[id].op === 'const' ? nodes[id].value : null);
  const sorted = (a: number, b: number) => (a < b ? [a, b] : [b, a]);
  const opposite = (id: number) => (nodes[id].op === 'negate' ? nodes[id].args[0] : null);

  /** A node whose arguments may all be known already, in which case so is its value. */
  function fold(op: NodeOp, scalar: Scalar, args: readonly number[]): number {
    const node: GraphNode = { op, scalar, args, value: 0, name: '' };
    return args.every((arg) => nodes[arg].op === 'const') ? constant(compute(node, (arg) => nodes[arg].value, nodes), scalar) : make(op, scalar, args);
  }

  function negate(a: number): number {
    return opposite(a) ?? fold('negate', nodes[a].scalar, [a]);
  }

  /** A factor without its sign, and whether it had one. */
  function unsigned(a: number): [number, boolean] {
    const inner = opposite(a);
    if (inner !== null) return [inner, true];
    const value = valueOf(a);
    return value !== null && (value < 0 || Object.is(value, -0)) ? [constant(-value, 'f32'), true] : [a, false];
  }

  function add(a: number, b: number): number {
    const { scalar } = nodes[a];
    // The one number that adding never changes is −0, since 0 + −0 is 0.
    if (scalar === 'f32' && Object.is(valueOf(a), -0)) return b;
    if (scalar === 'f32' && Object.is(valueOf(b), -0)) return a;
    if (a === b && scalar === 'f32') return multiply(a, constant(2, 'f32'));
    return fold('+', scalar, sorted(a, b));
  }

  function multiply(a: number, b: number): number {
    const { scalar } = nodes[a];
    if (scalar !== 'f32') return fold('*', scalar, sorted(a, b));
    const [x, minusX] = unsigned(a);
    const [y, minusY] = unsigned(b);
    // Rounding is the same on both sides of zero, so a sign can wait until the end.
    const size = valueOf(x) === 1 ? y : valueOf(y) === 1 ? x : fold('*', 'f32', sorted(x, y));
    return minusX === minusY ? size : negate(size);
  }

  function divide(a: number, b: number): number {
    const [x, minusX] = unsigned(a);
    const [y, minusY] = unsigned(b);
    const by = valueOf(y);
    // One over a power of two is exact, so multiplying by it rounds the very same number.
    const size = by !== null && powerOfTwo(by) ? multiply(x, constant(1 / by, 'f32')) : fold('/', 'f32', [x, y]);
    return minusX === minusY ? size : negate(size);
  }

  function not(a: number): number {
    return nodes[a].op === 'not' ? nodes[a].args[0] : fold('not', 'bool', [a]);
  }

  /** `and` and `or` of any number of parts, flat, sorted, and each part once. */
  function join(op: 'and' | 'or', parts: number[]): number {
    const ends = op === 'or' ? 1 : 0;
    // Parts that exclude each other settle it.
    const all = [...new Set(parts.flatMap((part) => (nodes[part].op === op ? nodes[part].args : [part])))].filter((part) => valueOf(part) !== 1 - ends).sort((a, b) => a - b);
    if (all.some((part) => valueOf(part) === ends || all.includes(not(part)))) return constant(ends, 'bool');
    return all.length === 0 ? constant(1 - ends, 'bool') : all.length === 1 ? all[0] : make(op, 'bool', all);
  }

  function binary(operator: Operator, a: number, b: number): number {
    const { scalar } = nodes[a];
    switch (operator) {
      case '+': return add(a, b);
      case '-': return scalar === 'f32' ? add(a, negate(b)) : add(a, multiply(b, constant(cast(-1, scalar, 'i32'), scalar)));
      case '*': return multiply(a, b);
      case '/': return divide(a, b);
      case '<': return fold('<', 'bool', [a, b]);
      case '>': return fold('<', 'bool', [b, a]);
      // Not `not (b < a)`, which a NaN would make true. Integers have none.
      case '<=': return scalar === 'f32' ? fold('<=', 'bool', [a, b]) : not(fold('<', 'bool', [b, a]));
      case '>=': return binary('<=', b, a);
      case '==': return fold('==', 'bool', sorted(a, b));
      case '!=': return not(fold('==', 'bool', sorted(a, b)));
      case '&&': return join('and', [a, b]);
      case '||': return join('or', [a, b]);
      case '^^': return join('or', [join('and', [a, not(b)]), join('and', [not(a), b])]);
      case '&': case '|': case '^': return fold(operator, scalar, sorted(a, b));
      case '<<': case '>>': return fold(operator, scalar, [a, b]);
    }
  }

  function select(condition: number, yes: number, no: number): number {
    const decided = valueOf(condition);
    if (decided !== null) return decided ? yes : no;
    if (yes === no) return yes;
    if (nodes[condition].op === 'not') return select(nodes[condition].args[0], no, yes);
    if (nodes[yes].scalar === 'bool') return join('or', [join('and', [condition, yes]), join('and', [not(condition), no])]);
    return make('select', nodes[yes].scalar, [condition, yes, no]);
  }

  function convert(a: number, to: Scalar): number {
    const { op, scalar, args } = nodes[a];
    if (scalar === to) return a;
    // Between the two integer types only the reading of the bits changes, and changes back.
    if (op === 'convert' && to === 'u32' && scalar === 'i32' && nodes[args[0]].scalar === 'u32') return args[0];
    if (op === 'convert' && to === 'i32' && scalar === 'u32' && nodes[args[0]].scalar === 'i32') return args[0];
    return fold('convert', to, [a]);
  }

  /** The built-in functions, taken apart the way both engines compute them. */
  const minus = (a: number, b: number) => binary('-', a, b);
  const number = (value: number) => constant(Math.fround(value), 'f32');
  const functions = {
    floor: (x: number) => (nodes[x].op === 'floor' ? x : fold('floor', 'f32', [x])),
    abs: (x: number) => fold('abs', 'f32', [unsigned(x)[0]]),
    fract: (x: number) => minus(x, functions.floor(x)),
    exp: (x: number) => fold('exp', 'f32', [x]),
    sin: (x: number) => fold('sin', 'f32', [x]),
    cos: (x: number) => fold('cos', 'f32', [x]),
    sqrt: (x: number) => fold('sqrt', 'f32', [x]),
    min: (a: number, b: number) => (a === b ? a : fold('min', nodes[a].scalar, sorted(a, b))),
    max: (a: number, b: number) => (a === b ? a : fold('max', nodes[a].scalar, sorted(a, b))),
    step: (edge: number, x: number) => select(binary('<', x, edge), number(0), number(1)),
    mix: (a: number, b: number, t: number) => add(a, multiply(minus(b, a), t)),
    smoothstep(low: number, high: number, x: number): number {
      const t = functions.min(functions.max(divide(minus(x, low), minus(high, low)), number(0)), number(1));
      return multiply(multiply(t, t), minus(number(3), multiply(number(2), t)));
    },
    select: (no: number, yes: number, condition: number) => select(condition, yes, no),
  };

  return { nodes: nodes as readonly GraphNode[], constant, input, binary, negate, not, any: (parts: number[]) => join('or', parts), select, convert, functions };
}

/** What a node gives, from what its arguments gave. The arithmetic is the interpreter's own. */
function compute({ op, scalar, args, value }: GraphNode, of: (arg: number) => number, nodes: readonly GraphNode[]): number {
  const [a, b] = args.map(of);
  switch (op) {
    case 'const': case 'input': return value;
    case 'negate': return scalar === 'f32' ? -a : -a | 0;
    case 'not': return a ? 0 : 1;
    case 'and': return args.every(of) ? 1 : 0;
    case 'or': return args.some(of) ? 1 : 0;
    case 'select': return of(args[a ? 1 : 2]);
    case 'convert': return cast(a, scalar, nodes[args[0]].scalar);
    case 'floor': case 'abs': case 'exp': case 'sin': case 'cos': case 'sqrt': return componentwise[op](a);
    case 'min': case 'max': return componentwise[op](a, b);
    default: return operate(op, a, b, nodes[args[0]].scalar);
  }
}

/** Runs the graph for given inputs: what each node comes to. Nodes only refer back, so one pass will do. */
export function evaluate({ nodes }: Pick<Graph, 'nodes'>, inputs: Readonly<Record<string, number>>): number[] {
  const values: number[] = [];
  for (const node of nodes) values.push(node.op === 'input' ? cast(inputs[node.name], node.scalar, node.scalar) : compute(node, (arg) => values[arg], nodes));
  return values;
}
