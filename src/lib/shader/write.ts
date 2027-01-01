/**
 * # Shader writer
 *
 * The compiler's way back out: from the tree to text, in either language. A tree can be changed before it is written, and that is the
 * point. Any program made from the site's shader (a part of it, its derivative, a cheaper equal) becomes a shader a GPU can run.
 *
 * The text means what the tree means, to the last bit: read by the front ends again, it computes the same numbers. Names are kept where
 * the target language allows them, and every bracket that decides the order of rounding stays.
 */

import { isComparison, type Expr, type Func, type Operator, type Shader, type Statement, type Type, type Variable } from './ir.ts';
import { RESERVED } from './reserved.ts';

export type Target = 'glsl' | 'wgsl';

/** The shortest decimal that is this number again once it is rounded to 32 bits. */
function float(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError(`${value} cannot be written as a literal`);
  let text = String(value);
  for (let digits = 1; digits < 10; digits++) {
    const shorter = String(Number(value.toPrecision(digits)));
    if (Math.fround(Number(shorter)) === Math.fround(value)) {
      text = shorter;
      break;
    }
  }
  if (Object.is(value, -0)) text = '-0';
  return /[.e]/.test(text) ? text : `${text}.0`;
}

export type Places = {
  /** The expressions that stand for the particle, its number, and the invocation's result. */
  particle: string;
  index: string;
  result: string;
  /** What the entry point does before and after its body, such as storing the result. */
  before?: string[];
  after?: string[];
  /** Names of the caller's own that no variable may take. */
  avoid?: string[];
};

const scalars = { glsl: { f32: 'float', i32: 'int', u32: 'uint', bool: 'bool' }, wgsl: { f32: 'f32', i32: 'i32', u32: 'u32', bool: 'bool' } } as const;
const prefixes = { f32: '', i32: 'i', u32: 'u', bool: 'b' } as const;

export function typeName({ scalar, size }: Type, target: Target): string {
  if (size === 1) return scalars[target][scalar];
  if (target === 'glsl') return `${prefixes[scalar]}vec${size}`;
  return scalar === 'bool' ? `vec${size}<bool>` : `vec${size}${scalar[0]}`;
}

const LETTERS = 'xyzw';
const LEVELS: Partial<Record<Operator, number>> = { '+': 1, '-': 1, '*': 2, '/': 2 };
const VECTOR_COMPARISONS: Partial<Record<Operator, string>> = {
  '<': 'lessThan', '>': 'greaterThan', '<=': 'lessThanEqual', '>=': 'greaterThanEqual', '==': 'equal', '!=': 'notEqual',
};

/** Functions in the order they must be declared: whatever is called comes first. */
export function reachable(entry: Func): Func[] {
  const order: Func[] = [];
  const visit = (func: Func) => {
    if (order.includes(func)) return;
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node || typeof node !== 'object') return;
      const part = node as Record<string, unknown>;
      if (part.op === 'call') visit(part.callee as Func);
      for (const key of ['value', 'index', 'condition', 'then', 'otherwise', 'of', 'at', 'left', 'right', 'args', 'parts']) if (key in part) walk(part[key]);
    };
    walk(func.body);
    order.push(func);
  };
  visit(entry);
  return order;
}

/** Writes the functions of an entry point, or of several that share them. What joins them to a pipeline is the caller's to decide, in `places`. */
export function writeFunctions(entry: Func | readonly Func[], target: Target, places: Places, uniform: (variable: Variable) => string): string {
  const taken = new Set([...RESERVED, ...(places.avoid ?? [])]);
  const fresh = (name: string, among: Set<string>) => {
    const plain = name.replace(/\W/g, '_').replace(/^(gl_|_?webgl_|_+)/, 'v_').replace(/__+/g, '_'); // GLSL keeps gl_, webgl_ and __ for itself.
    let candidate = plain;
    for (let i = 2; among.has(candidate); i++) candidate = `${plain}_${i}`;
    among.add(candidate);
    return candidate;
  };
  const entries = Array.isArray(entry) ? (entry as readonly Func[]) : [entry as Func];
  entries.forEach(({ name }) => taken.add(name));
  const functions = [...new Set(entries.flatMap(reachable))];
  const calls = new Map(functions.map((func) => [func, entries.includes(func) ? func.name : fresh(func.name, taken)]));

  function writeFunction(func: Func): string {
    const names = new Map<Variable, string>();
    // Names are unique within a function: neither language's rules on shadowing are leaned on.
    const local = new Set([...taken, places.particle, places.result]);
    const assignments = new Map<Variable, number>();
    const count = (statements: Statement[]): void => statements.forEach((statement) => {
      if (statement.op === 'set') assignments.set(statement.variable, (assignments.get(statement.variable) ?? 0) + 1);
      if (statement.op === 'if') [statement.then, statement.otherwise].forEach(count);
    });
    count(func.body);
    const lines: string[] = [];
    let depth = 1;
    const line = (text: string) => lines.push(`${'  '.repeat(depth)}${text}`);
    const nameOf = (variable: Variable) => names.get(variable) ?? names.set(variable, fresh(variable.name, local)).get(variable)!;

    function constant(value: number, type: Type): string {
      if (type.scalar === 'f32') return `${float(value)}${target === 'wgsl' ? 'f' : ''}`;
      if (value === -(2 ** 31)) return target === 'wgsl' ? '(-2147483647i - 1i)' : '(-2147483647 - 1)'; // Its size alone is too large for an int.
      return type.scalar === 'bool' ? String(Boolean(value)) : `${value}${type.scalar === 'u32' ? 'u' : target === 'wgsl' ? 'i' : ''}`;
    }

    function read(variable: Variable): string {
      if (variable.space === 'local') return nameOf(variable);
      if (variable.space === 'uniform') return uniform(variable);
      if (variable.space === 'index') return places.index;
      if (variable.space === 'input' && !variable.slot) return places.particle;
      if (variable.space === 'output' && !variable.slot) return places.result;
      throw new RangeError(`${variable.name} belongs to a drawing stage, which is not written`);
    }

    /** `inner`: in brackets, unless it cannot fall apart. */
    const inner = (expr: Expr) => {
      const text = write(expr);
      return expr.op === 'binary' || expr.op === 'negate' || expr.op === 'not' || text.startsWith('-') ? `(${text})` : text;
    };

    /** Among commas, WGSL could take `a < b, c > (d)` for a type with parameters. */
    const listed = (parts: Expr[]) => parts.map((part) => (part.op === 'binary' && isComparison(part.operator) ? inner(part) : write(part))).join(', ');

    function operand(expr: Expr, operator: Operator, right: boolean): string {
      const [mine, theirs] = [LEVELS[operator], expr.op === 'binary' ? LEVELS[expr.operator] : undefined];
      // Only the brackets that the usual rules make needless are dropped; a − (b − c) keeps its own.
      return mine && theirs && (right ? theirs > mine : theirs >= mine) && expr.type.scalar === 'f32' ? write(expr) : inner(expr);
    }

    function write(expr: Expr): string {
      switch (expr.op) {
        case 'const': {
          const same = expr.value.every((value) => Object.is(value, expr.value[0]));
          const parts = (same ? expr.value.slice(0, 1) : expr.value).map((value) => constant(value, expr.type));
          return expr.type.size === 1 ? parts[0] : `${typeName(expr.type, target)}(${parts.join(', ')})`;
        }
        case 'read':
          return read(expr.variable);
        case 'element':
          return places.particle; // The front ends admit no other particle than the invocation's own.
        case 'swizzle': {
          const { of, indices } = expr;
          if (of.op === 'read' && of.variable.space === 'index' && of.type.size > 1) {
            if (indices.length > 1 || indices[0]) throw new RangeError('Only the first number of an invocation is written');
            return target === 'glsl' ? `uint(${places.index})` : `${places.index}.x`;
          }
          if (of.type.size === 1) return indices.length === 1 ? write(of) : `${typeName(expr.type, target)}(${write(of)})`;
          return `${inner(of)}.${indices.map((i) => LETTERS[i]).join('')}`;
        }
        case 'negate':
          return `-${inner(expr.of)}`;
        case 'not':
          return target === 'glsl' && expr.type.size > 1 ? `not(${write(expr.of)})` : `!${inner(expr.of)}`;
        case 'convert':
          return `${typeName(expr.type, target)}(${write(expr.of)})`;
        case 'binary': {
          const { operator, left, right } = expr;
          const named = target === 'glsl' && isComparison(operator) && left.type.size > 1 ? VECTOR_COMPARISONS[operator] : undefined;
          if (named) return `${named}(${write(left)}, ${write(right)})`;
          const shift = operator === '<<' || operator === '>>';
          const amount = shift && target === 'wgsl' && right.type.scalar !== 'u32' ? `${typeName({ ...right.type, scalar: 'u32' }, target)}(${write(right)})` : operand(right, operator, true);
          return `${operand(left, operator, false)} ${operator === '^^' && target === 'wgsl' ? '!=' : operator} ${amount}`;
        }
        case 'builtin':
          if (expr.name === 'any' && expr.args[0].type.size === 1) return write(expr.args[0]);
          // GLSL takes the dot product of two numbers, WGSL only of vectors.
          if (expr.name === 'dot' && expr.args[0].type.size === 1) return `(${operand(expr.args[0], '*', false)} * ${operand(expr.args[1], '*', true)})`;
          return `${expr.name === 'select' && target === 'glsl' ? 'mix' : expr.name}(${listed(expr.args)})`;
        case 'construct':
          return `${typeName(expr.type, target)}(${listed(expr.parts)})`;
        case 'call':
          return `${calls.get(expr.callee)}(${listed(expr.args)})`;
        case 'texel':
          throw new RangeError('A texture belongs to a drawing stage, which is not written');
      }
    }

    const known = new Set<Variable>(func.params);
    const main = entries.includes(func);
    const finish = () => main && places.after?.forEach(line);

    function put(statement: Statement): void {
      switch (statement.op) {
        case 'set': {
          const { variable, indices, value } = statement;
          const text = write(value);
          if (variable.space === 'local' && !known.has(variable)) {
            known.add(variable);
            const once = assignments.get(variable) === 1;
            const declared = target === 'glsl' ? typeName(variable.type, target) : once ? 'let' : 'var';
            return void line(`${declared} ${nameOf(variable)} = ${text};`);
          }
          const name = read(variable);
          if (!indices) return void line(`${name} = ${text};`);
          const letters = indices.map((i) => LETTERS[i]).join('');
          if (target === 'glsl' || indices.length === 1) return void line(`${name}.${letters} = ${text};`);
          // WGSL writes one component or all of them.
          const part = fresh('part', local);
          line(`let ${part} = ${text};`);
          const whole = Array.from({ length: variable.type.size }, (_, i) => (indices.includes(i) ? `${part}.${LETTERS[indices.indexOf(i)]}` : `${name}.${LETTERS[i]}`));
          return void line(`${name} = ${typeName(variable.type, target)}(${whole.join(', ')});`);
        }
        case 'store':
          return void line(`${places.result} = ${write(statement.value)};`);
        case 'return':
          if (statement.value) return void line(`return ${write(statement.value)};`);
          finish();
          return void line('return;');
        case 'if':
          line(`if (${write(statement.condition)}) {`);
          depth += 1;
          statement.then.forEach(put);
          depth -= 1;
          if (statement.otherwise.length) {
            line('} else {');
            depth += 1;
            statement.otherwise.forEach(put);
            depth -= 1;
          }
          return void line('}');
      }
    }

    const params = main ? [] : func.params.map((param) => {
      const name = nameOf(param);
      if (target === 'glsl') return `${typeName(param.type, target)} ${name}`;
      if (!assignments.has(param)) return `${name}: ${typeName(param.type, target)}`;
      // A WGSL parameter cannot be changed; a variable of the old name takes its place.
      const given = fresh(`${name}_given`, local);
      line(`var ${name} = ${given};`);
      return `${given}: ${typeName(param.type, target)}`;
    });
    if (main) places.before?.forEach(line);
    func.body.forEach(put);
    if (func.body.at(-1)?.op !== 'return') finish();
    const returns = func.returns ? typeName(func.returns, target) : null;
    const head = target === 'glsl'
      ? `${returns ?? 'void'} ${calls.get(func)}(${params.join(', ')})`
      : `fn ${calls.get(func)}(${params.join(', ')})${returns ? ` -> ${returns}` : ''}`;
    return `${head} {\n${lines.join('\n')}\n}`;
  }

  return functions.map(writeFunction).join('\n\n');
}

/** A uniform's name outside a struct: `sim.pointer` becomes `sim_pointer`. */
export const uniformName = ({ name }: Variable) => name.replaceAll('.', '_');

/** Writes a shader that moves particles as a whole program, whichever language it was read from. */
export function writeShader(shader: Shader, target: Target): string {
  if (shader.stage !== 'update') throw new RangeError('Only shaders that move particles are written');
  const { uniforms } = shader;
  const avoid = [...uniforms.map(uniformName), 'given', 'particles', 'id'];
  // The particles are floats, or in an exact shader the whole numbers with the same bits.
  const state = typeName([...shader.interface, ...shader.resources].find(({ type, space, slot }) => type.size === 4 && !slot && space !== 'index')!.type, target);
  if (target === 'glsl') {
    const functions = writeFunctions({ ...shader.entry, name: 'main' }, 'glsl', {
      particle: 'a_state', index: 'gl_VertexID', result: 'v_state', before: ['v_state = a_state;'], avoid,
    }, uniformName);
    return [
      '#version 300 es', 'precision highp float;', 'precision highp int;', '',
      `layout(location = 0) in ${state} a_state;`,
      ...uniforms.map((variable) => `uniform ${typeName(variable.type, 'glsl')} ${uniformName(variable)};`),
      `${state === 'vec4' ? '' : 'flat '}out ${state} v_state;`, '', functions, '',
    ].join('\n');
  }
  const functions = writeFunctions({ ...shader.entry, name: 'main' }, 'wgsl', {
    particle: 'own',
    index: shader.language === 'glsl' ? 'i32(id.x)' : 'id',
    result: 'moved',
    before: ['let own = particles[id.x];', 'var moved = own;'],
    after: ['particles[id.x] = moved;'],
    avoid,
  }, (variable) => `given.${uniformName(variable)}`);
  return [
    ...(uniforms.length ? ['struct Given {', ...uniforms.map((variable) => `  ${uniformName(variable)}: ${typeName(variable.type, 'wgsl')},`), '}', '', '@group(0) @binding(0) var<uniform> given: Given;'] : []),
    `@group(0) @binding(1) var<storage, read_write> particles: array<${state}>;`, '',
    functions.replace(/fn main\(\)/, '@compute @workgroup_size(256)\nfn main(@builtin(global_invocation_id) id: vec3u)'), '',
  ].join('\n');
}
