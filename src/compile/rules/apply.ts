/**
 * # Rules at work
 *
 * Goes through a program from top to bottom. What is made from numbers that are known becomes a number. What was worked out before, on
 * every way that leads here, is not worked out again, and what had to be so to come here is known. Where a rule fits, what it says is put
 * there. As one change makes room for the next, the program is gone through again until nothing happens any more.
 */

import { addNode, addNumber, blockAt, copyOf, nodeAt, replace, widthAt, type Graph, type Node } from '../graph/graph.ts';
import { operate, type Operation } from '../graph/operate.ts';
import { run } from '../graph/run.ts';
import { shapeOf } from '../graph/shape.ts';
import { widthOf, type NumberType } from '../language/syntax.ts';
import { faultFor, formOf, type Form, type Reading } from './rule.ts';

export type Use = { /** The text of the rule, or what was done without one. */ rule: string; site: Node['site'] };
export const FOLDED = 'worked out while compiling';
export const AGAIN = 'worked out before';
export const DECIDED = 'decided on the way there';

/** Times that a program is gone through. Rules that undo each other would go on for ever. */
const MOST_ROUNDS = 12;
/** Changes after which it is enough. Some rules make two places to use them out of each one. */
const MOST_USES = 300;
const TURNS_ROUND: ReadonlySet<string> = new Set(['add', 'mul', 'and', 'or', 'xor', 'eq']);

/** A rule, ready to be used, for those types for which it may be. */
export type Tool = { text: string; forms: Form[] };
export function toolFor(reading: Reading, types: readonly NumberType[]): Tool {
  const known = new Set<string>();
  const forms = types.filter((type) => !faultFor(reading, type)).map((type) => formOf(reading, type)).filter(({ from, to, when }) => {
    // Most operations do not care about a sign, so that the rule comes out the same with and without.
    const key = [from, to, when].map((graph) => graph?.nodes.map((node) => `${node!.op}${widthOf(node!.type)}(${node!.inputs})${node!.value}`).join()).join('=>');
    return !known.has(key) && known.add(key);
  });
  return { text: reading.text, forms };
}

/** What the names of a rule stand for if it fits here, or null. */
function fit(graph: Graph, { from, when, fixed }: Form, root: number): number[] | null {
  const bound = new Map<number, number>();
  const fits = (pattern: number, id: number): boolean => {
    const [wanted, node] = [nodeAt(from, pattern), nodeAt(graph, id)];
    if (widthOf(wanted.type) !== widthOf(node.type)) return false;
    if (wanted.op === 'input') {
      if (fixed[from.inputs.indexOf(pattern)] && node.op !== 'number') return false;
      const before = bound.get(pattern);
      if (before !== undefined) return before === id || (node.op === 'number' && nodeAt(graph, before).op === 'number' && nodeAt(graph, before).value === node.value);
      bound.set(pattern, id);
      return true;
    }
    if (wanted.op !== node.op || wanted.value !== node.value) return false;
    const inOrder = (inputs: readonly number[]) => wanted.inputs.every((input, i) => fits(input, inputs[i]));
    if (!TURNS_ROUND.has(wanted.op)) return inOrder(node.inputs);
    const before = new Map(bound);
    if (inOrder(node.inputs)) return true;
    bound.clear();
    for (const [one, other] of before) bound.set(one, other);
    return inOrder([...node.inputs].reverse());
  };
  if (!fits(blockAnswer(from), root)) return null;
  const names = from.inputs.map((input) => bound.get(input) ?? -1);
  if (!when) return names;
  const outcome = run(when, names.map((id, i) => (fixed[i] && id >= 0 ? nodeAt(graph, id).value : 0n)));
  return outcome.kind === 'gives' && outcome.value ? names : null;
}
const blockAnswer = (graph: Graph) => {
  const { end } = blockAt(graph, 0);
  return end.kind === 'give' ? end.value : -1;
};

/** Everything that was done to a program, and the program after it. */
export function applyRules(before: Graph, tools: readonly Tool[]): { graph: Graph; uses: Use[] } {
  let graph = before;
  const uses: Use[] = [];
  for (let round = 0; round < MOST_ROUNDS && uses.length < MOST_USES; round++) {
    const done = goThrough(graph, tools);
    if (!done.uses.length) break;
    graph = done.graph;
    uses.push(...done.uses);
  }
  return { graph, uses };
}

function goThrough(before: Graph, tools: readonly Tool[]): { graph: Graph; uses: Use[] } {
  const { order, rules } = shapeOf(before);
  const graph = copyOf(before);
  const uses: Use[] = [];
  const by = new Map<number, number>();
  const now = (id: number): number => (by.has(id) ? now(by.get(id)!) : id);
  /** What was worked out, and in which blocks. */
  const made = new Map<string, { id: number; at: number }[]>();

  /** By value: where it is known to be a number, because nobody comes there otherwise. */
  const facts = new Map<number, { at: number; is: number }[]>();
  const seen = (id: number, at: number): number => facts.get(id)?.find((fact) => rules(fact.at, at))?.is ?? id;
  const decide = (at: number) => {
    const { end } = blockAt(graph, at);
    if (end.kind !== 'fork' || end.yes === end.no) return;
    const on = nodeAt(graph, end.on);
    if (on.op === 'number') return;
    const learn = (id: number, side: number, is: number) => blockAt(graph, side).from.length === 1 && facts.set(id, [...(facts.get(id) ?? []), { at: side, is }]);
    learn(end.on, end.yes, addNumber(graph, 1n, 'bool', on.site));
    learn(end.on, end.no, addNumber(graph, 0n, 'bool', on.site));
    if (on.op !== 'eq') return;
    const number = on.inputs.find((input) => nodeAt(graph, input).op === 'number');
    if (number !== undefined) for (const id of on.inputs) if (id !== number) learn(id, end.yes, number);
  };

  for (const at of order) {
    const block = blockAt(graph, at);
    const body: number[] = [];

    /** Puts an operation at the end of what there is of the block, unless there is something that will do. */
    const settle = (id: number, isNew: boolean): number => {
      const node = nodeAt(graph, id);
      const width = widthOf(node.type);
      if (node.inputs.every((input) => nodeAt(graph, input).op === 'number')) {
        if (!isNew) uses.push({ rule: FOLDED, site: node.site });
        return addNumber(graph, operate(node.op as Operation, width, node.inputs.map((input) => nodeAt(graph, input).value), widthAt(graph, node.inputs[0])), node.type, node.site);
      }
      const names = node.inputs.map((input) => (nodeAt(graph, input).op === 'number' ? `#${nodeAt(graph, input).value}` : input));
      const key = `${node.op}${width}(${TURNS_ROUND.has(node.op) ? names.sort() : names})`;
      const twins = made.get(key) ?? [];
      const twin = twins.find((each) => rules(each.at, at));
      if (twin) {
        if (!isNew) uses.push({ rule: AGAIN, site: node.site });
        return twin.id;
      }
      made.set(key, [...twins, { id, at }]);
      body.push(id);
      return id;
    };
    /** Builds what a rule says, out of what its names stand for. */
    const putDown = ({ to }: Form, names: readonly number[], root: Node): number => {
      const ids = new Map(to.inputs.map((input, i) => [input, names[i]]));
      const build = (id: number): number => {
        let found = ids.get(id);
        if (found !== undefined) return found;
        const { op, type, value, inputs } = nodeAt(to, id);
        const own = widthOf(type) === widthOf(root.type) ? root.type : type;
        found = op === 'number' ? addNumber(graph, value, own, root.site) : settle(addNode(graph, { op, type: own, inputs: inputs.map(build), value, name: null, site: root.site }), true);
        ids.set(id, found);
        return found;
      };
      return build(blockAnswer(to));
    };

    for (const id of block.body) {
      const old = nodeAt(graph, id);
      const inputs = old.inputs.map(now);
      const node = { ...old, inputs: inputs.map((input) => seen(input, at)) };
      if (inputs.some((input, i) => input !== node.inputs[i])) uses.push({ rule: DECIDED, site: old.site });
      graph.nodes[id] = node;
      let result = settle(id, false);
      if (result === id) {
        for (const { text, forms } of tools) {
          const form = forms.find((each) => fit(graph, each, id));
          if (!form) continue;
          const names = fit(graph, form, id)!;
          // It is going to be gone, so nothing may be made of it any more.
          for (const [key, twins] of made) if (twins.at(-1)?.id === id) made.set(key, twins.slice(0, -1));
          result = putDown(form, names, node);
          uses.push({ rule: text, site: node.site });
          break;
        }
      }
      if (result === id) continue;
      by.set(id, result);
      const taker = nodeAt(graph, result);
      if (taker.name === null && taker.op !== 'number') graph.nodes[result] = { ...taker, name: node.name };
    }
    block.body = body.filter((id) => !by.has(id));
    const { end } = block;
    if (end.kind === 'fork') {
      const on = now(end.on);
      block.end = { ...end, on: seen(on, at) };
      if (block.end.on !== on) uses.push({ rule: DECIDED, site: nodeAt(graph, on).site });
    }
    if (end.kind === 'give') block.end = { ...end, value: seen(now(end.value), at) };
    decide(at);
  }
  for (const at of order) {
    const { from, merges } = blockAt(graph, at);
    for (const id of merges) graph.nodes[id] = { ...nodeAt(graph, id), inputs: nodeAt(graph, id).inputs.map((input, i) => seen(now(input), from[i])) };
  }
  replace(graph, by);
  return { graph, uses };
}
