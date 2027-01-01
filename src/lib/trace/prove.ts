/**
 * # Proof
 *
 * Trying particles can show that two shaders differ, never that they do not. This settles it for all
 * of them: both programs are run on names instead of numbers, into one expression graph. If they end
 * at the same four nodes, they compute the same four numbers from the same inputs in the same way,
 * whatever those inputs are.
 *
 * What is proved holds in the arithmetic of this site's own engines: each operation exactly rounded to
 * 32 bits, and a built-in the same function in both. Both languages leave a GPU some freedom in the
 * last bit. What it makes of that is measured, not proved.
 */

import { updateVertex } from '../field/shaders.ts';
import { compileGlsl } from '../shader/glsl.ts';
import { createGraph, evaluate, type Graph } from '../shader/graph.ts';
import type { Shader } from '../shader/ir.ts';
import { tokenize } from '../shader/lexer.ts';
import { INDEX, meaning, STATE, type InputName, type Meaning } from '../shader/symbolic.ts';
import { uniformsFor, type Language, type StepInput } from './twin.ts';

/** Every input of a step, given a number that no other has. */
const NUMBERED: StepInput = { time: 1, dt: 2, aspect: 3, frame: 4, count: 5, pointer: { x: 6, y: 7, strength: 8, vx: 9, vy: 10 } };
const NAMES = ['0', 'time', 'dt', 'aspect', 'frame', 'count', 'pointer x', 'pointer y', 'strength', 'velocity x', 'velocity y'];

/** Which input a uniform carries is read off the very function that fills the uniforms in. */
export function inputNames(language: Language): InputName {
  const carried = uniformsFor(language, NUMBERED);
  return (variable, component) => NAMES[carried[variable.name]?.[component] ?? 0];
}

/** The same step's inputs by those names, to run a graph on numbers. */
export const inputsOf = ({ time, dt, aspect, frame, count, pointer }: StepInput, particle: ArrayLike<number>, index: number): Record<string, number> => ({
  0: 0, time, dt, aspect, frame, count, 'pointer x': pointer.x, 'pointer y': pointer.y, strength: pointer.strength, 'velocity x': pointer.vx, 'velocity y': pointer.vy,
  ...Object.fromEntries(STATE.map((name, k) => [name, particle[k]])),
  [INDEX]: index,
});

/** `both`: in the GLSL and in the WGSL. */
export type Side = 'both' | 'glsl' | 'wgsl';

export type Proof = {
  /** Whether the two are the same for every input. False says only that this way of looking did not show it. */
  proved: boolean;
  graph: Graph;
  /** Who computes each node: undefined for one that led nowhere. */
  sides: (Side | undefined)[];
  /** The last nodes of each: the new x, y, age and seed. */
  roots: Record<Language, number[]>;
  /** Pairs of nodes, GLSL's and WGSL's, that would have to be equal, and that nothing further back tells apart. */
  open: Array<[number, number]>;
  origin: Record<Language, Meaning['origin']>;
};

/** All that some nodes are computed from, themselves included. */
export function behind({ nodes }: Pick<Graph, 'nodes'>, roots: readonly number[]): Set<number> {
  const seen = new Set<number>();
  const next = [...roots];
  for (let id = next.pop(); id !== undefined; id = next.pop()) {
    if (seen.has(id)) continue;
    seen.add(id);
    next.push(...nodes[id].args);
  }
  return seen;
}

/** Walks both expressions back together for as long as they do the same thing to different numbers. */
function openPairs({ nodes }: Graph, pairs: Array<[number, number]>): Array<[number, number]> {
  const seen = new Set<string>();
  const open: Array<[number, number]> = [];
  while (pairs.length) {
    const [a, b] = pairs.pop()!;
    if (a === b || seen.has(`${a} ${b}`)) continue;
    seen.add(`${a} ${b}`);
    const [one, other] = [nodes[a], nodes[b]];
    const alike = one.op === other.op && one.scalar === other.scalar && one.args.length === other.args.length && one.args.length > 0;
    // Sorted arguments may have changed places: what both share stands for itself.
    const mine = one.args.filter((arg) => !other.args.includes(arg));
    const theirs = other.args.filter((arg) => !one.args.includes(arg));
    if (alike && mine.length === theirs.length && mine.length) mine.forEach((arg, i) => pairs.push([arg, theirs[i]]));
    else open.push([a, b]);
  }
  return open;
}

/**
 * The part of a WGSL source that the site's own code relies on: everything but the functions, and the entry point's head. Uniforms are
 * written to fixed places and work is handed out in groups of a fixed size, so a change here can break a run in ways that the program
 * itself does not show.
 */
export function interfaceOf(source: string): string {
  const texts = tokenize(source).filter(({ kind }) => kind !== 'comment').map(({ text }) => text);
  const kept: string[] = [];
  let from = 0; // Where the declaration at hand begins, attributes and all.
  for (let i = 0, depth = 0; i < texts.length; i++) {
    if (texts[i] === '{') depth += 1;
    if (texts[i] === '}') depth -= 1;
    if (depth || (texts[i] !== '}' && texts[i] !== ';')) continue;
    const declaration = texts.slice(from, i + 1);
    const fn = declaration.indexOf('fn');
    if (fn < 0) kept.push(...declaration);
    else if (declaration[0] === '@') kept.push(...declaration.slice(0, declaration.indexOf('{')));
    from = i + 1;
  }
  return kept.join(' ');
}

/** Holds a WGSL simulation against a GLSL one, the site's own unless another is given. */
export function prove(wgsl: Shader, glsl: Shader = compileGlsl(updateVertex)): Proof {
  const graph = createGraph();
  const one = meaning(glsl, graph, inputNames('glsl'));
  // WebGL draws the first `count` particles only; the WGSL has to leave the others alone itself.
  const drawn = graph.binary('<', graph.input(INDEX, 'u32'), graph.input('count', 'u32'));
  const expected = one.roots.map((root, k) => graph.select(drawn, root, graph.input(STATE[k], 'f32')));
  // Last, so that the nodes above are the same ones, by the same numbers, for every WGSL.
  const other = meaning(wgsl, graph, inputNames('wgsl'));
  const roots = { glsl: expected, wgsl: other.roots };
  const [inOne, inOther] = [behind(graph, roots.glsl), behind(graph, roots.wgsl)];
  const sides = graph.nodes.map((_, id): Side | undefined => (inOne.has(id) ? (inOther.has(id) ? 'both' : 'glsl') : inOther.has(id) ? 'wgsl' : undefined));
  const open = openPairs(graph, roots.glsl.map((root, k) => [root, roots.wgsl[k]]));
  return { proved: open.length === 0, graph, sides, roots, open, origin: { glsl: one.origin, wgsl: other.origin } };
}

export { evaluate };
