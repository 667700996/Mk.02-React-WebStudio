/**
 * # Twice the digits
 *
 * Look closer and closer into a picture, and one day it falls into blocks. The shader is not at fault: neighbouring pixels have got
 * places that 24 bits cannot tell apart. No GPU of the web has longer numbers. So this writes the visitor's shader anew, with a pair of
 * floats wherever it says float (see `pairs.ts`), and the same GPU then computes it with 48 bits.
 *
 * Every vector is taken apart and every step gets a line of its own. That is long, but simple: what comes out uses hardly anything of the
 * language. So this site's own compiler can read it as well, and a test runs it there and holds it against the same shader in 64 bits.
 */

import { interpret, type Invocation } from './interpret.ts';
import { isComparison, type Expr, type Fragment, type Func, type Place, type Scalar, type Statement, type Type, type Variable, type WiderExpr, type WiderStatement } from './ir.ts';
import { ShaderError } from './lexer.ts';
import { pairOf, pairsFor } from './pairs.ts';
import { unrounded } from './rounding.ts';

/** One number, as it is spelt in the new text: a name, or what can be repeated without harm. */
type Atom = string;

const SPELT: Record<Scalar, string> = { f32: 'vec2', i32: 'int', u32: 'uint', bool: 'bool' };
const ZERO: Record<Scalar, string> = { f32: 'vec2(0.0)', i32: '0', u32: '0u', bool: 'false' };
/** What takes one or more floats and has a function of its own among the pairs. */
const EACH = /^(?:floor|abs|fract|exp|sin|cos|sqrt|min|max|step|mix|smoothstep|tan|asin|acos|atan|sinh|cosh|tanh|exp2|log|log2|pow|inversesqrt|sign|ceil|trunc|round|roundEven|asinh|acosh|atanh|radians|degrees|mod|clamp)$/;

const spelling = (value: number, scalar: Scalar) =>
  scalar === 'f32' ? pairOf(value) : scalar === 'bool' ? String(!!value) : scalar === 'u32' ? `${value}u` : value === -(2 ** 31) ? '(-2147483647 - 1)' : value < 0 ? `(${value})` : String(value);

/** Whether something in it hands a value back, and so may change a variable that has just been read. */
const handsBack = (part: unknown): boolean =>
  typeof part === 'object' && part !== null && ((part as { op?: string; back?: unknown[] }).back?.some(Boolean) || Object.entries(part).some(([key, value]) => !/^(?:variable|type|callee)$/.test(key) && handsBack(value)));

/**
 * The shader in pairs: its functions, and `void wide_main(out vec2 …)`, which gives the four parts of the colour. It counts on `uint
 * w_nil`, which is 0, and on `vec2 w_across()` and `vec2 w_up()`, the place of the pixel. `any`: some pixel, to find out what the
 * constants come to. `more`: other text that needs the arithmetic.
 */
export function widen(shader: Fragment, any: Invocation, more = ''): string {
  const colour = shader.interface.find(({ space }) => space === 'output')!;
  const names = new Map<Variable, string>();
  const settled = new Map<Variable, readonly number[]>();
  let made = 0;
  let lines: string[] = [];

  // What is constant is worked out here, in 64 bits.
  const { trace } = unrounded(() => interpret(shader, any));
  for (const statement of shader.constants) if (statement.op === 'set') settled.set(statement.variable, trace.values[trace.nodes.indexOf(statement as (typeof trace.nodes)[number])]);

  const nameOf = (variable: Variable) => names.get(variable) ?? names.set(variable, `v${names.size}`).get(variable)!;
  const partOf = (variable: Variable, i: number) => `${nameOf(variable)}_${i}`;
  const parts = ({ size }: Type) => Array.from({ length: size }, (_, i) => i);

  const say = (line: string) => void lines.push(line);
  const keep = (scalar: Scalar, text: string): Atom => {
    const name = `t${made++}`;
    say(`${SPELT[scalar]} ${name} = ${text};`);
    return name;
  };
  /** Writes what a task says between two lines. */
  const within = (open: string, task: () => void, close = '}') => {
    say(open);
    task();
    say(close);
  };

  function read(variable: Variable): Atom[] {
    const { scalar, size } = variable.type;
    const value = settled.get(variable);
    if (value) return value.map((v) => spelling(v, scalar));
    if (variable.space === 'uniform') return parts(variable.type).map((i) => { const one = size > 1 ? `${variable.name}.${'xyzw'[i]}` : variable.name; return scalar === 'f32' ? `vec2(${one}, 0.0)` : one; });
    if (variable.space === 'input') return [keep('f32', 'w_across()'), keep('f32', 'w_up()'), pairOf(0.5), pairOf(1)].slice(0, size);
    return parts(variable.type).map((i) => partOf(variable, i));
  }

  // The arithmetic of one number. A second half that is known to be none need not be computed.
  const single = (atom: Atom) => /^vec2\(([\w.+-]+), 0\.0\)$/.exec(atom)?.[1];
  const add = (a: Atom, b: Atom) => { const [x, y] = [single(a), single(b)]; return keep('f32', y ? `w_add1(${a}, ${y})` : x ? `w_add1(${b}, ${x})` : `w_add(${a}, ${b})`); };
  const minus = (a: Atom): Atom => { const x = single(a); return x ? `vec2(${x.startsWith('-') ? x.slice(1) : `-${x}`}, 0.0)` : `(-${a})`; };
  const power = (text: string | undefined) => { const size = Math.abs(Number(text)); return size > 2 ** -60 && size < 2 ** 60 && Number.isInteger(Math.log2(size)); };
  const mul = (a: Atom, b: Atom): Atom => {
    const [x, y] = [single(a), single(b)];
    if (power(x)) return keep('f32', `${x} * ${b}`);
    if (power(y)) return keep('f32', `${y} * ${a}`);
    return keep('f32', y ? `w_mul1(${a}, ${y})` : x ? `w_mul1(${b}, ${x})` : `w_mul(${a}, ${b})`);
  };
  const div = (a: Atom, b: Atom) => { const by = single(b); return power(by) ? keep('f32', `${1 / Number(by)} * ${a}`.replace(/^(-?\d+) /, '$1.0 ')) : keep('f32', `w_div(${a}, ${b})`); };
  const run = (name: string, ...args: Atom[]) => keep('f32', `w_${name}(${args.join(', ')})`);
  const sum = (all: Atom[]) => all.reduce(add);
  const dot = (a: Atom[], b: Atom[]) => sum(a.map((v, i) => mul(v, b[i])));
  const ONE = pairOf(1);

  function compute(operator: string, a: Atom, b: Atom, scalar: Scalar): Atom {
    if (scalar !== 'f32') return `(${a} ${operator} ${b})`;
    switch (operator) {
      case '+': return add(a, b);
      case '-': return add(a, minus(b));
      case '*': return mul(a, b);
      case '/': return div(a, b);
      case '<': return `w_lt(${a}, ${b})`;
      case '>': return `w_lt(${b}, ${a})`;
      case '<=': return `w_le(${a}, ${b})`;
      case '>=': return `w_le(${b}, ${a})`;
      case '==': return `w_eq(${a}, ${b})`;
      default: return `!w_eq(${a}, ${b})`;
    }
  }

  function convert(atom: Atom, to: Scalar, from: Scalar): Atom {
    if (to === from) return atom;
    if (from === 'bool') return `(${atom} ? ${spelling(1, to)} : ${spelling(0, to)})`;
    if (to === 'bool') return from === 'f32' ? `!w_eq(${atom}, vec2(0.0))` : `(${atom} != ${ZERO[from]})`;
    if (to === 'f32') return keep('f32', `w_${from === 'i32' ? 'int' : 'uint'}(${atom})`);
    return from === 'f32' ? keep(to, `w_to${to === 'i32' ? 'int' : 'uint'}(${atom})`) : `${SPELT[to]}(${atom})`;
  }

  /** Several values, each safe from what a later one does to a variable. */
  function all(exprs: readonly Expr[]): Atom[][] {
    return exprs.map((expr, i) => {
      const atoms = evaluate(expr);
      return exprs.slice(i + 1).some(handsBack) ? atoms.map((atom) => keep(expr.type.scalar, atom)) : atoms;
    });
  }

  /** A value of which only one side is ever computed. */
  function either(condition: Atom, { type }: Expr, yes: () => Atom[], no: () => Atom[]): Atom[] {
    const to = parts(type).map(() => keep(type.scalar, ZERO[type.scalar]));
    const give = (side: () => Atom[]) => () => side().forEach((atom, i) => say(`${to[i]} = ${atom};`));
    within(`if (${condition}) {`, give(yes), '} else {');
    give(no)();
    say('}');
    return to;
  }

  function evaluate(given: Expr): Atom[] {
    const expr = given as Expr | WiderExpr;
    const { scalar, size } = expr.type;
    switch (expr.op) {
      case 'const': return expr.value.map((v) => spelling(expr.said ?? v, scalar));
      case 'read': return read(expr.variable);
      case 'swizzle': { const of = evaluate(expr.of); return expr.indices.map((i) => of[i]); }
      case 'negate': return evaluate(expr.of).map((atom) => (scalar === 'f32' ? minus(atom) : `(-${atom})`));
      case 'not': return evaluate(expr.of).map((atom) => `(!${atom})`);
      case 'convert': return evaluate(expr.of).map((atom) => convert(atom, scalar, expr.of.type.scalar));
      case 'construct': return all(expr.parts).flat();
      case 'comma': return expr.parts.map(evaluate).at(-1)!;
      case 'select': { const [condition] = evaluate(expr.condition); return either(condition, given, () => evaluate(expr.yes), () => evaluate(expr.no)); }
      case 'binary': {
        const { operator, left, right } = expr;
        if (operator === '&&') return either(evaluate(left)[0], given, () => evaluate(right), () => ['false']);
        if (operator === '||') return either(evaluate(left)[0], given, () => ['true'], () => evaluate(right));
        const [a, b] = all([left, right]);
        return a.map((atom, i) => { const text = compute(operator, atom, b[i], left.type.scalar); return isComparison(operator) || left.type.scalar === 'f32' ? text : keep(scalar, text); });
      }
      case 'builtin': {
        const args = all(expr.args);
        if (expr.name === 'any') return [`(${args[0].join(' || ')})`];
        if (expr.name === 'dot') return [dot(args[0], args[1])];
        if (expr.name === 'length') return [run('sqrt', dot(args[0], args[0]))];
        if (expr.name === 'select') return parts(expr.type).map((i) => keep('f32', `${args[2][i]} ? ${args[1][i]} : ${args[0][i]}`));
        return parts(expr.type).map((i) => run(expr.name, ...args.map((arg) => arg[i])));
      }
      case 'call': return call(expr);
      case 'library': return library(expr.name, all(expr.args), expr.args.map(({ type }) => type), expr.type, expr.each);
      default: throw new ShaderError(`${expr.op} of ${size} has no form in pairs`, shader.source, expr.start);
    }
  }

  /** The functions of `library.ts`, by the same formulas. */
  function library(name: string, args: Atom[][], types: Type[], gives: Type, each: boolean): Atom[] {
    const [a, b, c] = args;
    const [{ scalar, size, columns }] = types;
    const float = scalar === 'f32';
    const at = (arg: Atom[], i: number) => arg[arg.length > 1 ? i : 0];
    const n = columns ?? size;
    const rows = a.length / n;
    const minor = (m: Atom[], width: number, column: number, row: number) => m.filter((_, i) => i % width !== row && Math.floor(i / width) !== column);
    const determinant = (m: Atom[]): Atom => {
      const width = Math.sqrt(m.length);
      return width === 1 ? m[0] : sum(m.slice(0, width).map((v, row) => { const part = mul(v, determinant(minor(m, width, 0, row))); return row % 2 ? minus(part) : part; }));
    };
    switch (name) {
      case 'normalize': { const by = run('inversesqrt', dot(a, a)); return a.map((v) => mul(v, by)); }
      case 'distance': { const far = a.map((v, i) => add(v, minus(b[i]))); return [run('sqrt', dot(far, far))]; }
      case 'reflect': { const twice = mul(pairOf(2), dot(b, a)); return a.map((v, i) => add(v, minus(mul(twice, b[i])))); }
      case 'cross': return [[1, 2], [2, 0], [0, 1]].map(([i, j]) => add(mul(a[i], b[j]), minus(mul(b[i], a[j]))));
      case 'refract': {
        const along = dot(b, a);
        const left = add(ONE, minus(mul(mul(c[0], c[0]), add(ONE, minus(mul(along, along))))));
        const turn = add(mul(c[0], along), run('sqrt', run('max', left, ZERO.f32)));
        return a.map((v, i) => keep('f32', `${left}.x < 0.0 ? vec2(0.0) : ${add(mul(c[0], v), minus(mul(turn, b[i])))}`));
      }
      case 'faceforward': { const back = keep('bool', `w_lt(${dot(c, b)}, vec2(0.0))`); return a.map((v) => `(${back} ? ${v} : -${v})`); }
      case 'matrixCompMult': return a.map((v, i) => mul(v, b[i]));
      case 'outerProduct': return b.flatMap((y) => a.map((x) => mul(x, y)));
      case 'determinant': return [determinant(a)];
      case 'inverse': {
        const by = div(ONE, determinant(a));
        return a.map((_, i) => { const [row, column] = [i % n, Math.floor(i / n)]; const part = mul(determinant(minor(a, n, row, column)), by); return (row + column) % 2 ? minus(part) : part; });
      }
      case 'transpose': return a.map((_, i) => a[(i % n) * rows + Math.floor(i / n)]);
      // Each number is a row times a column.
      case '×': return parts(gives).map((i) => dot(Array.from({ length: n }, (_, k) => a[(i % rows) + k * rows]), b.slice(Math.floor(i / rows) * n).slice(0, n)));
      case 'mat': {
        const high = gives.size / gives.columns!;
        return parts(gives).map((i) => { const [row, column] = [i % high, Math.floor(i / high)]; return columns && row < rows && column < columns ? a[column * rows + row] : row !== column ? ZERO.f32 : columns ? ONE : a[0]; });
      }
      case 'packUnorm2x16': case 'packSnorm2x16': {
        const [low, most] = name === 'packUnorm2x16' ? [0, 65535] : [-1, 32767];
        const [first, second] = a.map((v) => `uint(${convert(run('round', mul(run('clamp', v, pairOf(low), ONE), pairOf(most))), 'i32', 'f32')})`);
        return [keep('u32', `(${first} & 65535u) | (${second} << 16)`)];
      }
      case 'packHalf2x16': return [keep('u32', `${name}(vec2(${a[0]}.x, ${a[1]}.x))`)];
      case 'unpackUnorm2x16': return [`(${a[0]} & 65535u)`, `(${a[0]} >> 16)`].map((half) => div(convert(half, 'f32', 'u32'), pairOf(65535)));
      case 'unpackSnorm2x16': return [`(int(${a[0]} << 16) >> 16)`, `(int(${a[0]}) >> 16)`].map((half) => run('max', div(convert(half, 'f32', 'i32'), pairOf(32767)), pairOf(-1)));
      case 'unpackHalf2x16': return ['x', 'y'].map((half) => keep('f32', `vec2(${name}(${a[0]}).${half}, 0.0)`));
      case 'all': return [`(${a.join(' && ')})`];
      case 'bool': return a.map((v) => convert(v, 'bool', scalar));
      case 'not': return a.map((v) => `(!${v})`);
      case 'isnan': return a.map((v) => `isnan(${v}.x)`);
      case 'isinf': return a.map((v) => `isinf(${v}.x)`);
      case '[]': case '[] =': {
        const width = name === '[]' ? gives.size : types[2].size;
        const count = a.length / width;
        const which = keep('i32', `clamp(int(${b[0]}), 0, ${count - 1})`);
        if (name === '[] =') return a.map((v, i) => keep(scalar, `${which} == ${Math.floor(i / width)} ? ${c[i % width]} : ${v}`));
        return parts(gives).map((i) => keep(scalar, Array.from({ length: count - 1 }, (_, k) => `${which} == ${k} ? ${a[k * width + i]} : `).join('') + a[(count - 1) * width + i]));
      }
      case '==': case '!=': {
        const same = a.map((v, i) => compute('==', v, b[i], scalar)).join(' && ');
        return [name === '==' ? `(${same})` : `!(${same})`];
      }
      case '-': if (!b) return a.map((v) => `(-${v})`);
    }
    if (/^[-+*/%]$/.test(name)) {
      return parts(gives).map((i) => {
        const [x, y] = [at(a, i), at(b, i)];
        if (float) return compute(name, x, y, 'f32');
        const by = keep(scalar, y); // Divided by nothing, it is nothing here.
        return keep(scalar, `${by} == ${ZERO[scalar]} ? ${ZERO[scalar]} : ${x} ${name} ${by}`);
      });
    }
    if (name === '~') return a.map((v) => `(~${v})`);
    if (/BitsTo/.test(name)) return a.map((v) => (float ? `${name}(${v}.x)` : `vec2(${name}(${v}), 0.0)`));
    if (float && EACH.test(name)) return parts(gives).map((i) => run(name === 'atan' && b ? 'atan2' : name, ...args.map((arg) => at(arg, i))));
    if (!float && each) return parts(gives).map((i) => keep(scalar, `${name}(${args.map((arg) => at(arg, i)).join(', ')})`));
    throw new ShaderError(`${name} has no form in pairs`, shader.source, 0);
  }

  function call({ callee, args, back }: Extract<Expr, { op: 'call' }>): Atom[] {
    const given = all(args);
    const handed: Array<{ place: Place; atoms: Atom[] }> = [];
    const words = given.flatMap((atoms, i) => {
      const { type, handed: how } = callee.params[i];
      if (!how) return atoms;
      const own = atoms.map((atom) => keep(type.scalar, atom));
      const place = back?.[i];
      if (place) handed.push({ place, atoms: own });
      return own;
    });
    const results = callee.returns ? parts(callee.returns).map(() => keep(callee.returns!.scalar, ZERO[callee.returns!.scalar])) : [];
    say(`${functionName(callee)}(${[...words, ...results].join(', ')});`);
    for (const { place, atoms } of handed) put(place, atoms);
    return results;
  }

  function put({ variable, indices }: Place, atoms: Atom[]) {
    if (variable === colour && !inEntry) throw new ShaderError(`${colour.name} is set outside ${shader.entry.name}`, shader.source, 0);
    const own = nameOf(variable);
    const safe = atoms.length > 1 ? atoms.map((atom) => (new RegExp(`\\b${own}_`).test(atom) ? keep(variable.type.scalar, atom) : atom)) : atoms;
    safe.forEach((atom, i) => say(`${partOf(variable, indices?.[i] ?? i)} = ${atom};`));
  }

  let inEntry = false;
  const functionName = (func: Func) => `f${shader.functions.indexOf(func)}`;

  function statement(given: Statement) {
    const each = given as Statement | WiderStatement;
    switch (each.op) {
      case 'set': return put(each, evaluate(each.value));
      case 'if':
        within(`if (${evaluate(each.condition)[0]}) {`, () => each.then.forEach(statement), each.otherwise.length ? '} else {' : '}');
        if (each.otherwise.length) {
          each.otherwise.forEach(statement);
          say('}');
        }
        return;
      case 'return':
        if (each.value) evaluate(each.value).forEach((atom, i) => say(`r${i} = ${atom};`));
        return say('return;');
      case 'leave': return say(`${each.how};`);
      case 'do': return void evaluate(each.call);
      case 'loop': {
        // What is done between two rounds stands at the top, where `continue` comes by, too.
        each.first.forEach(statement);
        const ask = () => say(`if (!${evaluate(each.condition)[0]}) break;`);
        const round = `n${made++}`;
        return within(`for (int ${round} = 0; ${round} <= ${each.rounds}; ${round}++) {`, () => {
          within(`if (${round} > 0) {`, () => {
            each.next.forEach(statement);
            if (each.late) ask();
          });
          if (!each.late) ask();
          each.body.forEach(statement);
        });
      }
      default: throw new ShaderError('This has no form in pairs', shader.source, given.start);
    }
  }

  /** The variables that a function sets, and that have to be there before. */
  function localsOf(func: Func): Variable[] {
    const found = new Set<Variable>();
    const visit = (part: unknown) => {
      if (typeof part !== 'object' || part === null) return;
      if (Array.isArray(part)) return part.forEach(visit);
      const node = part as { op?: string; variable?: Variable; back?: Array<Place | null> };
      if ((node.op === 'set' || node.op === 'read') && node.variable) found.add(node.variable);
      node.back?.forEach((place) => place && found.add(place.variable));
      for (const [key, value] of Object.entries(node)) if (!/^(?:variable|type|callee|counter|back)$/.test(key)) visit(value);
    };
    visit(func.body);
    return [...found].filter((variable) => !func.params.includes(variable) && variable.space === 'local' && !settled.has(variable));
  }

  function functionText(func: Func): string {
    lines = [];
    inEntry = func === shader.entry;
    const params = (inEntry ? [] : func.params).flatMap((param) => parts(param.type).map((i) => `${param.handed ? 'inout ' : ''}${SPELT[param.type.scalar]} ${partOf(param, i)}`));
    const results = inEntry ? parts(colour.type).map((i) => `out vec2 ${partOf(colour, i)}`) : func.returns ? parts(func.returns).map((i) => `out ${SPELT[func.returns!.scalar]} r${i}`) : [];
    if (inEntry) parts(colour.type).forEach((i) => say(`${partOf(colour, i)} = ${i === 3 && shader.entry.name === 'mainImage' ? ONE : ZERO.f32};`));
    else if (func.returns) parts(func.returns).forEach((i) => say(`r${i} = ${ZERO[func.returns!.scalar]};`));
    for (const variable of localsOf(func)) for (const i of parts(variable.type)) say(`${SPELT[variable.type.scalar]} ${partOf(variable, i)} = ${ZERO[variable.type.scalar]};`);
    func.body.forEach(statement);
    return `void ${inEntry ? 'wide_main' : functionName(func)}(${[...params, ...results].join(', ')}) {\n${lines.join('\n')}\n}`;
  }

  /** The functions that are used, each after those that it calls. */
  const used = new Set<Func>();
  const visit = (func: Func) => {
    const seek = (part: unknown) => {
      if (typeof part !== 'object' || part === null) return;
      if (!Array.isArray(part) && (part as { op?: string }).op === 'call') visit((part as { callee: Func }).callee);
      for (const [key, value] of Object.entries(part)) if (!/^(?:variable|type|callee|counter|back)$/.test(key)) seek(value);
    };
    if (used.has(func)) return;
    seek(func.body);
    used.add(func);
  };
  visit(shader.entry);
  const text = [...used].map(functionText).join('\n\n');
  return [pairsFor(more + text), more, text].filter(Boolean).join('\n\n') + '\n';
}
