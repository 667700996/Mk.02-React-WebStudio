/**
 * Seeded faults: how much would the GLSL–WGSL comparison miss? Changes the WGSL simulation in one
 * place at a time (the last digit of a number, one operator, one swizzle letter, one built-in),
 * runs it against the untouched GLSL on the same particles, and lists the faults that got away.
 *
 *     node scripts/mutants.ts
 */
import { updateVertex } from '../src/lib/field/shaders.ts';
import { simulate } from '../src/lib/field/wgsl.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import type { Shader } from '../src/lib/shader/ir.ts';
import { tokenize, type Token } from '../src/lib/shader/lexer.ts';
import { load } from '../src/lib/shader/wasm.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { uniformsFor, type Language, type StepInput } from '../src/lib/trace/twin.ts';
import { mulberry32 } from '../tests/support/property.ts';

const PARTICLES = 1024;
const random = mulberry32(7);

// Dispatches that reach every part of the shader: calm, stirred, long steps, particles about to die.
const cases = Array.from({ length: 12 }, (_, i) => {
  const state = Float32Array.from({ length: PARTICLES * 4 }, (_, k) => (k % 4 < 2 ? random() * 1.1 - 0.05 : random()));
  const input: StepInput = {
    time: random() * (i === 11 ? 100_000 : 1000), // The last goes far enough for the noise's own period to wrap.
    dt: i % 3 ? 1 / 60 : 0.05,
    aspect: 0.5 + random() * 2,
    frame: 1 + Math.floor(random() * 1e6),
    count: i % 4 ? PARTICLES : PARTICLES - 100,
    pointer: { x: random(), y: random(), strength: i % 2, vx: random() * 4 - 2, vy: random() * 4 - 2 },
  };
  return { state, input };
});

async function outputs(shader: Shader, language: Language) {
  const program = await load(shader, PARTICLES);
  return cases.map(({ state, input }) => {
    program.state.set(state);
    const uniforms = uniformsFor(language, input);
    for (const name in uniforms) program.set(name, uniforms[name]);
    program.run(0, PARTICLES);
    // WebGL draws only the first `count` particles, and the WGSL must leave the others as they were.
    if (language === 'glsl') program.state.set(state.subarray(input.count * 4), input.count * 4);
    return program.state.slice();
  });
}

const lastDigit = (text: string) => text.replace(/(\d)(?=[eiuf]|$)/, (digit) => String((Number(digit) + 1) % 10));

const swaps: Record<string, string[]> = {
  '+': ['-', '*'], '-': ['+'], '*': ['/', '+'], '/': ['*'], '<': ['>', '<='], '>': ['<', '>='], '>=': ['<', '>'],
  '||': ['&&'], '^': ['&', '|'], '>>': ['<<'], '+=': ['-='], '*=': ['/='],
  min: ['max'], max: ['min'], floor: ['fract', 'abs'], abs: ['floor'], fract: ['floor'],
};

/** Every way to change one token, as replacement texts. */
function faults(token: Token, before: Token | undefined): string[] {
  if (token.kind === 'number') return [lastDigit(token.text)];
  if (before?.text === '.' && /^[xyzw]{1,4}$/.test(token.text)) {
    return Array.from(token.text, (letter, i) => token.text.slice(0, i) + 'xyzw'['yzwx'.indexOf(letter)] + token.text.slice(i + 1));
  }
  return Object.hasOwn(swaps, token.text) ? swaps[token.text] : [];
}

const reference = await outputs(compileGlsl(updateVertex), 'glsl');
const tokens = tokenize(simulate).filter((token) => token.kind !== 'comment');
const body = simulate.indexOf('fn pcg'); // The struct above it is checked by the uniform test.
const totals = { tried: 0, refused: 0, same: 0, caught: 0 };
const escaped: string[] = [];

for (const [i, token] of tokens.entries()) {
  if (token.start < body || tokens[i - 1]?.text === '(' && tokens[i - 2]?.text === 'workgroup_size') continue;
  for (const text of faults(token, tokens[i - 1])) {
    totals.tried += 1;
    if (token.kind === 'number' && !/[iu]$/.test(text) && Math.fround(parseFloat(text)) === Math.fround(parseFloat(token.text))) {
      totals.same += 1; // The same 32-bit number: nothing was changed.
      continue;
    }
    let shader: Shader;
    try {
      shader = compileWgsl(simulate.slice(0, token.start) + text + simulate.slice(token.end));
    } catch {
      totals.refused += 1;
      continue;
    }
    const results = await outputs(shader, 'wgsl');
    if (results.some((state, k) => state.some((value, j) => !Object.is(value, reference[k][j])))) totals.caught += 1;
    else {
      const from = simulate.lastIndexOf('\n', token.start) + 1;
      const to = simulate.indexOf('\n', token.start);
      escaped.push(`${token.text} → ${text} at ${token.start - from + 1} in: ${simulate.slice(from, to).trim()}`);
    }
  }
}

const judged = totals.caught + escaped.length;
console.log(`${totals.tried} faults: ${totals.refused} refused by the type checker, ${totals.same} the same 32-bit number, ${judged} run`);
console.log(`Caught by comparison: ${totals.caught} of ${judged} (${((100 * totals.caught) / judged).toFixed(1)}%)`);
if (escaped.length) console.log(`Not caught:\n  ${escaped.join('\n  ')}`);
