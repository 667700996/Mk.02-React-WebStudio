/**
 * # Derivative
 *
 * Writes the derivative of a shader, which is a shader again. Nothing is approximated and nothing is tried out: beside each statement
 * comes one that says how its value moves when the particle does, by the rules of school. The product rule for a product, the chain rule
 * for a call, zero for a `floor`, which is level wherever it is not broken.
 *
 * The derivative is taken along a direction. For `f(x)` there is an `f_along(x, dx)`, which tells how far the result moves while `x`
 * moves by `dx`. The particle's own direction is a new uniform. Or, where age and seed do not matter, it takes their place in the
 * particle: see `carry`.
 */

import { type, type Builtin, type Expr, type Func, type Operator, type Shader, type Statement, type Type, type Variable } from './ir.ts';

/** The uniform that says in which direction the particle is moved. */
export const ALONG = 'own.along';

const nowhere = { start: 0, end: 0 };
const isFloat = (of: Type) => of.scalar === 'f32';

const constant = (value: number, like: Type): Expr => ({ ...nowhere, op: 'const', type: like, value: Array<number>(like.size).fill(value) });
const zero = (like: Type) => constant(0, like);
const binary = (operator: Operator, left: Expr, right: Expr): Expr => ({ ...nowhere, op: 'binary', operator, type: left.type, left, right });
const builtin = (name: Builtin, ...args: Expr[]): Expr => ({ ...nowhere, op: 'builtin', name, type: name === 'dot' ? type('f32') : args[0].type, args });

const pack = (xy: Expr, zw: Expr): Expr => ({ ...nowhere, op: 'construct', type: type('f32', 4), parts: [xy, zw] });
const half = (of: Expr): Expr => ({ ...nowhere, op: 'swizzle', type: type('f32', 2), of, indices: [0, 1] });

/** Sums and products in which a missing part is zero, and stays unwritten. */
const plus = (a: Expr | null, b: Expr | null) => (a && b ? binary('+', a, b) : a ?? b);
const minus = (a: Expr | null, b: Expr | null): Expr | null => (a && b ? binary('-', a, b) : b ? { ...nowhere, op: 'negate', type: b.type, of: b } : a);
const times = (a: Expr | null, b: Expr) => a && binary('*', a, b);

/** The derivative of `shader`: the same inputs and one direction, and for the result the way it moves. */
export const derive = (shader: Shader) => differentiate(shader, false);

/**
 * A particle and a short way from it, (x, y, dx, dy), and one step of `shader` for both: where it goes, and what becomes of the way. Run
 * again on its own result it follows the chain rule by itself.
 */
export const carry = (shader: Shader) => differentiate(shader, true);

function differentiate(shader: Shader, carried: boolean): Shader {
  if (shader.stage !== 'update') throw new RangeError('Only shaders that move particles are derived');
  const direction: Variable = { name: ALONG, type: type('f32', 4), space: 'uniform', offset: Math.ceil(shader.uniformSize / 16) * 16, constant: true };
  const given: Expr = { ...nowhere, op: 'read', type: direction.type, variable: direction };
  /** The way the particle is moved, at a place where `particle` is read. */
  const own = (particle: Expr) => (carried ? pack({ ...nowhere, op: 'swizzle', type: type('f32', 2), of: particle, indices: [2, 3] }, constant(0, type('f32', 2))) : given);
  /** What is kept of a new particle and the way it moves. */
  const result = (value: Expr) => {
    const moves = along(value) ?? zero(value.type);
    return carried ? pack(half(value), half(moves)) : moves;
  };
  const buffer = shader.resources.find(({ space }) => space === 'storage');
  const id = shader.interface.find(({ space }) => space === 'index');
  const index: Expr | undefined = id && { ...nowhere, op: 'swizzle', type: type('u32'), of: { ...nowhere, op: 'read', type: id.type, variable: id }, indices: [0] };
  const leave: Statement | undefined = carried || !buffer || !index ? undefined : { ...nowhere, op: 'store', variable: buffer, index, value: given };
  const moved = new Map<Variable, Variable>();
  const derived = new Map<Func, Func>();

  /** How a variable moves is kept in another. Only what holds real numbers moves at all. */
  function movedOf(variable: Variable): Variable {
    let other = moved.get(variable);
    if (!other) moved.set(variable, (other = { ...variable, name: `${variable.name}_along`, constant: false }));
    return other;
  }

  /** The rule for each kind of expression. Null is zero. */
  function along(expr: Expr): Expr | null {
    if (!isFloat(expr.type)) return null;
    const { type: of } = expr;
    switch (expr.op) {
      case 'const': return null;
      case 'element': return own(expr);
      case 'read':
        if (expr.variable.space === 'input') return own(expr);
        return expr.variable.space === 'local' ? { ...expr, variable: movedOf(expr.variable) } : null;
      case 'swizzle': case 'negate': {
        const inner = along(expr.of);
        return inner && { ...expr, of: inner };
      }
      case 'construct': {
        const parts = expr.parts.map(along);
        return parts.some(Boolean) ? { ...expr, parts: parts.map((part, i) => part ?? zero({ ...expr.parts[i].type, scalar: 'f32' })) } : null;
      }
      case 'binary': {
        const { left, right } = expr;
        const [a, b] = [along(left), along(right)];
        switch (expr.operator) {
          case '+': return plus(a, b);
          case '-': return minus(a, b);
          case '*': return plus(times(a, right), times(b, left));
          // Of a quotient q = a / b: how a moves, less what b's moving took, over b.
          case '/': {
            const whole = minus(a, times(b, expr));
            return whole && binary('/', whole, right);
          }
          default: return null;
        }
      }
      case 'call': {
        if (!expr.args.some(along)) return null;
        return { ...expr, callee: deriveFunction(expr.callee), args: [...expr.args, ...expr.args.filter((arg) => isFloat(arg.type)).map((arg) => along(arg) ?? zero(arg.type))] };
      }
      case 'builtin': {
        const { args } = expr;
        const [x, y, t] = args;
        const [a, b, c] = args.map(along);
        switch (expr.name) {
          case 'fract': return a;
          case 'exp': return times(a, expr);
          case 'sin': return times(a, builtin('cos', x));
          case 'cos': return minus(null, times(a, builtin('sin', x)));
          case 'sqrt': return a && binary('/', a, binary('*', constant(2, of), expr));
          case 'length': return a && binary('/', builtin('dot', a, x), expr);
          case 'dot': return plus(a && builtin('dot', a, y), b && builtin('dot', b, x));
          // step(x, y) is 1 where x is no larger than y, and so tells which of the two was taken.
          case 'abs': return times(a, binary('-', binary('*', constant(2, of), builtin('step', zero(of), x)), constant(1, of)));
          case 'min': return plus(times(a, builtin('step', x, y)), times(b, binary('-', constant(1, of), builtin('step', x, y))));
          case 'max': return plus(times(a, binary('-', constant(1, of), builtin('step', x, y))), times(b, builtin('step', x, y)));
          // The way of each argument appears once in every rule, or nested calls would double the text each time.
          case 'mix': return plus((a || b) && builtin('mix', a ?? zero(of), b ?? zero(of), t), times(c, binary('-', y, x)));
          // t²(3 − 2t), where t is how far the third lies between the first two. Its slope is 6t(1 − t), and 0 outside.
          case 'smoothstep': {
            const span = binary('-', y, x);
            const part = builtin('min', builtin('max', binary('/', binary('-', t, x), span), zero(of)), constant(1, of));
            const rest = binary('-', constant(1, of), part);
            const moves = minus(minus(c, times(a, rest)), times(b, part));
            return times(moves && binary('/', moves, span), binary('*', constant(6, of), binary('*', part, rest)));
          }
          case 'select': return (a || b) && builtin('select', a ?? zero(of), b ?? zero(of), t);
          default: return null; // `floor` and `step` are level between their jumps.
        }
      }
      default: return null;
    }
  }

  function statements(body: Statement[], entry: boolean): Statement[] {
    return body.flatMap((statement, at): Statement[] => {
      switch (statement.op) {
        case 'set': {
          const { variable, value } = statement;
          if (variable.space === 'output') return [{ ...statement, value: result(value) }];
          // The old value may still be needed to tell how the new one moves, so that comes first.
          return isFloat(variable.type) ? [{ ...statement, variable: movedOf(variable), value: along(value) ?? zero(value.type) }, statement] : [statement];
        }
        case 'store': return [{ ...statement, value: result(statement.value) }];
        case 'if': return [{ ...statement, then: statements(statement.then, entry), otherwise: statements(statement.otherwise, entry) }];
        case 'return': {
          // A particle left alone moves just as it is moved.
          if (entry) return leave && body[at - 1]?.op !== 'store' ? [leave, statement] : [statement];
          if (!statement.value) return [statement];
          return [{ ...statement, value: along(statement.value) ?? zero(statement.value.type) }];
        }
      }
    });
  }

  function deriveFunction(func: Func): Func {
    let made = derived.get(func);
    if (!made) {
      made = {
        ...func,
        name: `${func.name}_along`,
        params: [...func.params, ...func.params.filter((param) => isFloat(param.type)).map(movedOf)],
        body: statements(func.body, false),
      };
      derived.set(func, made);
    }
    return made;
  }

  const entry: Func = { ...shader.entry, body: statements(shader.entry.body, true) };
  return {
    ...shader,
    functions: [...shader.functions.filter((func) => func !== shader.entry), ...derived.values(), entry],
    entry,
    ...(!carried && { uniforms: [...shader.uniforms, direction], uniformSize: direction.offset + 16 }),
  };
}

/** The shader without the `if` in which `callee` is called: what happens there does not happen. */
export function without(shader: Shader, callee: string): Shader {
  const calls = (part: unknown): boolean =>
    typeof part === 'object' && part !== null && ((part as Expr).op === 'call' && (part as { callee: Func }).callee.name === callee || Object.entries(part).some(([key, value]) => key !== 'callee' && key !== 'variable' && calls(value)));
  const body = shader.entry.body.filter((statement) => !(statement.op === 'if' && calls(statement)));
  if (body.length !== shader.entry.body.length - 1) throw new RangeError(`Not one \`if\` calls ${callee}`);
  const entry = { ...shader.entry, body };
  return { ...shader, entry, functions: shader.functions.map((func) => (func === shader.entry ? entry : func)) };
}
