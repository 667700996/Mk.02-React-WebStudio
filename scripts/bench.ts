/**
 * Micro-benchmarks for the hot paths, with no benchmarking library: warm up, then time many
 * batches and report the median and the spread, so one noisy batch cannot move the result.
 *
 *     npm run bench
 */
import { readFileSync } from 'node:fs';
import { createGovernor, tiers } from '../src/lib/field/governor.ts';
import { createHearing } from '../src/decide/hearing.ts';
import { sameSum } from '../src/decide/questions.ts';
import { findingOf } from '../src/exact/curve/tell.ts';
import { EXAMPLES as FORMULAS } from '../src/exact/examples.ts';
import { fraction, over } from '../src/exact/numbers/fraction.ts';
import { frameAround } from '../src/exact/plot/frames.ts';
import { machinesFor, picture } from '../src/exact/plot/picture.ts';
import { taped } from '../src/exact/plot/tape.ts';
import { usualRows } from '../src/exact/plot/usual.ts';
import { EXAMPLES as FUNCTIONS } from '../src/compile/examples.ts';
import { lookInto } from '../src/compile/inquiry.ts';
import { EXAMPLES } from '../src/silicon/examples.ts';
import { compile } from '../src/silicon/language/build.ts';
import { settle } from '../src/silicon/prove/claims.ts';
import { createTries } from '../src/silicon/prove/tries.ts';
import { fuzzyMatch } from '../src/lib/fuzzy.ts';
import { restingPointer } from '../src/lib/field/pointer.ts';
import { parseLiterate } from '../src/lib/literate.ts';
import { link } from '../src/atlas/linker.ts';
import { parse } from '../src/mirror/language/parse.ts';
import { mulberry32 } from '../src/lib/property.ts';
import { interpret } from '../src/lib/shader/interpret.ts';
import { generate } from '../src/lib/shader/wasm.ts';
import { codeFiles } from '../src/lib/sourceFiles.ts';
import { sourceModules } from '../src/lib/sourceIndex.ts';
import { simplify, solveSpring, springEasing, springs, type Point } from '../src/lib/spring.ts';
import { simulation, startHunt } from '../src/lib/trace/faults.ts';
import { GRID, MEMORY, replay, type DrawnFrame } from '../src/lib/trace/picture.ts';
import { compileField, createTwin, uniformsFor, type StepInput } from '../src/lib/trace/twin.ts';

type Result = { name: string; median: number; p10: number; p90: number; unit: string };

function bench(name: string, unit: string, run: () => void, { batches = 30, perBatch = 1 } = {}): Result {
  for (let i = 0; i < Math.max(3, batches / 5); i++) run(); // Warm the JIT.
  const times: number[] = [];
  for (let b = 0; b < batches; b++) {
    const start = performance.now();
    for (let i = 0; i < perBatch; i++) run();
    times.push((performance.now() - start) / perBatch);
  }
  times.sort((a, b) => a - b);
  const at = (p: number) => times[Math.min(times.length - 1, Math.floor(p * times.length))];
  return { name, median: at(0.5), p10: at(0.1), p90: at(0.9), unit };
}

const code = new Map(codeFiles().map((path) => [path, readFileSync(path, 'utf8')]));
const sources = sourceModules.map(({ path }) => {
  const text = readFileSync(path, 'utf8');
  return { text, comments: parse(text, path.endsWith('x')).comments };
});
const sourceLines = sources.reduce((sum, { text }) => sum + text.split('\n').length, 0);
const curve: Point[] = Array.from({ length: 1000 }, (_, i) => [i / 999, solveSpring(springs.bouncy).position((i / 999) * 1.015)]);
const labels = ['Selected work', 'Colophon — how this site is built', 'Toggle performance monitor', 'Quality governor', 'Theme: Match system'];

const twin = await createTwin('wgsl', 4096);
for (let i = 0; i < twin.state.length; i++) twin.state[i] = Math.random();
const step: StepInput = { time: 100, dt: 1 / 60, aspect: 1.6, frame: 1, count: 4096, pointer: { ...restingPointer(), strength: 0.5 } };
const uniforms = uniformsFor('wgsl', step);
const frames: DrawnFrame[] = Array.from({ length: MEMORY }, (_, i) => {
  twin.advance({ ...step, frame: i }, 0, 4096);
  return { frame: i, state: twin.state.slice(), dt: 1 / 60, width: 1120, height: 920, colors: { ink: [0.07, 0.09, 0.13], accent: [1, 0.31, 0] }, opacity: 0.16 };
});
const hunt = await startHunt(simulation, mulberry32(1));

const lock = compile(EXAMPLES[0].text);
/** A formula of the page in its own window, a quarter as large. */
const plotOf = ({ text, view }: (typeof FORMULAS)[number]) => ({ tape: taped(text), asWritten: taped(text, true), frame: frameAround(view.x, view.y, over(view.span, fraction(310n)), 664, 310) });
const pole = plotOf(FORMULAS[1]);
/** What a picture can say of the whole plane: signs on a grid, and how many patches they form. */
function patches(f: (x: number, y: number) => number, reach: number, size: number): number {
  const isAbove = Uint8Array.from({ length: size * size }, (_, i) => Number(f(((2 * (i % size) + 1) / size - 1) * reach, ((2 * Math.floor(i / size) + 1) / size - 1) * reach) > 0));
  const seen = new Uint8Array(size * size);
  let count = 0;
  for (let start = 0; start < seen.length; start++) {
    if (seen[start]) continue;
    count++;
    for (let waiting = [start]; waiting.length; ) {
      const at = waiting.pop()!;
      if (seen[at]) continue;
      seen[at] = 1;
      for (const [next, isInside] of [[at - 1, at % size > 0], [at + 1, at % size < size - 1], [at - size, at >= size], [at + size, at < seen.length - size]] as const) {
        if (isInside && !seen[next] && isAbove[next] === isAbove[at]) waiting.push(next);
      }
    }
  }
  return count;
}

const results = [
  bench('springEasing (bouncy) · solve + sample + simplify', 'ms', () => springEasing(springs.bouncy), { batches: 40, perBatch: 20 }),
  bench('simplify · 1,000-point spring curve', 'ms', () => simplify(curve, 0.002), { batches: 40, perBatch: 200 }),
  bench('governor · 10,000 frame samples', 'ms', () => {
    const governor = createGovernor({ tierCount: tiers.length, initial: 2 });
    for (let i = 0, now = 0; i < 10_000; i++) governor.sample(16.7, (now += 16.7));
  }, { batches: 40, perBatch: 5 }),
  bench(`parseLiterate · all ${sources.length} modules (${sourceLines.toLocaleString('en-US')} lines)`, 'ms', () => sources.forEach(({ text, comments }) => parseLiterate(text, comments)), { batches: 30, perBatch: 5 }),
  bench('shader · WGSL to WebAssembly bytes', 'ms', () => generate(compileField('wgsl'), 4096), { batches: 40, perBatch: 5 }),
  bench('shader · one particle interpreted, with its trace', 'ms', () => interpret(twin.shader, { uniforms, state: twin.state, index: 5 }), { batches: 40, perBatch: 20 }),
  bench('shader · 4,096 particles in WebAssembly', 'ms', () => twin.advance(step, 0, 4096), { batches: 40, perBatch: 20 }),
  bench('shader · four particles, 660 steps ahead', 'ms', () => twin.foresee(step, false, 5, 660), { batches: 40, perBatch: 20 }),
  bench(`picture · 11 × 11 pixels, ${MEMORY} frames drawn again`, 'ms', () => replay(frames, { x: 500, y: 400, width: 11, height: 11 }, { x: 505, y: 405 }, 'wgsl', { api: 'webgpu', steps: GRID }), { batches: 30 }),
  bench('faults · 1,000 random particles through both shaders', 'ms', () => hunt.search(1000), { batches: 30 }),
  bench('decide · two adders of 16 bits, searched and proven', 'ms', () => {
    const hearing = createHearing(sameSum(16));
    hearing.advance(Infinity);
    hearing.conclude();
  }, { batches: 20 }),
  ...EXAMPLES.map(({ name, text }) => bench(`silicon · ${name.toLowerCase()}, from the text to the answer`, 'ms', () => [...settle(compile(text))], { batches: 9 })),
  ...FUNCTIONS.map(({ name, text, rule }) => bench(`compile · ${name.toLowerCase()}, each step proven`, 'ms', () => lookInto(text, rule), { batches: 9 })),
  bench('silicon · a lock tried at random, 1,000 ticks of 32 at once', 'ms', () => createTries(lock).go(1000), { batches: 30 }),
  ...FORMULAS.map((formula) => {
    const { tape, frame } = plotOf(formula);
    return bench(`exact · ${formula.name.toLowerCase()}, 664 × 310 pixels proven`, 'ms', () => [...picture(frame, machinesFor(tape, frame))], { batches: 9 });
  }),
  bench('exact · a pole drawn the usual way, as many pixels', 'ms', () => [...usualRows(pole.asWritten, pole.frame, 0, 310)], { batches: 9 }),
  ...FORMULAS.filter(({ text }) => findingOf(text).kind !== 'none').map(({ name, text }) => bench(`exact · ${name.toLowerCase()}, settled in the whole plane`, 'ms', () => findingOf(text), { batches: 20 })),
  bench('exact · four ovals, patches counted on 600 × 600 points', 'ms', () => patches((x, y) => (x * x + 4 * y * y - 4) * (4 * x * x + y * y - 4) + 0.5, 10, 600), { batches: 20 }),
  bench(`atlas · all ${code.size} files of the site parsed and linked`, 'ms', () => link(code), { batches: 9 }),
  bench('fuzzyMatch · 5 labels × 4 queries', 'µs', () => {
    for (const query of ['sw', 'gov', 'perf', 'colophon']) for (const label of labels) fuzzyMatch(query, label);
  }, { batches: 40, perBatch: 2000 }),
];

const format = (value: number, unit: string) => (unit === 'µs' ? value * 1000 : value).toFixed(unit === 'µs' ? 2 : 3);
const width = Math.max(...results.map((result) => result.name.length));
console.log(`\n${'benchmark'.padEnd(width)}   median        p10–p90`);
for (const { name, median, p10, p90, unit } of results) {
  console.log(`${name.padEnd(width)}   ${format(median, unit).padStart(8)} ${unit}   ${format(p10, unit)}–${format(p90, unit)}`);
}
console.log(`\nNode ${process.version} · ${process.platform}/${process.arch}\n`);
