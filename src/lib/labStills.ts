/**
 * # The stills of the labs
 *
 * On the first page each lab is shown by a picture. None of them was drawn by hand or taken from a screen: when the site is built, the
 * engine behind the lab does a piece of its work, and what it found becomes a few paths. So a picture cannot show what its lab no
 * longer does.
 */

import { EXAMPLES as FUNCTIONS } from '../compile/examples.ts';
import { lookInto } from '../compile/inquiry.ts';
import { tokensOf } from '../compile/language/syntax.ts';
import { laidOver } from '../compile/text/living.ts';
import { createSolver } from '../decide/sat/solver.ts';
import { party } from '../decide/questions.ts';
import { EXAMPLES as FORMULAS } from '../exact/examples.ts';
import { over, fraction } from '../exact/numbers/fraction.ts';
import { frameAround } from '../exact/plot/frames.ts';
import { machinesFor, picture } from '../exact/plot/picture.ts';
import { OPEN, PART } from '../exact/plot/settle.ts';
import { taped } from '../exact/plot/tape.ts';
import { EXAMPLES as CHIPS } from '../silicon/examples.ts';
import { readChip, type Chip } from '../silicon/inquiry.ts';
import { createRun, rowsOf } from '../silicon/logic/run.ts';
import { settle } from '../silicon/prove/claims.ts';
import { mulberry32 } from './property.ts';
import { compileFragment, invocationFor } from './shader/fragment.ts';
import { quicken } from './shader/quick.ts';
import { SAMPLES } from './trace/samples.ts';
import { createTwin } from './trace/twin.ts';

/** `ink` and `faint` are drawn in the colours of the page, `accent` in its one signal colour, and `stain` in a breath of it. A colour of its own has only what a shader computed. */
type Mark = { as: 'ink' | 'faint' | 'accent' | 'stain'; isFilled?: true; path: string } | { as: 'own'; colour: string; path: string };
/** What it shows, in a sentence, its marks from the lowest to the uppermost, and what is written on them. */
export type Still = { says: string; marks: Mark[]; words?: { x: number; y: number; text: string }[] };

export const WIDTH = 640;
export const HEIGHT = 400;

const round = (n: number) => Math.round(n * 10) / 10;
const disc = ([x, y]: readonly number[], radius: number) => `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0-${2 * radius} 0`;

/** Where particles go in three seconds, worked out by the program that moves them. One of them is followed. */
export async function flowing(): Promise<Still> {
  const [many, frames, each] = [240, 180, 12];
  const twin = await createTwin('wgsl', many);
  const random = mulberry32(7);
  for (let i = 0; i < many; i++) twin.state.set([random(), random(), 0, random() * 0.9], i * 4);
  const aspect = WIDTH / HEIGHT;
  const pointer = { x: 0.5, y: 0.5, strength: 0, vx: 0, vy: 0 };
  const ways = Array.from({ length: many }, (_, i) => [[...twin.state.subarray(i * 4, i * 4 + 2)]]);
  for (let frame = 1; frame <= frames; frame++) {
    twin.advance({ time: 40 + frame / 60, dt: 1 / 60, aspect, frame, count: many, pointer }, 0, many);
    if (frame % each === 0) ways.forEach((way, i) => way.push([...twin.state.subarray(i * 4, i * 4 + 2)]));
  }
  const lengthOf = (way: number[][]) => way.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot((x - way[i][0]) * aspect, y - way[i][1]), 0);
  // One that was sent elsewhere at the edge is no way.
  const whole = ways.filter((way) => way.every(([x, y], i) => !i || Math.hypot(x - way[i - 1][0], y - way[i - 1][1]) < 0.1));
  const isInside = (way: number[][]) => way.every(([x, y]) => x > 0.25 && x < 0.75 && y > 0.3 && y < 0.7);
  const followed = whole.filter(isInside).reduce((a, b) => (lengthOf(b) > lengthOf(a) ? b : a));
  const at = ([x, y]: number[]) => [Math.round(x * WIDTH), Math.round((1 - y) * HEIGHT)];
  const drawn = (way: number[][]) => {
    let [x, y] = at(way[0]);
    return `M${x} ${y}l${way.slice(1).map((point) => {
      const [nextX, nextY] = at(point);
      const step = `${nextX - x} ${nextY - y}`;
      [x, y] = [nextX, nextY];
      return step;
    }).join(' ')}`;
  };
  return {
    says: 'The ways of two hundred particles through the field, and one of them followed',
    marks: [
      { as: 'faint', path: whole.filter((way) => way !== followed).map(drawn).join('') },
      { as: 'accent', path: drawn(followed) },
      { as: 'accent', isFilled: true, path: disc(at(followed.at(-1)!), 8) },
    ],
  };
}

/** Joins cells side by side into strips. The one after the last is told apart from none by being `undefined`. */
function strips<T>(across: number, down: number, size: number, of: (x: number, y: number) => T | undefined): Map<T, string> {
  const paths = new Map<T, string>();
  for (let y = 0; y < down; y++) for (let x = 0, from = 0; x < across; from = ++x) {
    const one = of(x, y);
    if (one === undefined) continue;
    while (x + 1 < across && of(x + 1, y) === one) x += 1;
    const [wide, high] = [(x + 1 - from) * size, size];
    paths.set(one, `${paths.get(one) ?? ''}M${from * size} ${y * size}h${wide}v${high}h-${wide}z`);
  }
  return paths;
}

/** A shader as so many large pixels, each with the colour that this site's own interpreter found for it, and one of them asked about. */
export function shaded(): Still {
  const size = 16;
  const [across, down] = [WIDTH / size, HEIGHT / size];
  const fragment = compileFragment(SAMPLES.find(({ name }) => name === 'Three roots')!.source);
  const run = quicken(fragment);
  const moment = { width: across, height: down, time: 0, frame: 0, pointer: { x: 0, y: 0 } };
  /** Seventeen steps from dark to bright are enough here, and make many pixels alike. */
  const step = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 16) * 15.9375;
  const colours = Array.from({ length: down }, (_, y) => Array.from({ length: across }, (_, x) => `rgb(${run(invocationFor(fragment, moment, x, down - 1 - y)).colour.slice(0, 3).map((value) => Math.round(step(value))).join(' ')})`));
  const [x, y] = [14 * size, 8 * size];
  return {
    says: 'A picture in large pixels, and one of them chosen',
    marks: [
      ...[...strips(across, down, size, (x, y) => colours[y][x])].map(([colour, path]) => ({ as: 'own' as const, colour, path })),
      { as: 'accent', path: `M${x - 1} ${y - 1}h${size + 2}v${size + 2}h-${size + 2}z` },
    ],
  };
}

/** Seventeen people, no four of whom all know each other, and no four of whom are all strangers. With eighteen there is no such party. */
export function seated(): Still {
  const people = 17;
  const { formula, read } = party(people, 4, 4);
  const solver = createSolver();
  solver.reserve(formula.variables);
  for (const clause of formula.clauses) solver.add(clause);
  const model = solver.solve() === 'possible' && solver.model();
  const answer = model && read(model);
  if (!answer || answer.kind !== 'pairs') throw new Error('There is such a party, and the search has not found it.');
  const seat = (guest: number, far = 178) => {
    const turn = (guest / people) * 2 * Math.PI;
    return [WIDTH / 2 + Math.sin(turn) * far, HEIGHT / 2 - Math.cos(turn) * far].map((n) => Math.round(n * 10) / 10);
  };
  const pairs = Array.from({ length: people }, (_, a) => Array.from({ length: people - a - 1 }, (_, i) => [a, a + 1 + i])).flat();
  const ties = (colour: number, of = pairs) => of.filter((pair) => answer.colours[pairs.indexOf(pair)] === colour).map(([a, b]) => `M${seat(a).join(' ')}L${seat(b).join(' ')}`).join('');
  const dots = Array.from({ length: people }, (_, guest) => seat(guest));
  return {
    says: 'Seventeen guests at a party: no four all know each other, and no four are all strangers',
    marks: [
      { as: 'faint', path: ties(1) },
      { as: 'ink', path: ties(0, pairs.filter(([a]) => a)) },
      { as: 'accent', path: ties(0, pairs.filter(([a]) => !a)) },
      { as: 'ink', isFilled: true, path: dots.slice(1).map((dot) => disc(dot, 5)).join('') },
      { as: 'accent', isFilled: true, path: disc(dots[0], 8) },
    ],
  };
}

/** The queue without the words that keep it from overflowing: the shortest way in which it breaks its word, tick by tick. */
export function broken(): Still {
  const text = CHIPS.find(({ name }) => name === 'A queue')!.text.replace('not full and ', '');
  const { circuit } = readChip(text) as Chip;
  const finding = [...settle(circuit)].find((one) => one.kind === 'broken');
  if (!finding) throw new Error('The queue is broken, and nobody has noticed.');
  const { film, number } = createRun(circuit, finding.film);
  const rows = rowsOf(circuit).filter(({ name }) => !name.startsWith('place'));
  const [wide, high, low] = [WIDTH / film.length, HEIGHT / rows.length, 0.28];
  const [edges, frames]: [string[], string[]] = [[], []];
  const words: Still['words'] = [];
  rows.forEach(({ bits }, row) => {
    const values = film.map((_, tick) => number(tick, bits));
    const [top, bottom] = [round((row + low) * high), round((row + 1 - low) * high)];
    if (bits.length === 1) edges.push(`M0 ${values[0] ? top : bottom}${values.map((value, tick) => `V${value ? top : bottom}H${round((tick + 1) * wide)}`).join('')}`);
    else for (let tick = 0, from = 0; tick < values.length; from = ++tick) {
      // As long as a number stays the same it is one box.
      while (values[tick + 1] === values[tick]) tick += 1;
      frames.push(`M${round(from * wide + 3)} ${top}H${round((tick + 1) * wide - 3)}V${bottom}H${round(from * wide + 3)}z`);
      words.push({ x: round(((from + tick + 1) * wide) / 2), y: round((top + bottom) / 2), text: String(values[from]) });
    }
  });
  const last = round((film.length - 1) * wide);
  return {
    says: 'What goes in and out of a queue at each tick of its clock, up to the one at which it breaks its word',
    marks: [
      { as: 'stain', isFilled: true, path: `M${last} 0H${WIDTH}V${HEIGHT}H${last}z` },
      { as: 'faint', path: frames.join('') },
      { as: 'ink', path: edges.join('') },
    ],
    words,
  };
}

/**
 * A function as it was written, and beside it what the optimiser has made of it. Each bar is a word, and each line is tied to the one that
 * took its place. What came out of a loop is in the signal colour.
 */
export function optimised(): Still {
  const { program, steps } = lookInto(FUNCTIONS[0].text);
  const [before, after] = [program!.stage.lines, steps.at(-1)!.stage.lines];
  const [letter, tall, edge, gap] = [3.7, 17, 22, 352];
  const places = [before, after].map((lines, side) => new Map(lines.map((line, i) => [line.key, {
    left: edge + side * gap + line.depth * 2 * letter,
    right: edge + side * gap + (line.depth * 2 + line.text.length) * letter,
    y: HEIGHT / 2 + (i - (lines.length - 1) / 2) * tall,
  }])));
  const words = (lines: typeof before, side: number) => lines.map(({ key, text }) => {
    const { left, y } = places[side].get(key)!;
    return tokensOf(text).filter(({ at, end }) => end > at).map(({ at, end }) => `M${round(left + at * letter + 0.5)} ${round(y - 3.5)}h${round((end - at) * letter - 1)}v7h-${round((end - at) * letter - 1)}z`).join('');
  }).join('');
  const ties = { ink: '', faint: '', accent: '' };
  for (const { line, state, from } of laidOver(before, after)) {
    const [one, other] = [places[0].get(from ?? line.key), places[1].get(line.key)];
    if (!one || !other || state === 'gone') continue;
    const hasLeft = from !== null && line.depth < before.find(({ key }) => key === from)!.depth;
    ties[hasLeft ? 'accent' : 'faint'] += `M${round(one.right + 6)} ${round(one.y)}L${round(other.left - 6)} ${round(other.y)}`;
  }
  return {
    says: 'A function as it was written, and beside it what an optimiser has made of it, with a line from each place to the one that it turned into',
    marks: [{ as: 'faint', path: ties.faint }, { as: 'ink', isFilled: true, path: words(before, 0) + words(after, 1) }, { as: 'accent', path: ties.accent }],
  };
}

/** A curve of the fourth degree. In every dark pixel there is a point of it, and that is proven. */
export function plotted(): Still {
  const size = 2;
  const [across, down] = [WIDTH / size, HEIGHT / size];
  const { text, view } = FORMULAS.find(({ name }) => name === 'Interference')!;
  const tape = taped(text);
  const frame = frameAround(view.x, view.y, over(view.span, fraction(BigInt(down))), across, down);
  const verdicts = new Uint8Array(across * down);
  for (const block of picture(frame, machinesFor(tape, frame))) {
    if (!block) continue;
    for (let y = block.y; y < Math.min(down, block.y + block.size); y++) verdicts.fill(block.verdict, y * across + block.x, y * across + Math.min(across, block.x + block.size));
  }
  const paths = strips(across, down, size, (x, y) => ([PART, OPEN].includes(verdicts[y * across + x]) ? verdicts[y * across + x] : undefined));
  return {
    says: 'The points at which a formula is true, each pixel of them proven',
    marks: [...paths].map(([verdict, path]) => ({ as: verdict === PART ? 'ink' : 'accent', isFilled: true, path })),
  };
}
