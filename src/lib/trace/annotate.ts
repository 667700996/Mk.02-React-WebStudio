/**
 * # Annotations
 *
 * Puts a trace back onto its source: for each line, the values its statements produced, as text.
 * A line that ran several times shows its latest run before the playhead, which is what makes
 * dragging the playhead backwards feel like undoing the computation.
 */

import type { Shader, Type } from '../shader/ir.ts';
import type { Trace } from '../shader/interpret.ts';

/** Offsets at which each line starts, for turning a position into a line. */
export function lineStarts(source: string): number[] {
  const starts = [0];
  for (let at = source.indexOf('\n'); at !== -1; at = source.indexOf('\n', at + 1)) starts.push(at + 1);
  return starts;
}

/** The 0-based line that holds `offset`. */
export function lineAt(starts: number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle] <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
}

const number = (value: number) => {
  if (Number.isInteger(value) && Math.abs(value) < 1e6) return String(value);
  const size = Math.abs(value);
  return size >= 1e-3 && size < 1e5 ? value.toPrecision(4) : value.toExponential(2);
};

/** `0.4213`, `(0.4213, −0.118)`, `true`, `2,891,336,453`: short enough to sit at the end of a line. */
export function formatValue(value: readonly number[], { scalar }: Pick<Type, 'scalar'>): string {
  const parts = value.map((v) => (scalar === 'bool' ? String(Boolean(v)) : scalar === 'f32' ? number(v) : v.toLocaleString('en-US')));
  const text = parts.join(', ').replaceAll('-', '−');
  return parts.length > 1 ? `(${text})` : text;
}

export type Note = { event: number; text: string };

const typeOfEvent = (trace: Trace, event: number): Type => {
  const node = trace.nodes[event];
  if (node.op === 'set' || node.op === 'store') return node.variable.type;
  if (node.op === 'return' && node.value) return node.value.type;
  if ('type' in node) return node.type;
  return { scalar: 'bool', size: 1 };
};

export const describeEvent = (trace: Trace, event: number) => formatValue(trace.values[event], typeOfEvent(trace, event));

/** The notes of every line after the first `steps` statements. Lines nothing reached have none. */
export function annotate(trace: Trace, starts: number[], steps = trace.steps.length): Map<number, Note[]> {
  const latest = new Map<number, number>(); // Statement start → its latest event.
  for (let i = 0; i < steps; i++) latest.set(trace.nodes[trace.steps[i]].start, trace.steps[i]);
  const notes = new Map<number, Note[]>();
  for (const start of [...latest.keys()].sort((a, b) => a - b)) {
    const event = latest.get(start)!;
    if (!trace.values[event].length) continue; // A bare `return` has nothing to show.
    const line = lineAt(starts, trace.nodes[event].end);
    notes.set(line, [...(notes.get(line) ?? []), { event, text: describeEvent(trace, event) }]);
  }
  return notes;
}

/** The chain of calls a step belongs to: `main › curl › potential 3/4 › snoise 1/2`. */
export function callChain(trace: Trace, event: number) {
  const chain: string[] = [];
  for (let call = trace.call[event]; call >= 0; call = trace.calls[call].parent) {
    const { func, parent } = trace.calls[call];
    const siblings = trace.calls.flatMap((other, i) => (other.func === func && other.parent === parent ? [i] : []));
    chain.unshift(siblings.length > 1 ? `${func.name} ${siblings.indexOf(call) + 1}/${siblings.length}` : func.name);
  }
  return chain.join(' › ');
}

/** The shader's inputs that a slice reaches, with a bit per component: what the value is a function of. */
export function inputsReached(trace: Trace, needed: Uint8Array): Map<string, number> {
  const reached = new Map<string, number>();
  trace.nodes.forEach((node, event) => {
    if (!needed[event] || (node.op !== 'read' && node.op !== 'element' && node.op !== 'texel')) return;
    const { name, space } = node.variable;
    if (space !== 'local' && space !== 'output') reached.set(name, (reached.get(name) ?? 0) | needed[event]);
  });
  return reached;
}

/** `sim.pointer` when all of it counts, `sim.pointer.xy` when only part does. */
export const describeInput = (name: string, components: number, size: number) =>
  components === (1 << size) - 1 ? name : `${name}.${[...'xyzw'].filter((_, i) => components & (1 << i)).join('')}`;

/** Every input the shader could have used, in declaration order. */
export const inputsOf = (shader: Shader): Array<{ name: string; size: number }> => [
  ...shader.interface.filter((variable) => variable.space !== 'output').map(({ name, type }) => ({ name, size: type.size })),
  ...shader.resources.map(({ name, type }) => ({ name, size: type.size })),
  ...shader.uniforms.map(({ name, type }) => ({ name, size: type.size })),
];

/** A distance on screen, to a ten-thousandth of a pixel. */
export const formatPixels = (value: number) => (Number.isNaN(value) ? '—' : value < 0.0001 && value > 0 ? '< 0.0001 px' : `${value.toFixed(4)} px`);
