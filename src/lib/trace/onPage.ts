/**
 * # Values on a page
 *
 * The pages that show the shaders show files; a debugger runs what those files build. This module
 * finds the way back, from each line of a shader to the line of the page it was made from, and
 * takes one particle through every shader of a file so that the page can show what each line gave.
 */

import { restingPointer } from '../field/pointer.ts';
import type { Random } from '../property.ts';
import { interpret, type Trace } from '../shader/interpret.ts';
import { annotate, lineStarts } from './annotate.ts';
import { explain, type DrawnFrame, type PixelEvent } from './picture.ts';
import { compileField, uniformsFor, type Language, type StepInput } from './twin.ts';

/**
 * For each line of `source`, where it stands among `lines`, or −1. Shaders are put together from
 * templates, so their lines come in unbroken runs. A line that stands in several places, such as a
 * lone bracket, belongs to the place where the longest run goes on.
 */
export function locate(source: string, lines: readonly string[]): number[] {
  const rows = source.split('\n');
  const runFrom = (row: number, line: number) => {
    let length = 0;
    while (row + length < rows.length && rows[row + length] === lines[line + length]) length += 1;
    return length;
  };
  const found: number[] = [];
  for (let row = 0; row < rows.length;) {
    let [best, longest] = [-1, 0];
    for (let line = 0; line < lines.length; line++) {
      const length = runFrom(row, line);
      if (length > longest) [best, longest] = [line, length];
    }
    for (let i = 0; i < Math.max(1, longest); i++) found.push(best < 0 ? -1 : best + i);
    row += Math.max(1, longest);
  }
  return found;
}

const WIDTH = 900;
const HEIGHT = 600;

/** One particle through the shaders in the order a frame runs them: moved, placed, coloured, and dimmed in the next. */
export function runOnce(language: Language, random: Random): { particle: number[]; traces: Trace[] } {
  const input: StepInput = { time: random() * 1000, dt: 1 / 60, aspect: WIDTH / HEIGHT, frame: 1, count: 1, pointer: { ...restingPointer(), x: random(), y: random(), strength: 1 } };
  // In mid-life, so that it has ink to give.
  const particle = [random(), random(), 0.2 + random() * 0.5, random()].map(Math.fround);
  const moved = interpret(compileField(language), { uniforms: uniformsFor(language, input), state: Float32Array.from(particle), index: 0 });
  const [x, y] = moved.state;
  const frame: DrawnFrame = {
    frame: 1,
    state: Float32Array.from(moved.state),
    dt: input.dt,
    width: WIDTH,
    height: HEIGHT,
    colors: { ink: [0.07, 0.09, 0.13], accent: [1, 0.31, 0] },
    opacity: 0.16,
  };
  const place = { x: Math.floor(x * WIDTH), y: Math.floor((1 - y) * HEIGHT) };
  const show = (event: Pick<PixelEvent, 'particle' | 'before'>, stage: 'vertex' | 'fragment' | 'fade') =>
    explain({ frame: 1, after: [0, 0, 0, 0], share: 1, ...event }, frame, place, stage, language);
  const ink = { particle: 0, before: [0, 0, 0, 0] } as const;
  const coloured = show(ink, 'fragment');
  const [r, g, b, a] = coloured.values[coloured.steps.findLast((step) => coloured.values[step].length)!].map((value) => Math.round(value * 255));
  return { particle, traces: [moved.trace, show(ink, 'vertex'), coloured, show({ particle: null, before: [r, g, b, a] }, 'fade')] };
}

/** What each line of the page computed, by its place among `lines`. */
export function valuesFor(traces: readonly Trace[], lines: readonly string[]): Map<number, string> {
  const values = new Map<number, string>();
  for (const trace of traces) {
    const places = locate(trace.shader.source, lines);
    for (const [line, notes] of annotate(trace, lineStarts(trace.shader.source))) {
      if (places[line] >= 0) values.set(places[line], notes.map(({ text }) => text).join('  '));
    }
  }
  return values;
}
