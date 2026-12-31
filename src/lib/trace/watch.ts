/**
 * # A stop that is foretold
 *
 * A debugger stops a program where a condition holds. Here the condition is a line of the shader,
 * written by the visitor in the shader's own words, and it is asked of every particle in every frame.
 *
 * The program is a simulation, so there is no need to wait and see. A second copy of the twin runs ahead
 * of the first, up to ten seconds, until the condition comes true for a particle. The page then says when
 * that will be, where, and for which one, and lets the field run into it. Only the visitor cannot be
 * foretold: when the pointer moves, the lookout starts again from the present.
 *
 * To count, a condition must *become* true: a particle for which it held a frame before does not stop anything.
 */

import { easePointer } from '../field/pointer.ts';
import { updateVertex } from '../field/shaders.ts';
import { simulate } from '../field/wgsl.ts';
import { compileGlsl } from '../shader/glsl.ts';
import { interpret } from '../shader/interpret.ts';
import { describeType, type, type Expr, type Shader, type Statement, type Variable } from '../shader/ir.ts';
import { ShaderError, tokenize } from '../shader/lexer.ts';
import { load } from '../shader/wasm.ts';
import { compileWgsl } from '../shader/wgsl.ts';
import { uniformsFor, type Language, type StepInput } from './twin.ts';

/** A condition as a line of the program: the last one before a particle that is due is reborn. */
export type Watch = { text: string; language: Language; shader: Shader };

/** What one may write at most, in characters. */
export const LONGEST = 200;
/** How far ahead to look, in frames: ten seconds. */
export const HORIZON = 600;

/** The statement before which the line is put. Both languages spell it alike. */
const BEFORE = '  if (age >= 1.0 || outside) {';
const HEADS: Record<Language, string> = { wgsl: '  let stop = ', glsl: '  bool stop = ' };

/** Puts a condition into the program. Throws a `ShaderError` with its line and column if it will not do. */
export function watchFor(condition: string, language: Language, source = language === 'wgsl' ? simulate : updateVertex): Watch {
  const text = condition.trim();
  const lead = condition.length - condition.trimStart().length;
  const wrong = (message: string, at: number) => new ShaderError(message, condition, Math.min(condition.length, lead + at));
  if (!text) throw wrong('There is nothing here yet', 0);
  if (text.length > LONGEST) throw wrong(`Too long: ${LONGEST} characters are the most`, LONGEST);
  // One expression, and nothing after it that would be another line of the program.
  const foreign = text.search(/[^ -~]/);
  if (foreign >= 0) throw wrong('One condition, on one line, is all there is room for', foreign);
  const tokens = tokenize(text);
  const odd = tokens.find((token) => token.kind === 'comment' || token.kind === 'directive' || /^[;{}]$/.test(token.text));
  if (odd) throw wrong('One condition, on one line, is all there is room for', odd.start);
  const change = tokens.find((token) => /^(=|\+\+|--|<<=|>>=|[+\-*/&|^]=)$/.test(token.text));
  if (change) throw wrong('This would change something. A condition only compares, as in age == 0.5', change.start);

  const at = source.indexOf(BEFORE);
  try {
    const shader = (language === 'wgsl' ? compileWgsl : compileGlsl)(`${source.slice(0, at)}${HEADS[language]}${text};\n${source.slice(at)}`);
    const { scalar, size } = stopIn(shader).value.type;
    if (scalar !== 'bool' || size !== 1) throw new ShaderError(`stop is bool, its value ${describeType({ scalar, size })}`, text, 0);
    return { text, language, shader };
  } catch (error) {
    if (!(error instanceof ShaderError)) throw error;
    const said = error.message.replace(/^\d+:\d+ /, '');
    const [, given] = /^stop is bool, its value (.+)$/.exec(said) ?? [];
    if (given?.endsWith('<bool>')) throw wrong('This has an answer for each component. Take one, as in unit.x > 0.5, or ask whether any(…) is true', 0);
    if (given) throw wrong('This is a number. Compare it with another, as in age > 0.5', 0);
    throw wrong(said.replace(/^Expected ;, found/, 'Nothing more is expected here, but there is'), Math.max(0, error.column - 1 - HEADS[language].length));
  }
}

const stopIn = ({ entry }: Shader) => entry.body.find((each): each is Extract<Statement, { op: 'set' }> => each.op === 'set' && each.variable.name === 'stop')!;

/**
 * The same program with its answer in the sign of the last number it stores. That number is the
 * particle's seed, which is never negative and never changes, so there is room for one more bit.
 */
export function signed(shader: Shader): Shader {
  const nowhere = { start: 0, end: 0 };
  const F32 = type('f32');
  const constant = (value: number[]): Expr => ({ ...nowhere, op: 'const', type: type('f32', value.length), value });
  const { variable } = stopIn(shader);
  const holds: Expr = { ...nowhere, op: 'convert', type: F32, of: { ...nowhere, op: 'read', type: variable.type, variable } };
  const twice: Expr = { ...nowhere, op: 'binary', operator: '*', type: F32, left: constant([-2]), right: holds };
  const sign: Expr = { ...nowhere, op: 'binary', operator: '+', type: F32, left: constant([1]), right: twice };
  const V4 = type('f32', 4);
  const mark = (value: Expr): Expr => ({ ...nowhere, op: 'binary', operator: '*', type: V4, left: value, right: { ...nowhere, op: 'construct', type: V4, parts: [constant([1, 1, 1]), sign] } });
  const particle = (to: Variable) => to.space === 'storage' || (to.space === 'output' && !to.slot);
  const body = shader.entry.body.map((each): Statement => ((each.op === 'store' || each.op === 'set') && particle(each.variable) ? { ...each, value: mark(each.value) } : each));
  const entry = { ...shader.entry, body };
  return { ...shader, entry, functions: shader.functions.map((func) => (func === shader.entry ? entry : func)) };
}

/** Whether the condition holds for one particle, by the interpreter. */
export function holdsFor({ shader, language }: Watch, input: StepInput, state: Float32Array, index: number): boolean {
  const { trace } = interpret(shader, { uniforms: uniformsFor(language, input), state, index });
  const { start } = stopIn(shader);
  return trace.steps.some((step) => trace.nodes[step].start === start && trace.nodes[step].op === 'set' && !!trace.values[step][0]);
}

/** A moment to come: the frame, the particle, how many others share it, and where that is, in unit space. */
export type Sighting = { frame: number; index: number; count: number; x: number; y: number };

export type Lookout = {
  watch: Watch;
  /** The next time that the condition comes true, once it is known. */
  next: Sighting | null;
  /** The last frame that has been looked at. */
  reach: number;
  /** Starts from a state and the input that leads to the frame after it, and looks at that frame. */
  start(state: Float32Array, input: StepInput, inside: boolean, particles: number): void;
  /** Looks at one frame more. */
  advance(): void;
  /** The particles for which it holds in a frame, a 1 for each, if that frame is known. */
  at(frame: number): Uint8Array | undefined;
  /** Drops what is known of the frames before one. */
  forget(frame: number): void;
};

export async function createLookout(watch: Watch, capacity: number): Promise<Lookout> {
  const program = await load(signed(watch.shader), capacity);
  const seeds = new Uint32Array(program.state.buffer, program.state.byteOffset, capacity * 4);
  const known = new Map<number, Uint8Array>();
  const from = new Float32Array(capacity * 4);
  let input: StepInput;
  let inside = false;
  let particles = capacity;

  const lookout: Lookout = {
    watch,
    next: null,
    reach: 0,
    start(state, first, within, count) {
      const past = known.get(first.frame - 1);
      known.clear();
      if (past) known.set(first.frame - 1, past);
      program.state.set(state);
      [input, inside, particles] = [first, within, count];
      lookout.next = null;
      lookout.advance();
    },
    advance() {
      from.set(program.state);
      const uniforms = uniformsFor(watch.language, input);
      for (const name in uniforms) program.set(name, uniforms[name]);
      program.run(0, particles);
      const holds = new Uint8Array(particles);
      const past = known.get(input.frame - 1);
      let count = 0;
      let index = 0;
      for (let i = 0; i < particles; i++) {
        const at = i * 4 + 3;
        if (!(seeds[at] >>> 31)) continue;
        seeds[at] &= 0x7fffffff;
        holds[i] = 1;
        // Without a frame before, nobody can say that it has just come true.
        if (past && !past[i] && !count++) index = i;
      }
      known.set(input.frame, holds);
      if (count) lookout.next = { frame: input.frame, index, count, x: from[index * 4], y: from[index * 4 + 1] };
      lookout.reach = input.frame;
      input = { ...input, time: input.time + input.dt, frame: input.frame + 1, pointer: { ...input.pointer } };
      easePointer(input.pointer, inside, input.dt);
    },
    at: (frame) => known.get(frame),
    forget(frame) {
      for (const each of known.keys()) if (each < frame) known.delete(each);
    },
  };
  return lookout;
}

/** Some to begin with. Both languages know these words. */
export const EXAMPLES: ReadonlyArray<{ name: string; text: string }> = [
  { name: 'Dead centre', text: 'length(p) < 0.003' },
  { name: 'Very fast', text: 'length(velocity) > 0.28' },
  { name: 'Standing still', text: 'length(velocity) < 0.0002' },
  { name: 'Into the corner', text: 'min(unit.x, unit.y) > 0.985' },
];
