/**
 * # Exact
 *
 * Turns a shader into one that computes the same in whole numbers alone. Every float becomes the `uint` with its bits, every operation on
 * floats a call to `integers.ts`, and not one float is left, not even at the door: buffers and uniforms hold the same bytes and are only
 * read differently.
 *
 * What comes out is an ordinary shader. The writer gives it to WebGL2 or WebGPU, the interpreter and WebAssembly run it too, and since
 * neither language leaves anything open about whole numbers, they must all agree, on any device. What they agree on is what the original
 * gives on a processor, which rounds by the book.
 */

import { bitsOf } from './elementary.ts';
import { compileGlsl } from './glsl.ts';
import { wholeNumbers } from './integers.ts';
import { componentwise, operate } from './interpret.ts';
import { type, type Builtin, type Expr, type Func, type Operator, type Scalar, type Shader, type Statement, type Type, type Variable } from './ir.ts';
import { reachable } from './write.ts';

const NOWHERE = { start: 0, end: 0 };
const WORD = type('u32');
const BOOL = type('bool');
const SIGN = 2 ** 31;

/** The library's function for each operation on floats. */
const CALLS = {
  '+': 'add', '*': 'mul', '/': 'div', floor: 'down', sqrt: 'root', min: 'least', max: 'most', exp: 'power', sin: 'sine', cos: 'cosine',
} as const;
type Called = keyof typeof CALLS;

let library: Map<string, Func> | null = null;
/** Read once, when it is first needed. */
function helper(name: string): Func {
  library ??= new Map(compileGlsl(wholeNumbers).functions.map((func) => [func.name, func]));
  return library.get(name)!;
}

const asWord = ({ scalar, size }: Type) => type(scalar === 'f32' ? 'u32' : scalar, size);
const constant = (value: number, scalar: Scalar = 'f32'): Expr => ({ ...NOWHERE, op: 'const', type: type(scalar), value: [value] });
/** A float that is known already, or null. */
const known = (expr: Expr) => (expr.op === 'const' && expr.type.scalar === 'f32' ? expr.value[0] : null);
/** Until it is used a constant stays a float, so that what is known can be worked out here. */
const raw = (expr: Expr): Expr => (expr.op === 'const' && expr.type.scalar === 'f32' ? { ...expr, type: asWord(expr.type), value: expr.value.map(bitsOf) } : expr);

const split = (expr: Expr): Expr[] =>
  expr.type.size === 1 ? [expr] : Array.from({ length: expr.type.size }, (_, i): Expr => ({ ...NOWHERE, op: 'swizzle', of: expr, indices: [i], type: type(expr.type.scalar) }));

function join(parts: Expr[]): Expr {
  const words = parts.map(raw);
  const whole = type(words[0].type.scalar, words.length);
  if (words.length === 1) return words[0];
  if (words.every((part) => part.op === 'const')) return { ...NOWHERE, op: 'const', type: whole, value: words.flatMap((part) => (part.op === 'const' ? part.value : [])) };
  return { ...NOWHERE, op: 'construct', parts: words, type: whole };
}

export function exactly(shader: Shader): Shader {
  const variables = new Map<Variable, Variable>();
  const reread = (variable: Variable): Variable => {
    let word = variables.get(variable);
    if (!word) variables.set(variable, (word = { ...variable, type: asWord(variable.type) }));
    return word;
  };
  const functions = new Map<Func, Func>();
  /** How often each variable is set. All of them are set where they are declared, and a parameter by its caller. */
  const assignments = new Map<Variable, number>();
  /** Variables that are set once, to something known. */
  const constants = new Map<Variable, Expr[]>();
  /** Where the statements go that are written at the moment. */
  let out: Statement[] = [];
  let names = 0;

  /** Computes something once, whatever is made of it. */
  function keep(value: Expr): Expr {
    const variable: Variable = { name: `n${names++}`, type: value.type, space: 'local', offset: 0, constant: true };
    out.push({ ...NOWHERE, op: 'set', variable, indices: null, value });
    return { ...NOWHERE, op: 'read', variable, type: value.type };
  }
  const binary = (operator: Operator, left: Expr, right: Expr, result = WORD) => keep({ ...NOWHERE, op: 'binary', operator, left: raw(left), right: raw(right), type: result });
  const call = (name: string, ...args: Expr[]): Expr => {
    const callee = helper(name);
    return keep({ ...NOWHERE, op: 'call', callee, args: args.map(raw), type: callee.returns! });
  };
  const convert = (of: Expr, to: Scalar) => keep({ ...NOWHERE, op: 'convert', of, type: type(to) });
  const not = (of: Expr) => keep({ ...NOWHERE, op: 'not', of, type: BOOL });
  const or = (left: Expr, right: Expr) => binary('||', left, right, BOOL);

  // ── Floats, one at a time ──

  function compute(what: Called, ...args: Expr[]): Expr {
    const values = args.map(known);
    if (values.every((value) => value !== null)) {
      return constant(what === '+' || what === '*' || what === '/' ? operate(what, values[0], values[1], 'f32') : (componentwise[what] as (...of: number[]) => number)(...values));
    }
    if (what === '*' && values[0] === 1) return args[1];
    if ((what === '*' || what === '/') && values[1] === 1) return args[0];
    if (what === '+' && Object.is(values[1], -0)) return args[0]; // +0 would change a −0.
    return call(CALLS[what], ...args);
  }
  const add = (a: Expr, b: Expr) => compute('+', a, b);
  const times = (a: Expr, b: Expr) => compute('*', a, b);
  const negative = (a: Expr) => (known(a) === null ? binary('^', a, constant(SIGN, 'u32')) : constant(-known(a)!));
  const minus = (a: Expr, b: Expr) => add(a, negative(b));
  const below = (a: Expr, b: Expr) => call('below', a, b);
  const same = (a: Expr, b: Expr) => call('same', a, b);
  const dot = (a: Expr[], b: Expr[]) => a.map((x, i) => times(x, b[i])).reduce(add);

  /** 1 where the condition holds, and 0. */
  const one = (condition: Expr) => binary('&', binary('-', constant(0, 'u32'), convert(condition, 'u32')), constant(1));

  function compare(operator: Operator, a: Expr, b: Expr): Expr {
    switch (operator) {
      case '<': return below(a, b);
      case '>': return below(b, a);
      case '<=': return or(below(a, b), same(a, b));
      case '>=': return or(below(b, a), same(a, b));
      case '==': return same(a, b);
      default: return not(same(a, b));
    }
  }

  function builtin(name: Builtin, x: Expr, y: Expr, z: Expr): Expr {
    switch (name) {
      case 'abs': return known(x) === null ? binary('&', x, constant(SIGN - 1, 'u32')) : constant(Math.abs(known(x)!));
      case 'fract': return minus(x, compute('floor', x));
      case 'step': return one(not(below(y, x)));
      // Step by step what the interpreter does.
      case 'mix': return add(x, times(minus(y, x), z));
      case 'smoothstep': {
        const t = compute('min', compute('max', compute('/', minus(z, x), minus(y, x)), constant(0)), constant(1));
        return times(times(t, t), minus(constant(3), times(constant(2), t)));
      }
      // Where all bits of the mask are set, turning over what differs gives the other number.
      case 'select': return binary('^', x, binary('&', binary('^', x, y), binary('-', constant(0, 'u32'), convert(z, 'u32'))));
      case 'min': case 'max': return compute(name, x, y);
      case 'floor': case 'sqrt': case 'exp': case 'sin': case 'cos': return compute(name, x);
      default: throw new RangeError(`${name} joins its components`);
    }
  }

  function converted(of: Expr, from: Scalar, to: Scalar): Expr {
    if (from === 'f32') return call(to === 'u32' ? 'toUint' : 'toInt', of);
    if (to !== 'f32') return convert(of, to);
    return from === 'bool' ? one(of) : call(from === 'u32' ? 'fromUint' : 'fromInt', of);
  }

  // ── The tree ──

  /** The components of an expression, each of them a variable's or a constant. */
  function parts(expr: Expr): Expr[] {
    const { scalar } = expr.type;
    switch (expr.op) {
      case 'const':
        return expr.value.map((value) => constant(value, scalar));
      case 'read':
        return constants.get(expr.variable) ?? split({ ...expr, variable: reread(expr.variable), type: asWord(expr.type) });
      case 'element':
        return split({ ...expr, variable: reread(expr.variable), index: join(parts(expr.index)), type: asWord(expr.type) });
      case 'swizzle': {
        const of = parts(expr.of);
        return expr.indices.map((i) => of[i]);
      }
      case 'negate':
        return parts(expr.of).map((part) => (scalar === 'f32' ? negative(part) : keep({ ...NOWHERE, op: 'negate', of: part, type: type(scalar) })));
      case 'not':
        return parts(expr.of).map(not);
      case 'convert':
        return parts(expr.of).map((part) => converted(part, expr.of.type.scalar, scalar));
      case 'construct':
        return expr.parts.flatMap(parts);
      case 'call':
        return split(keep({ ...NOWHERE, op: 'call', callee: rewrite(expr.callee), args: expr.args.map((arg) => join(parts(arg))), type: asWord(expr.type) }));
      case 'binary': {
        const { operator } = expr;
        const [left, right] = [parts(expr.left), parts(expr.right)];
        return left.map((a, i) => {
          const b = right[i];
          if (expr.left.type.scalar !== 'f32') return binary(operator, a, b, type(scalar));
          return scalar === 'bool' ? compare(operator, a, b) : operator === '-' ? minus(a, b) : compute(operator as '+' | '*' | '/', a, b);
        });
      }
      case 'builtin': {
        const args = expr.args.map(parts);
        if (expr.name === 'any') return [args[0].reduce(or)];
        if (expr.name === 'dot') return [dot(args[0], args[1])];
        if (expr.name === 'length') return [compute('sqrt', dot(args[0], args[0]))];
        return args[0].map((x, i) => builtin(expr.name, x, args[1]?.[i], args[2]?.[i]));
      }
      case 'texel':
        throw new RangeError('A texture belongs to a drawing stage, which is not rewritten');
    }
  }

  function block(statements: Statement[]): Statement[] {
    const outer = out;
    const mine: Statement[] = (out = []);
    for (const statement of statements) {
      switch (statement.op) {
        case 'set': {
          const { variable, indices } = statement;
          const value = parts(statement.value);
          if (variable.space === 'local' && assignments.get(variable) === 1 && value.every((part) => part.op === 'const')) constants.set(variable, value);
          else mine.push({ ...statement, variable: reread(variable), indices, value: join(value) });
          break;
        }
        case 'store':
          mine.push({ ...statement, variable: reread(statement.variable), index: join(parts(statement.index)), value: join(parts(statement.value)) });
          break;
        case 'return':
          mine.push({ ...statement, value: statement.value && join(parts(statement.value)) });
          break;
        case 'if': {
          const condition = join(parts(statement.condition));
          mine.push({ ...statement, condition, then: block(statement.then), otherwise: block(statement.otherwise) });
        }
      }
    }
    out = outer;
    return mine;
  }

  function rewrite(func: Func): Func {
    const done = functions.get(func);
    if (done) return done;
    const assigned = (variable: Variable) => assignments.set(variable, (assignments.get(variable) ?? 0) + 1);
    const count = (statements: Statement[]): void => statements.forEach((statement) => {
      if (statement.op === 'set') assigned(statement.variable);
      if (statement.op === 'if') [statement.then, statement.otherwise].forEach(count);
    });
    func.params.forEach(assigned);
    count(func.body);
    const words: Func = { ...func, params: func.params.map(reread), returns: func.returns && asWord(func.returns), body: block(func.body) };
    functions.set(func, words);
    return words;
  }

  const entry = rewrite(shader.entry);
  return {
    ...shader, functions: reachable(entry), entry,
    interface: shader.interface.map(reread), uniforms: shader.uniforms.map(reread), resources: shader.resources.map(reread),
  };
}
