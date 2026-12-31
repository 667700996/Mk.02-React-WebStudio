/**
 * Random programs in GLSL that go where numbers break: they overflow, lose their last places, wrap
 * around, cut space into cells, leave functions early and ask about variables that have changed.
 */
import type { Random } from './property.ts';

const FLOATS = ['0.0', '1.0', '2.0', '0.5', '(-1.0)', '3.0', '1e10', '1e20', '1e38', '1e-10', '1e-20', '1e-38', '16777216.0', '16777215.0', '33554436.0', '0.1', '289.0', '0.142857142857', '(-7.0)', '6.2831853'];
const INTS = ['0', '1', '2', '7', '(-3)', '65535', '16777217', '33554435', '2147483647'];

export function extremeShader(random: Random): string {
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];

  /** `f`, `i`, `v`, `b`: names in scope of each type. `calls`: whether the two functions may be called. */
  function writer(f: string[], i: string[], v: string[], b: string[], calls: boolean) {
    const float = (depth: number): string => {
      if (depth <= 0 || random() < 0.12) return pick(random() < 0.65 ? f : FLOATS);
      const a = () => float(depth - 1);
      const one = pick(f);
      switch (Math.floor(random() * 15)) {
        case 0: return `(${a()} + ${a()})`;
        case 1: return `(${a()} - ${a()})`;
        case 2: case 3: return `(${a()} * ${a()})`;
        case 4: return `(${a()} / ${a()})`;
        case 5: return `${pick(['floor', 'fract', 'abs', 'sqrt', 'exp', 'sin', 'cos'])}(${a()})`;
        case 6: return `${pick(['min', 'max', 'step'])}(${a()}, ${a()})`;
        case 7: return `${pick(['mix', 'smoothstep'])}(${a()}, ${a()}, ${a()})`;
        case 8: return `dot(${vector(depth - 1)}, ${vector(depth - 1)})`;
        case 9: return `length(${vector(depth - 1)})`;
        case 10: return `float(${int(depth - 1)})`;
        case 11: return `(${one} - floor(${one}))`;
        case 12: return `(${one} * ${one})`;
        case 13: return `(-${a()})`;
        default: return !calls ? `floor(${a()})` : random() < 0.5 ? `plain(${a()}, ${a()})` : `cells(${vector(depth - 1)}, ${a()})`;
      }
    };
    const vector = (depth: number): string => {
      if (depth <= 0 || random() < 0.2) return pick(v);
      const a = () => vector(depth - 1);
      return pick([() => `vec2(${float(depth - 1)}, ${float(depth - 1)})`, () => `(${a()} ${pick(['+', '-', '*'])} ${a()})`, () => `floor(${a()})`, () => `(${a()} * ${float(depth - 1)})`, () => `${pick(['min', 'max', 'step'])}(${a()}, ${a()})`])();
    };
    const int = (depth: number): string =>
      depth <= 0 || random() < 0.2 ? pick(random() < 0.6 ? i : INTS) : random() < 0.2 ? `int(${float(depth - 1)})` : random() < 0.2 ? `(${int(depth - 1)} ${pick(['>>', '<<'])} ${pick(['1', '3', '31'])})` : `(${int(depth - 1)} ${pick(['+', '-', '*', '&', '|', '^'])} ${int(depth - 1)})`;
    const truth = (depth: number): string => {
      const than = pick(['<', '>', '<=', '>=', '==', '!=']);
      if (depth > 0 && random() < 0.4) return random() < 0.3 ? `(!${truth(depth - 1)})` : `(${truth(depth - 1)} ${pick(['&&', '||'])} ${truth(depth - 1)})`;
      return pick([() => pick(b), () => `(${pick(f)} ${than} ${pick(random() < 0.5 ? f : FLOATS)})`, () => `(${pick(f)} ${than} ${pick(FLOATS)})`, () => `(${pick(i)} ${than} ${int(1)})`, () => `(${float(1)} ${than} ${float(1)})`])();
    };
    const block = (length: number, depth: number, leave: () => string): string =>
      Array.from({ length }, () =>
        pick([
          () => `${pick(f)} = ${float(3)};`, () => `${pick(f)} = ${float(3)};`,
          () => `${pick(v)} = ${vector(2)};`, () => `${pick(v)}.${pick(['x', 'y'])} = ${float(2)};`,
          () => `${pick(i)} = ${int(2)};`, () => `${pick(b)} = ${truth(2)};`,
          () => depth ? `if (${truth(2)}) { ${block(2, depth - 1, leave)} ${random() < 0.3 ? leave() : ''} } else { ${block(1, depth - 1, leave)} }` : '',
          () => depth ? `if (${truth(1)}) { ${block(1, depth - 1, leave)} }` : '',
        ])()).join('\n');
    return { float, block };
  }

  const plain = writer(['a', 'b', 'c'], ['i'], ['v'], ['q'], false);
  const cells = writer(['t', 'c'], ['i'], ['v', 'w', 'n'], ['q'], false);
  const main = writer(['x', 'y', 'z'], ['i', 'j'], ['v', 'w'], ['q', 'k'], true);
  const given = (by: typeof plain) => () => `return ${by.float(2)};`;
  return `#version 300 es
layout(location = 0) in vec4 a_state;
out vec4 v_state;
float plain(float a, float b) {
float c = a; int i = int(a); vec2 v = vec2(a, b); bool q = a > b;
${plain.block(2, 1, given(plain))}
${given(plain)()}
}
float cells(vec2 v, float t) {
vec2 n = floor(v${pick([' * t', ' + t', ''])});
vec2 w = v - n; float c = w.x * w.y; int i = int(t); bool q = w.x > w.y;
${cells.block(2, 1, given(cells))}
${given(cells)()}
}
void main() {
float x = a_state.x; float y = a_state.y; float z = a_state.z;
int i = int(x); int j = int(y * 1e6); vec2 v = a_state.xy; vec2 w = a_state.zw; bool q = x < y; bool k = q;
${main.block(5, 2, () => 'v_state = vec4(z, y, x, 1.0); return;')}
v_state = vec4(x, y, z, float(i));
}`;
}
