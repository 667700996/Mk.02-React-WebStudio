/**
 * # Limits
 *
 * Can the field ever break? A particle whose place is no number is lost: it is not drawn, and it is
 * not outside the picture either, so nothing replaces it before its time is up. No number of frames
 * without an accident answers that. A proof does, by the oldest kind there is:
 *
 * * Every particle starts within a box (`box.ts`).
 * * From anywhere within the box, a step leads back into it, whatever the pointer does, whenever it
 *   is, and whichever particle it is. `rangesOf` finds the limits of every number on the way.
 *
 * So none ever leaves it, on any GPU that does each operation as WGSL demands. One that adds in another
 * order, which WGSL allows as well, is not covered. Meanwhile real particles go through the same lines, and each of their
 * numbers is held against its limits: a proof can have a mistake in it, too.
 *
 * For a flow that a visitor wrote the proof may fail. Then a particle is looked for that does break.
 */

import { isAnything } from '../shader/enclose.ts';
import { interpret } from '../shader/interpret.ts';
import type { Expr, Shader, Statement } from '../shader/ir.ts';
import { rangesOf, type Limits, type Premises, type Range, type Ranges } from '../shader/ranges.ts';
import { BOX, inBox } from './box.ts';
import { inputNames } from './prove.ts';
import type { Language } from './twin.ts';

const WORD: Limits = [0, 2 ** 32 - 1];

/** What a step can be given within `seconds` of the start, on a canvas of this shape. */
export type Setting = { seconds: number; aspect: Limits; dt: Limits; pointer: Limits };

export function premisesFor(shader: Shader, language: Language, { seconds, aspect, dt, pointer }: Setting): Premises {
  // The wake: `movePointer` lets no speed beyond 6 into it. The start is within the first thousand seconds.
  const given: Record<string, Limits> = { 0: [0, 0], time: [0, 1000 + seconds], dt, aspect, frame: WORD, count: WORD, 'pointer x': pointer, 'pointer y': pointer, strength: [0, 1], 'velocity x': [-6, 6], 'velocity y': [-6, 6] };
  const nameOf = inputNames(language);
  return { state: BOX, uniforms: Object.fromEntries(shader.uniforms.map((variable) => [variable.name, Array.from({ length: variable.type.size }, (_, k) => given[nameOf(variable, k)])])) };
}

/** The limits of what a statement gives, by component. */
export type Row = { start: number; end: number; ranges: readonly Range[]; scalar: 'f32' | 'i32' | 'u32' | 'bool' };
/** The place where a number may be lost. */
export type Suspect = { start: number; end: number; what: 'nan' | 'infinite' };

export type Proof = {
  /** Whether every particle stays in the box for certain. */
  holds: boolean;
  rows: Row[];
  suspects: Suspect[];
  /** How many numbers of a step have limits. */
  numbers: number;
};

const isStatement = (node: Expr | Statement): node is Statement => ['set', 'store', 'return', 'if'].includes(node.op);
const scalarOf = (node: Statement): Row['scalar'] =>
  node.op === 'set' || node.op === 'store' ? node.variable.type.scalar : node.op === 'return' && node.value ? node.value.type.scalar : 'bool';

export function proofFrom({ of, state, doubts }: Ranges): Proof {
  const rows = [...of].flatMap(([node, ranges]) => (isStatement(node) && ranges.length ? [{ start: node.start, end: node.end, ranges, scalar: scalarOf(node) }] : []));
  return {
    holds: state.every(({ low, high }, k) => low >= BOX[k][0] && high <= BOX[k][1]),
    rows: rows.sort((a, b) => a.start - b.start),
    suspects: doubts.map(({ node: { start, end }, what }) => ({ start, end, what })),
    numbers: [...of].reduce((sum, [node, ranges]) => sum + (isStatement(node) ? 0 : ranges.length), 0),
  };
}

/** From here a proof is looked for that lasts as long as it can, and here it is long enough, seconds. */
const YEAR = 31_557_600;
const [SHORTEST, LONGEST] = [3600, 1024 * YEAR];

/**
 * Tries longer and longer times, and then those between the last that could be proven and the first
 * that could not, until they are a hundredth apart. Yields every attempt; those that hold reach further
 * each time. The last that failed tells why it ends there.
 */
export function* proveLongest(shader: Shader, premises: (seconds: number) => Premises): Generator<{ seconds: number; ranges: Ranges; proof: Proof }> {
  let [good, bad] = [0, Infinity];
  for (let seconds = SHORTEST; bad > good * 1.01 && good < LONGEST; seconds = !good ? 0 : bad < Infinity ? Math.sqrt(good * bad) : Math.max(YEAR, good * 2)) {
    if (!seconds) return; // Not even an hour.
    const ranges = rangesOf(shader, premises(seconds));
    const proof = proofFrom(ranges);
    if (proof.holds) good = seconds;
    else bad = seconds;
    yield { seconds, ranges, proof };
  }
}

/** What was seen of real particles: for each row four components, and for each of those every particle of the last look. */
export type Seen = {
  low: Float32Array;
  high: Float32Array;
  last: Float32Array;
  particles: number;
  /** How many numbers were held against their limits so far, and how many were not within them. */
  checked: number;
  outside: number;
  /** Particles of the last look that were lost before it. The limits do not speak of them. */
  lost: number;
};

/** Holds the numbers of real particles against their limits. */
export function createCheck(shader: Shader, ranges: Ranges, rows: readonly Row[]) {
  const at = new Map(rows.map(({ start }, i) => [start, i]));
  const low = new Float32Array(rows.length * 4).fill(Infinity);
  const high = new Float32Array(rows.length * 4).fill(-Infinity);
  let [checked, outside] = [0, 0];

  /** `state`: four numbers for each particle. `index`: which ones they are. */
  return function look(state: Float32Array, index: readonly number[], uniforms: Record<string, number[]>): Seen {
    const last = new Float32Array(rows.length * 4 * index.length).fill(NaN);
    let lost = 0;
    index.forEach((number, n) => {
      if (!inBox(state.subarray(n * 4, n * 4 + 4))) return void (lost += 1);
      // The interpreter finds a particle by its number, and here are only a few of them.
      const { trace } = interpret(shader, { uniforms, state: only(state.subarray(n * 4, n * 4 + 4), number), index: number });
      trace.nodes.forEach((node, event) => {
        const limits = ranges.of.get(node as Expr);
        if (!limits) return;
        const values = trace.values[event];
        checked += values.length;
        values.forEach((value, k) => {
          if (!(value >= limits[k].low && value <= limits[k].high) && !isAnything(limits[k])) outside += 1;
        });
        const row = isStatement(node as Statement) ? at.get(node.start) : undefined;
        if (row === undefined) return;
        values.forEach((value, k) => {
          if (Number.isNaN(value)) return;
          low[row * 4 + k] = Math.min(low[row * 4 + k], value);
          high[row * 4 + k] = Math.max(high[row * 4 + k], value);
          last[(row * 4 + k) * index.length + n] = value;
        });
      });
    });
    return { low, high, last, particles: index.length, checked, outside, lost };
  };
}

/** A buffer of particles in which only one is known. */
const only = (particle: ArrayLike<number>, index: number): ArrayLike<number> => new Proxy([] as number[], { get: (_, at) => particle[Number(at) - index * 4] });

/** A particle that a step throws out of the box, and what happened to it. `pointer` is null if nobody has to be there. */
export type Loss = { particle: number[]; time: number; pointer: { x: number; y: number } | null; at: Suspect; tries: number };

/** Particles tried at random, and steps towards trouble from the most promising of them. */
const [SCOUTS, STEPS] = [400, 1600];

/**
 * Looks for a particle that a step throws out of the box. Those are often single points, so after a
 * while the search goes where a suspect comes closest to failing: where a divisor is smallest, or a
 * root is taken of the least number. What is found is made simpler, as long as the particle is still lost.
 */
export function findLoss(shader: Shader, premises: Premises, { suspects }: Proof, random: () => number = Math.random): Loss | { tries: number } {
  const names = shader.uniforms.flatMap(({ name }) => premises.uniforms[name].map((limits, k) => ({ name, k, limits })));
  const limits = [...BOX, ...names.map((each) => each.limits)];
  const nameOf = inputNames(shader.language);
  const place = (name: string) => 4 + shader.uniforms.flatMap((variable) => premises.uniforms[variable.name].map((_, k) => nameOf(variable, k))).indexOf(name);
  const by = new Map(suspects.map((suspect) => [`${suspect.start} ${suspect.end}`, suspect]));

  function run(input: readonly number[]): { danger: number; at: Suspect | null; lost: boolean } {
    const uniforms: Record<string, number[]> = {};
    names.forEach(({ name, k }, i) => ((uniforms[name] ??= [])[k] = input[4 + i]));
    const { trace, state } = interpret(shader, { uniforms, state: input.slice(0, 4) });
    let [danger, at] = [Infinity, null as Suspect | null];
    trace.nodes.forEach((node, event) => {
      const suspect = by.get(`${node.start} ${node.end}`);
      if (!suspect || !('type' in node)) return;
      if (!at && !trace.values[event].every(Number.isFinite)) at = suspect;
      const inputs = trace.inputs[event].map((from) => trace.values[from]);
      const near = node.op === 'binary' && node.operator === '/' ? inputs[1].map(Math.abs) : node.op === 'builtin' && node.name === 'sqrt' ? inputs[0] : trace.values[event].map((value) => 1 / Math.abs(value));
      danger = Math.min(danger, ...near);
    });
    return { danger, at, lost: !inBox(state) };
  }

  let best = { input: [] as number[], danger: Infinity };
  for (let tries = 1; tries <= SCOUTS + STEPS; tries++) {
    // From far to near: at the end the steps are as small as the numbers allow.
    const reach = tries <= SCOUTS ? 1 : 0.5 ** ((tries - SCOUTS) / STEPS * 26);
    const input = limits.map(([low, high], i) => {
      const from = tries <= SCOUTS ? low : best.input[i];
      const to = tries <= SCOUTS ? low + random() * (high - low) : from + (random() < 0.4 ? (random() * 2 - 1) * reach * (high - low) : 0);
      return Math.fround(Math.max(low, Math.min(high, to)));
    });
    const { danger, at, lost } = run(input);
    if (lost && at) {
      let [simple, cause] = [input, at];
      const without = (...parts: string[]) => {
        const next = simple.map((value, i) => (parts.some((name) => place(name) === i) ? 0 : value));
        const again = run(next);
        if (again.lost && again.at) [simple, cause] = [next, again.at];
      };
      without('strength', 'velocity x', 'velocity y');
      without('time');
      return { particle: simple.slice(0, 4), time: simple[place('time')], pointer: simple[place('strength')] ? { x: simple[place('pointer x')], y: simple[place('pointer y')] } : null, at: cause, tries };
    }
    if (danger <= best.danger || !best.input.length) best = { input, danger };
  }
  return { tries: SCOUTS + STEPS };
}
