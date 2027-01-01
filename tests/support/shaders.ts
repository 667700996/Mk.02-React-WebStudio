/**
 * Random shaders, each written in GLSL and in WGSL at once, for testing compilers against one another. Every program is well typed and
 * always terminates; none of them means anything.
 */
import type { Random } from './property.ts';

type Kind = 'f1' | 'f2' | 'f3' | 'f4' | 'u' | 'b';
/** The same expression in both languages. `literal`: made of literals only. */
type Pair = { glsl: string; wgsl: string; literal?: boolean };
type Named = Pair & { kind: Kind; mutable: boolean };

const sizes = { f1: 1, f2: 2, f3: 3, f4: 4, u: 1, b: 1 } as const;
const glslType = { f1: 'float', f2: 'vec2', f3: 'vec3', f4: 'vec4', u: 'uint', b: 'bool' } as const;
const wgslType = { f1: 'f32', f2: 'vec2f', f3: 'vec3f', f4: 'vec4f', u: 'u32', b: 'bool' } as const;
const floats = ['f1', 'f2', 'f3', 'f4'] as const;

export function randomShader(random: Random): { glsl: string; wgsl: string } {
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const both = (text: string): Pair => ({ glsl: text, wgsl: text });
  const join = (parts: Pair[], write: (texts: string[], language: 'glsl' | 'wgsl') => string): Pair => ({
    glsl: write(parts.map((part) => part.glsl), 'glsl'),
    wgsl: write(parts.map((part) => part.wgsl), 'wgsl'),
  });
  const number = () => ((Math.floor(random() * 257) - 128) / 16).toFixed(4).replace('-0.0000', '0.0000');
  const splat = (kind: Kind, value: Pair) => (kind === 'f1' ? value : join([value], ([v], l) => `${(l === 'glsl' ? glslType : wgslType)[kind]}(${v})`));

  let scope: Named[] = [];
  let serial = 0;
  let helper = false;

  function leaf(kind: Kind): Pair {
    const known = scope.filter((entry) => entry.kind === kind);
    if (known.length && random() < 0.8) return pick(known);
    if (kind === 'b') return join([expr('f1', 1), expr('f1', 1)], ([a, b]) => `(${a} < ${b})`);
    if (kind === 'u') {
      const value = Math.floor(random() * 2 ** 32);
      // Counted by tens, by sixteens, or by eights, which WGSL cannot.
      const glsl = [`${value}u`, `0x${value.toString(16)}u`, `0${value.toString(8)}u`][value % 3];
      return { glsl, wgsl: value % 3 === 1 ? glsl : `${value}u`, literal: true };
    }
    // From a vector, so that the program never folds to a constant.
    const from = scope.filter((entry) => entry.kind === 'f4');
    if (random() < 0.5 && from.length) {
      const letters = Array.from({ length: sizes[kind] }, () => pick([...'xyzw'])).join('');
      return join([pick(from)], ([v]) => `${v}.${letters}`);
    }
    return { ...splat(kind, both(`(${number()})`)), literal: true };
  }

  /** WGSL folds literals in double precision and GLSL does not, so two literals never meet. */
  const operands = (kind: Kind, depth: number): [Pair, Pair] => {
    const a = expr(kind, depth);
    let b = expr(kind, depth);
    if (a.literal && b.literal) b = scope.find((entry) => entry.kind === kind) ?? join([scope.find((entry) => entry.kind === 'f4')!], ([v]) => `${v}.${'xyzw'.slice(0, sizes[kind])}`);
    return [a, b];
  };

  function expr(kind: Kind, depth: number): Pair {
    if (depth <= 0) return leaf(kind);
    const inner = depth - 1;
    if (kind === 'b') {
      switch (Math.floor(random() * 4)) {
        case 0: return join([expr('b', inner), expr('b', inner)], ([a, b]) => `(${a} && ${b})`);
        case 1: return join([expr('b', inner), expr('b', inner)], ([a, b]) => `(${a} || ${b})`);
        case 2: return join([expr('b', inner)], ([a]) => `(!${a})`);
        default: {
          const size = pick(['f2', 'f3', 'f4'] as const);
          return join(operands(size, inner), ([a, b], l) => (l === 'glsl' ? `any(lessThan(${a}, ${b}))` : `any(${a} < ${b})`));
        }
      }
    }
    if (kind === 'u') {
      const operator = pick(['+', '*', '^', '&', '|', '-', '>>', '<<']);
      const [a, b] = [expr('u', inner), scope.find((entry) => entry.kind === 'u')!];
      return /<<|>>/.test(operator) ? join([a, b], ([x, y]) => `(${x} ${operator} (${y} & 31u))`) : join([a, b], ([x, y]) => `(${x} ${operator} ${y})`);
    }
    switch (Math.floor(random() * 9)) {
      case 0: case 1: case 2: {
        const operator = pick(['+', '-', '*', '/']);
        return join(operands(kind, inner), ([a, b]) => `(${a} ${operator} ${b})`);
      }
      case 3: {
        const name = pick(['floor', 'abs', 'fract', 'exp', 'sin', 'cos', 'sqrt']);
        return join([expr(kind, inner)], ([a]) => `${name}(${a})`);
      }
      case 4: {
        const name = pick(['min', 'max', 'step']);
        return join(operands(kind, inner), ([a, b]) => `${name}(${a}, ${b})`);
      }
      case 5: {
        const name = pick(['mix', 'smoothstep']);
        return join([...operands(kind, inner), expr(kind, inner)], ([a, b, c]) => `${name}(${a}, ${b}, ${c})`);
      }
      case 6: return join([expr(kind, inner)], ([a]) => `(-${a})`);
      case 7:
        if (kind !== 'f1') {
          const rest = floats[sizes[kind] - 2];
          return join([expr('f1', inner), expr(rest, inner)], ([a, b], l) => `${(l === 'glsl' ? glslType : wgslType)[kind]}(${a}, ${b})`);
        }
        if (random() < 0.4) return join([expr(pick(['f2', 'f3', 'f4'] as const), inner)], ([a]) => `length(${a})`);
        return join(operands(pick(['f2', 'f3', 'f4'] as const), inner), ([a, b]) => `dot(${a}, ${b})`);
      default:
        if (kind === 'f1' && helper) return join([expr('f2', inner), expr('f1', inner)], ([p, t]) => `helper(${p}, ${t})`);
        if (kind === 'f1') return join([expr('u', inner)], ([a], l) => `${l === 'glsl' ? 'float' : 'f32'}(${a})`);
        return join([expr('f1', inner)], ([a], l) => `${(l === 'glsl' ? glslType : wgslType)[kind]}(${a})`);
    }
  }

  function declare(): Pair {
    const kind = pick(['f1', 'f2', 'f3', 'f4', 'f4', 'u', 'b'] as const);
    const mutable = random() < 0.6;
    const name = `v${serial++}`;
    const line = join([expr(kind, 3)], ([value], l) =>
      l === 'glsl' ? `${glslType[kind]} ${name} = ${value};` : `${mutable ? 'var' : 'let'} ${name} = ${value};`);
    // A literal `let` has a type in WGSL; naming it is not folding it.
    scope.push({ ...both(name), kind, mutable });
    return line;
  }

  function assign(): Pair {
    const target = pick(scope.filter((entry) => entry.mutable));
    if (!target) return declare();
    if (target.kind === 'b' || target.kind === 'u') return join([target, expr(target.kind, 2)], ([name, value]) => `${name} = ${value};`);
    const size = sizes[target.kind];
    if (size > 1 && random() < 0.5) {
      const letters = [...'xyzw'.slice(0, size)].sort(() => random() - 0.5).slice(0, 1 + Math.floor(random() * size)).join('');
      return join([target, expr(floats[letters.length - 1], 2)], ([name, value]) => `${name}.${letters} = ${value};`);
    }
    const operator = pick(['=', '+=', '-=', '*=']);
    return join([target, expr(target.kind, 2)], ([name, value]) => `${name} ${operator} ${value};`);
  }

  function block(length: number, depth: number, leave?: () => Pair): Pair[] {
    return Array.from({ length }, () => {
      const roll = random();
      if (depth > 0 && roll < 0.25) {
        const condition = expr('b', random() < 0.4 ? 0 : 2); // Often a bare variable, which the branch may then change.
        const outer = scope.length;
        const then = [...block(2, depth - 1, leave), ...(leave && random() < 0.5 ? [leave()] : [])];
        scope.length = outer;
        const otherwise = random() < 0.5 ? block(2, depth - 1, leave) : [];
        scope.length = outer;
        const text = (l: 'glsl' | 'wgsl') =>
          `if (${condition[l]}) { ${then.map((s) => s[l]).join(' ')} }${otherwise.length ? ` else { ${otherwise.map((s) => s[l]).join(' ')} }` : ''}`;
        return { glsl: text('glsl'), wgsl: text('wgsl') };
      }
      return roll < 0.6 ? declare() : assign();
    });
  }

  const inputs = (state: Pair): Named[] => [
    { ...state, kind: 'f4', mutable: false },
    { glsl: 'u_scale', wgsl: 'sim.scale', kind: 'f1', mutable: false },
    { glsl: 'u_offset', wgsl: 'sim.offset', kind: 'f3', mutable: false },
    { glsl: 'u_seed', wgsl: 'sim.seed', kind: 'u', mutable: false },
  ];

  scope = [{ ...both('p.xyxy'), kind: 'f4', mutable: false }, { ...both('t'), kind: 'f1', mutable: false }, ...inputs(both('p.yxyx')).slice(1)];
  const helperBody = [...block(3, 2, () => join([expr('f1', 2)], ([value]) => `return ${value};`)), join([expr('f1', 2)], ([value]) => `return ${value};`)];
  helper = true;
  scope = inputs({ glsl: 'a_state', wgsl: 'state' });
  const body = block(6, 2);
  const result = expr('f4', 3);
  const write = (statements: Pair[], l: 'glsl' | 'wgsl') => statements.map((statement) => `  ${statement[l]}`).join('\n');

  return {
    glsl: `#version 300 es
precision highp float;
in vec4 a_state;
uniform float u_scale;
uniform vec3 u_offset;
uniform uint u_seed;
out vec4 v_state;
float helper(vec2 p, float t) {
${write(helperBody, 'glsl')}
}
void main() {
${write(body, 'glsl')}
  v_state = ${result.glsl};
}`,
    wgsl: `struct Sim { scale: f32, offset: vec3f, seed: u32 }
@group(0) @binding(0) var<uniform> sim: Sim;
@group(0) @binding(1) var<storage, read_write> particles: array<vec4f>;
fn helper(p: vec2f, t: f32) -> f32 {
${write(helperBody, 'wgsl')}
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let state = particles[id.x];
${write(body, 'wgsl')}
  particles[id.x] = ${result.wgsl};
}`,
  };
}
