/**
 * # Faults
 *
 * The simulation exists twice, in GLSL and in WGSL, and the two must move every particle alike.
 * How good is that check? This module breaks the WGSL on purpose, one token at a time, and hunts
 * for a particle that gives the fault away. A case that does is then shrunk, and both programs are
 * traced on it to find the first number that differs.
 */

import { restingPointer } from '../field/pointer.ts';
import { updateVertex } from '../field/shaders.ts';
import { simulate } from '../field/wgsl.ts';
import { gen, recorded, shrink, type Gen, type Random } from '../property.ts';
import { compileGlsl } from '../shader/glsl.ts';
import { interpret } from '../shader/interpret.ts';
import type { Shader } from '../shader/ir.ts';
import { tokenize, type Token } from '../shader/lexer.ts';
import { load, type Program } from '../shader/wasm.ts';
import { compileWgsl } from '../shader/wgsl.ts';
import { describeEvent, lineAt, lineStarts } from './annotate.ts';
import { uniformsFor, type StepInput } from './twin.ts';

/** The shader as a reader meets it, without the blank line its template begins with. */
export const simulation = simulate.trim();

/** One token of a source, and what to put in its place. */
export type Fault = { start: number; end: number; was: string; now: string };

const lastDigit = (text: string) => text.replace(/(\d)(?=[eiuf]|$)/, (digit) => String((Number(digit) + 1) % 10));

const swaps: Record<string, string[]> = {
  '+': ['-', '*'], '-': ['+'], '*': ['/', '+'], '/': ['*'], '<': ['>', '<='], '>': ['<', '>='], '>=': ['<', '>'],
  '||': ['&&'], '^': ['&', '|'], '>>': ['<<'], '+=': ['-='], '*=': ['/='],
  min: ['max'], max: ['min'], floor: ['fract', 'abs'], abs: ['floor'], fract: ['floor'],
};

/** Every way to change one token: a number's last digit, an operator, a swizzle's letter, a built-in. */
function changes(token: Token, before: Token | undefined): string[] {
  if (token.kind === 'number') return [lastDigit(token.text)];
  if (before?.text === '.' && /^[xyzw]{1,4}$/.test(token.text)) {
    return Array.from(token.text, (letter, i) => token.text.slice(0, i) + 'xyzw'['yzwx'.indexOf(letter)] + token.text.slice(i + 1));
  }
  return Object.hasOwn(swaps, token.text) ? swaps[token.text] : [];
}

/** All faults in the WGSL's functions. The struct above them is held to the renderer by a test of its own. */
export function faultsOf(source: string = simulation): Fault[] {
  const tokens = tokenize(source).filter((token) => token.kind !== 'comment');
  const body = source.indexOf('fn pcg');
  return tokens.flatMap((token, i) => {
    if (token.start < body || (tokens[i - 1]?.text === '(' && tokens[i - 2]?.text === 'workgroup_size')) return [];
    return changes(token, tokens[i - 1]).map((now) => ({ start: token.start, end: token.end, was: token.text, now }));
  });
}

export const withFault = ({ start, end, now }: Fault, source: string = simulation) => source.slice(0, start) + now + source.slice(end);

/** Whether a changed number is still the same one in 32 bits, so that nothing was changed at all. */
export const isSameNumber = ({ was, now }: Fault) =>
  /^\d/.test(now) && !/[iu]$/.test(now) && Math.fround(parseFloat(now)) === Math.fround(parseFloat(was));

const CAPACITY = 1024;

/** One particle and everything its update depends on. */
export type Case = { index: number; particle: number[]; input: StepInput };

/** Cases that reach every part of the shader. The simplest draw, zero, stands for the calmest value. */
export const anyCase: Gen<Case> = (random) => {
  const resting = restingPointer();
  const particle = [gen.float(-0.05, 1.05)(random), gen.float(-0.05, 1.05)(random), random(), random()].map(Math.fround);
  const index = gen.int(0, CAPACITY - 1)(random);
  const stirred = random() > 0.5;
  const far = random() > 0.9; // Far enough for the noise's own period to wrap.
  return {
    index,
    particle,
    input: {
      time: random() * (far ? 100_000 : 1000),
      dt: random() > 0.7 ? 0.05 : 1 / 60,
      aspect: 1 + random(),
      frame: gen.int(1, 1e6)(random),
      count: random() > 0.9 ? gen.int(0, CAPACITY)(random) : CAPACITY,
      pointer: stirred ? { x: random(), y: random(), strength: 1, vx: random() * 4, vy: random() * 4 } : resting,
    },
  };
};

export type Rival = { shader: Shader; run(input: Case): number[] };

async function rival(shader: Shader): Promise<Rival> {
  const program: Program = await load(shader, CAPACITY);
  return {
    shader,
    run({ index, particle, input }) {
      // WebGL draws only the first `count` particles; the WGSL has to leave the others alone itself.
      if (shader.language === 'glsl' && index >= input.count) return particle;
      const uniforms = uniformsFor(shader.language, input);
      for (const name in uniforms) program.set(name, uniforms[name]);
      program.state.set(particle, index * 4);
      program.run(index, index + 1);
      return Array.from(program.state.subarray(index * 4, index * 4 + 4));
    },
  };
}

export type Finding = {
  /** Cases that passed before one failed. */
  after: number;
  simplest: Case;
  expected: number[];
  got: number[];
  /** Where the two runs first part, on that case: a line of the broken WGSL, and its value here and there. */
  first: { line: number; got: string; expected: string } | null;
};

export type Hunt = {
  /** Runs this many more cases. Returns what was found, or null. */
  search(cases: number): Finding | null;
  readonly searched: number;
};

const differs = (a: readonly number[], b: readonly number[]) => a.some((value, k) => !Object.is(value, b[k]));

/** The first statement whose value differs between two runs of nearly the same program. */
function firstDifference(good: Shader, bad: Shader, { index, particle, input }: Case): Finding['first'] {
  const state = new Float32Array((index + 1) * 4);
  state.set(particle, index * 4);
  const [a, b] = [good, bad].map((shader) => interpret(shader, { uniforms: uniformsFor('wgsl', input), state, index }).trace);
  const lines = [good, bad].map(({ source }) => lineStarts(source));
  // Statements are paired by their order. With lines added or gone, the pairs would mean nothing.
  if (lines[0].length !== lines[1].length) return null;
  const at = b.steps.findIndex((step, i) => a.steps[i] === undefined || differs(b.values[step], a.values[a.steps[i]]));
  if (at < 0 || a.steps[at] === undefined) return null;
  const line = lineAt(lines[1], b.nodes[b.steps[at]].end);
  if (line !== lineAt(lines[0], a.nodes[a.steps[at]].end)) return null;
  const [got, expected] = [describeEvent(b, b.steps[at]), describeEvent(a, a.steps[at])];
  if (got !== expected) return { line: line + 1, got, expected };
  // Only the last bits differ: nine digits always tell two of these numbers apart.
  const [exact, meant] = [b.values[b.steps[at]], a.values[a.steps[at]]].map((value) => value.map((v) => String(Number(v.toPrecision(9)))).join(', ').replaceAll('-', '−'));
  return { line: line + 1, got: exact, expected: meant };
}

/** Compares a WGSL source with the GLSL the site ships. Throws a `ShaderError` if it does not compile. */
export async function startHunt(source: string, seed: Random): Promise<Hunt> {
  const suspect = compileWgsl(source);
  const [reference, broken] = await Promise.all([rival(compileGlsl(updateVertex)), rival(suspect)]);
  const fails = (value: Case) => differs(reference.run(value), broken.run(value));
  const { random, draws } = recorded(seed);
  let searched = 0;

  return {
    get searched() {
      return searched;
    },
    search(cases) {
      for (let i = 0; i < cases; i++) {
        draws.length = 0;
        if (!fails(anyCase(random))) {
          searched += 1;
          continue;
        }
        const { value } = shrink(anyCase, fails, draws);
        return { after: searched, simplest: value, expected: reference.run(value), got: broken.run(value), first: firstDifference(compileWgsl(simulation), suspect, value) };
      }
      return null;
    },
  };
}
