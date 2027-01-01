/**
 * # Random programs, written twice
 *
 * Each program is made as GLSL and, piece by piece beside it, as JavaScript that does the same. The JavaScript knows nothing of the
 * compiler: whole numbers are cut with `| 0`, floats with `Math.fround`, and bits are packed by a `DataView`. So what the site makes of the
 * GLSL can be held against something that was not derived from it.
 *
 * The programs are made of what a visitor's text may have and the site's own shaders never do: every kind of loop, commas, matrices of
 * any shape, numbers counted by eights and sixteens, `modf`, and the packing of two floats into one number.
 */

import type { Random } from './property.ts';

type Value = number | number[] | number[][];
type Memory = Record<string, Value>;
type Piece<T extends Value> = { text: string; run(memory: Memory): T };
type Left = 'on' | 'break' | 'continue';
type Step = { text: string; run(memory: Memory): Left };

const f32 = Math.fround;
const bytes = new DataView(new ArrayBuffer(4));

/** A float of 16 bits, found by trying all there are. */
const halves = Array.from({ length: 0x7c00 }, (_, bits) => ({ bits, value: (bits >> 10 ? 1 + (bits & 1023) / 1024 : (bits & 1023) / 1024) * 2 ** (Math.max(bits >> 10, 1) - 15) }));
function halfBits(x: number): number {
  let [low, high] = [0, halves.length - 1];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (halves[middle].value <= Math.abs(x)) low = middle;
    else high = middle;
  }
  const [under, over] = [Math.abs(x) - halves[low].value, halves[high].value - Math.abs(x)];
  return (x < 0 || Object.is(x, -0) ? 0x8000 : 0) | (under < over || (under === over && low % 2 === 0) ? low : high);
}
const halfValue = (bits: number) => (bits >> 15 ? -1 : 1) * halves[bits & 0x7fff].value;

/** What GLSL calls it, and how it is done here. The numbers given to them lie within ±1 or are small. */
const PACKS: Array<[name: string, pack: (pair: number[]) => void, unpack: () => number[]]> = [
  ['Unorm', (pair) => pair.forEach((x, i) => bytes.setUint16(i * 2, Math.round(f32(Math.min(Math.max(x, 0), 1) * 65535)), true)), () => [0, 2].map((at) => f32(bytes.getUint16(at, true) / 65535))],
  ['Snorm', (pair) => pair.forEach((x, i) => { const y = f32(Math.min(Math.max(x, -1), 1) * 32767); bytes.setInt16(i * 2, Math.sign(y) * Math.round(Math.abs(y)), true); }), () => [0, 2].map((at) => Math.max(f32(bytes.getInt16(at, true) / 32767), -1))],
  ['Half', (pair) => pair.forEach((x, i) => bytes.setUint16(i * 2, halfBits(x), true)), () => [0, 2].map((at) => halfValue(bytes.getUint16(at, true)))],
];

/** `rounds`: told how often each loop ran, in the order in which the text has them. */
export function randomProgram(random: Random, rounds: (loop: number, times: number) => void = () => {}) {
  const below = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]): T => from[below(from.length)];
  const side = () => 2 + below(3);
  let loops = 0;
  /** Counters that an expression may read. */
  const counters: string[] = [];

  const number = (value: number): string => pick([String(value), `0x${value.toString(16)}`, `0X${value.toString(16).toUpperCase()}`, `0${value.toString(8)}`]);

  function whole(depth: number): Piece<number> {
    const name = pick(['i', 'j', ...counters]);
    if (depth <= 0 || random() < 0.2) {
      if (random() < 0.5) return { text: name, run: (memory) => memory[name] as number };
      const value = below(200);
      return { text: number(value), run: () => value };
    }
    const [a, b] = [whole(depth - 1), whole(depth - 1)];
    const by = 1 + below(9);
    return pick<() => Piece<number>>([
      () => ({ text: `(${a.text} + ${b.text})`, run: (memory) => (a.run(memory) + b.run(memory)) | 0 }),
      () => ({ text: `(${a.text} - ${b.text})`, run: (memory) => (a.run(memory) - b.run(memory)) | 0 }),
      () => ({ text: `(${a.text} * ${b.text})`, run: (memory) => Number(BigInt.asIntN(32, BigInt(a.run(memory)) * BigInt(b.run(memory)))) }),
      () => ({ text: `(${a.text} ^ ${b.text})`, run: (memory) => a.run(memory) ^ b.run(memory) }),
      () => ({ text: `(${a.text} & ${b.text})`, run: (memory) => a.run(memory) & b.run(memory) }),
      () => ({ text: `((${a.text} & 0xffff) / ${number(by)})`, run: (memory) => Math.floor((a.run(memory) & 0xffff) / by) }),
      () => ({ text: `((${a.text} & 07777) % ${number(by)})`, run: (memory) => (a.run(memory) & 4095) % by }),
      () => ({ text: `(${a.text}, ${b.text})`, run: (memory) => (a.run(memory), b.run(memory)) }),
      () => { const c = truth(depth - 1); return { text: `(${c.text} ? ${a.text} : ${b.text})`, run: (memory) => (c.run(memory) ? a : b).run(memory) }; },
      () => {
        const [[name, pack], pair, high] = [pick(PACKS), vector(2, depth - 1), below(2) * 16];
        return { text: `int((pack${name}2x16(${pair.text}) >> ${high}) & 0xffffu)`, run: (memory) => (pack(pair.run(memory)), bytes.getUint16(high / 8, true)) };
      },
    ])();
  }

  function truth(depth: number): Piece<number> {
    const [a, b] = [whole(depth - 1), whole(depth - 1)];
    const sign = pick(['<', '>', '<=', '!='] as const);
    const one = { text: `${a.text} ${sign} ${b.text}`, run: (memory: Memory) => { const [x, y] = [a.run(memory), b.run(memory)]; return Number(sign === '<' ? x < y : sign === '>' ? x > y : sign === '<=' ? x <= y : x !== y); } };
    if (depth <= 0 || random() < 0.6) return one;
    const other = truth(depth - 1);
    return random() < 0.5
      ? { text: `(${one.text} && ${other.text})`, run: (memory) => Number(one.run(memory) && other.run(memory)) }
      : { text: `(${one.text} || ${other.text})`, run: (memory) => Number(one.run(memory) || other.run(memory)) };
  }

  function float(depth: number): Piece<number> {
    if (depth <= 0 || random() < 0.2) {
      const [name, value] = [pick(['x', 'y']), (below(33) - 16) / 8];
      return random() < 0.5 ? { text: name, run: (memory) => memory[name] as number } : { text: `(${value.toFixed(3)})`, run: () => value };
    }
    const [a, b] = [float(depth - 1), float(depth - 1)];
    return pick<() => Piece<number>>([
      () => ({ text: `(${a.text} + ${b.text})`, run: (memory) => f32(a.run(memory) + b.run(memory)) }),
      () => ({ text: `(${a.text} - ${b.text})`, run: (memory) => f32(a.run(memory) - b.run(memory)) }),
      () => ({ text: `(${a.text} * ${b.text})`, run: (memory) => f32(a.run(memory) * b.run(memory)) }),
      () => { const of = whole(depth - 1); return { text: `float(${of.text} & 31)`, run: (memory) => of.run(memory) & 31 }; },
      () => { const [of, at] = [vector(side(), depth - 1), below(2)]; return { text: `${of.text}[${at}]`, run: (memory) => of.run(memory)[at] }; },
      () => {
        const [columns, rows] = [side(), side()];
        const [of, column, row] = [matrix(columns, rows, depth - 1), below(columns), below(rows)];
        return { text: `${of.text}[${number(column)}].${'xyzw'[row]}`, run: (memory) => of.run(memory)[column][row] };
      },
    ])();
  }

  function vector(size: number, depth: number): Piece<number[]> {
    const meet = side();
    return pick<() => Piece<number[]>>([
      () => { const parts = Array.from({ length: size }, () => float(depth - 1)); return { text: `vec${size}(${parts.map(({ text }) => text).join(', ')})`, run: (memory) => parts.map((part) => part.run(memory)) }; },
      ...(depth <= 0 ? [] : [
        () => { const [m, v] = [matrix(meet, size, depth - 1), vector(meet, depth - 1)]; return { text: `(${m.text} * ${v.text})`, run: (memory: Memory) => product(m.run(memory), [v.run(memory)])[0] }; },
        () => { const [v, m] = [vector(meet, depth - 1), matrix(size, meet, depth - 1)]; return { text: `(${v.text} * ${m.text})`, run: (memory: Memory) => product(v.run(memory).map((x) => [x]), m.run(memory)).map(([x]) => x) }; },
        ...(size === 2 ? [() => {
          const [[name, pack, unpack], pair] = [pick(PACKS), vector(2, depth - 1)];
          return { text: `unpack${name}2x16(pack${name}2x16(${pair.text}))`, run: (memory: Memory) => { pack(pair.run(memory)); return unpack(); } };
        }] : []),
      ]),
    ])();
  }

  /** As a list of columns. */
  function matrix(columns: number, rows: number, depth: number): Piece<number[][]> {
    const name = columns === rows && random() < 0.5 ? `mat${columns}` : `mat${columns}x${rows}`;
    const known = columns === 2 && rows === 3 ? [() => ({ text: 'm', run: (memory: Memory) => memory.m as number[][] })] : [];
    const meet = side();
    return pick<() => Piece<number[][]>>([
      ...known, ...known,
      () => { const parts = Array.from({ length: columns }, () => vector(rows, 0)); return { text: `${name}(${parts.map(({ text }) => text).join(', ')})`, run: (memory) => parts.map((part) => part.run(memory)) }; },
      () => { const x = float(0); return { text: `${name}(${x.text})`, run: (memory) => grid(columns, rows, (column, row) => (column === row ? x.run(memory) : 0)) }; },
      ...(depth <= 0 ? [] : [
        () => { const of = matrix(rows, columns, depth - 1); return { text: `transpose(${of.text})`, run: (memory: Memory) => { const m = of.run(memory); return grid(columns, rows, (column, row) => m[row][column]); } }; },
        () => { const [a, b] = [vector(rows, depth - 1), vector(columns, depth - 1)]; return { text: `outerProduct(${a.text}, ${b.text})`, run: (memory: Memory) => { const [v, w] = [a.run(memory), b.run(memory)]; return grid(columns, rows, (column, row) => f32(v[row] * w[column])); } }; },
        () => { const [a, b] = [matrix(meet, rows, depth - 1), matrix(columns, meet, depth - 1)]; return { text: `(${a.text} * ${b.text})`, run: (memory: Memory) => product(a.run(memory), b.run(memory)) }; },
        () => { const [wide, high] = [side(), side()]; const of = matrix(wide, high, depth - 1); return { text: `${name}(${of.text})`, run: (memory: Memory) => { const m = of.run(memory); return grid(columns, rows, (column, row) => m[column]?.[row] ?? Number(column === row)); } }; },
        () => { const [a, b] = [matrix(columns, rows, depth - 1), matrix(columns, rows, depth - 1)]; return { text: `(${a.text} - ${b.text})`, run: (memory: Memory) => { const [m, n] = [a.run(memory), b.run(memory)]; return grid(columns, rows, (column, row) => f32(m[column][row] - n[column][row])); } }; },
      ]),
    ])();
  }

  const change = (): Step => pick<() => Step>([
    () => { const [name, value] = [pick(['i', 'j']), whole(2)]; return { text: `${name} = ${value.text}`, run: (memory) => { memory[name] = value.run(memory); return 'on'; } }; },
    () => { const name = pick(['i', 'j']); return { text: pick([`${name}++`, `++${name}`]), run: (memory) => { memory[name] = ((memory[name] as number) + 1) | 0; return 'on'; } }; },
    // Halved each time, so that no number leaves the floats however long it goes round.
    () => { const [name, value] = [pick(['x', 'y']), float(2)]; return { text: `${name} = clamp(${name} * 0.5 + ${value.text}, -9.0, 9.0)`, run: (memory) => { memory[name] = Math.min(Math.max(f32(f32((memory[name] as number) * 0.5) + value.run(memory)), -9), 9); return 'on'; } }; },
    () => { const value = float(2); return { text: `y = modf(${value.text} * 0.25, x)`, run: (memory) => { const v = f32(value.run(memory) * 0.25); memory.x = Math.trunc(v); memory.y = f32(v - Math.trunc(v)); return 'on'; } }; },
    () => { const value = matrix(2, 3, 1); return { text: `m = ${value.text} * 0.125`, run: (memory) => { memory.m = value.run(memory).map((column) => column.map((v) => f32(v * 0.125))); return 'on'; } }; },
  ])();

  const indent = (text: string) => text.replace(/^/gm, '  ');
  function block(depth: number, inLoop: boolean): Step {
    const steps = Array.from({ length: 1 + below(3) }, () => step(depth, inLoop));
    return {
      text: `{\n${steps.map(({ text }) => indent(text)).join('\n')}\n}`,
      run(memory) {
        for (const each of steps) {
          const left = each.run(memory);
          if (left !== 'on') return left;
        }
        return 'on';
      },
    };
  }

  function step(depth: number, inLoop: boolean): Step {
    const kind = random();
    if (kind < 0.15 && inLoop) {
      const [condition, how] = [truth(1), pick(['break', 'continue'] as const)];
      return { text: `if (${condition.text}) ${how};`, run: (memory) => (condition.run(memory) ? how : 'on') };
    }
    if (kind < 0.3 && depth > 0) {
      const [condition, then, otherwise] = [truth(1), block(depth - 1, inLoop), block(depth - 1, inLoop)];
      return { text: `if (${condition.text}) ${then.text} else ${otherwise.text}`, run: (memory) => (condition.run(memory) ? then : otherwise).run(memory) };
    }
    if (kind < 0.55 && depth > 0) return loop(depth);
    const parts = Array.from({ length: 1 + below(2) }, change);
    return { text: `${parts.map(({ text }) => text).join(', ')};`, run: (memory) => { for (const part of parts) part.run(memory); return 'on'; } };
  }

  /** Counts from one number to another in one of the ways that there are, and now and then ends before. */
  function loop(depth: number): Step {
    const which = loops++;
    const [name, other] = [`c${which}`, `d${which}`];
    const [from, to, by] = [below(3), 2 + below(6), 1 + below(2)];
    const kind = pick(['for', 'two', 'while', 'do', 'bare'] as const);
    counters.push(name);
    const body = block(depth - 1, true);
    counters.pop();
    const inner = body.text.slice(2);
    const text = {
      for: `for (int ${name} = ${from}; ${name} < ${number(to)}; ${name} += ${by}) ${body.text}`,
      two: `for (int ${name} = ${from}, ${other} = ${to}; ${name} < ${other}; ${name}++, ${other} -= ${by}) ${body.text}`,
      while: `int ${name} = ${from};\nwhile (${name} < ${to}) {\n  ${name} += ${by};\n${inner}`,
      do: `int ${name} = ${from};\ndo {\n  ${name} += ${by};\n${inner} while (${name} < ${to});`,
      bare: `int ${name};\nfor (${name} = ${from}; ; ) {\n  if (${name} >= ${to}) break;\n  ${name} += ${by};\n${inner}`,
    }[kind];
    return {
      text,
      run(memory) {
        const ahead = kind === 'for' || kind === 'two';
        let [at, end, times] = [from, to, 0];
        for (; at < end || (kind === 'do' && !times); ahead && (at += kind === 'two' ? 1 : by), kind === 'two' && (end -= by)) {
          times += 1;
          if (!ahead) at += by;
          memory[name] = at;
          if (body.run(memory) === 'break') break;
        }
        rounds(which, times);
        return 'on';
      },
    };
  }

  const steps = Array.from({ length: 3 + below(4) }, () => step(2, false));
  const source = `uniform vec2 u_resolution;
out vec4 colour;
void main() {
  int i = int(gl_FragCoord.x), j = int(gl_FragCoord.y) * 7 - 20;
  float x = gl_FragCoord.x * 0.125, y = 1.5;
  mat2x3 m = mat2x3(x, y, 1.0, -x, 0.5, y);
${steps.map(({ text }) => indent(text)).join('\n')}
  colour = vec4((i ^ j) & 0xffff, ((i ^ j) >> 16) & 0xffff, x + 16.0 * y, m[0].x + 2.0 * m[1].y + 4.0 * m[1].z);
}
`;
  return {
    source,
    /** What the program gives out at a pixel, by the JavaScript. */
    run(column: number, row: number): number[] {
      const x = f32((column + 0.5) * 0.125);
      const memory: Memory = { i: column, j: row * 7 - 20, x, y: 1.5, m: [[x, 1.5, 1], [-x, 0.5, 1.5]] };
      for (const each of steps) each.run(memory);
      const [i, j, m] = [memory.i as number, memory.j as number, memory.m as number[][]];
      const last = f32(f32(m[0][0] + f32(2 * m[1][1])) + f32(4 * m[1][2]));
      return [(i ^ j) & 0xffff, ((i ^ j) >> 16) & 0xffff, f32((memory.x as number) + f32(16 * (memory.y as number))), last];
    },
  };
}

const grid = (columns: number, rows: number, at: (column: number, row: number) => number) => Array.from({ length: columns }, (_, column) => Array.from({ length: rows }, (_, row) => at(column, row)));
/** Two matrices, each a list of columns. */
const product = (a: number[][], b: number[][]) => grid(b.length, a[0].length, (column, row) => a.map((each, k) => f32(each[row] * b[column][k])).reduce((sum, v) => f32(sum + v)));
