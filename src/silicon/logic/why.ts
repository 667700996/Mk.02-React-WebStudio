/**
 * # Why is this wire what it is?
 *
 * A gate does not always need all of its inputs. If one input of an *and* is false, the other one does not matter, and a choice only
 * listens to the side it chose. So behind every value there is a small part of the circuit that would have forced it, whatever the rest
 * had done. That part reaches back through registers into earlier ticks, until nothing is left but inputs and the state at the start.
 *
 * Where either of two inputs would do, the one with the shorter story is told.
 */

import { AND, CHOOSE, DIFFERS, feedsOf, INPUT, latchesOf, REGISTER, type Circuit, type Wire } from './circuit.ts';

/** What every node was, tick by tick: 1 for true. */
export type History = readonly Uint8Array[];
/** A node at a tick, and the ones that made it what it was. Later ones come first. */
export type Cause = { node: number; tick: number; from: { node: number; tick: number }[] };

export function createInquest(circuit: Circuit) {
  const { nodes } = circuit;
  const { count, kind } = nodes;
  const before = new Map(latchesOf(circuit).map(({ node, next }) => [node, next]));
  /** By tick and node: how many steps the story of its value has, counted along its longest line. */
  const lengths: Float64Array[] = [];

  const valueOf = (history: History, tick: number, wire: Wire) => history[tick][wire >> 1] ^ (wire & 1);

  /** The wires that settled this node at this tick. */
  function reasons(history: History, tick: number, node: number): Wire[] {
    const all = feedsOf(nodes, node);
    if (kind[node] === DIFFERS) return all;
    const shorter = (one: Wire, other: Wire) => (lengths[tick][one >> 1] <= lengths[tick][other >> 1] ? one : other);
    if (kind[node] === AND) {
      const [first, second] = all;
      if (history[tick][node]) return all;
      if (valueOf(history, tick, first)) return [second];
      return valueOf(history, tick, second) ? [first] : [shorter(first, second)];
    }
    if (kind[node] !== CHOOSE) return [];
    const [condition, yes, no] = all;
    const taken = valueOf(history, tick, condition) ? yes : no;
    // If both sides agree, it did not matter which one was chosen. That is the shorter story only if the condition has a long one.
    const both = Math.max(lengths[tick][yes >> 1], lengths[tick][no >> 1]);
    const chosen = Math.max(lengths[tick][condition >> 1], lengths[tick][taken >> 1]);
    return valueOf(history, tick, yes) === valueOf(history, tick, no) && both < chosen ? [yes, no] : [condition, taken];
  }

  /** Takes in the ticks that have been added to the history. It only grows, or starts again from nothing. */
  function follow(history: History) {
    if (lengths.length > history.length) lengths.length = 0;
    for (let tick = lengths.length; tick < history.length; tick++) {
      const own = new Float64Array(count);
      lengths.push(own);
      for (let node = 0; node < count; node++) {
        if (kind[node] === INPUT) own[node] = 1;
        else if (kind[node] === REGISTER) own[node] = tick === 0 ? 1 : 1 + lengths[tick - 1][before.get(node)! >> 1];
        else if (kind[node] >= AND) own[node] = 1 + Math.max(...reasons(history, tick, node).map((wire) => lengths[tick][wire >> 1]));
      }
    }
  }

  return {
    /** Everything that made these wires what they were at this tick, and nothing else. */
    explain(history: History, tick: number, wires: readonly Wire[]): Cause[] {
      follow(history);
      const story: Cause[] = [];
      let now = new Set(wires.map((wire) => wire >> 1));
      for (let at = tick; at >= 0 && now.size; at--) {
        const earlier = new Set<number>();
        // Gates are fed by nodes before them, so going down settles each only after all that lean on it.
        for (let node = count - 1; node > 0; node--) {
          if (!now.has(node)) continue;
          const from = reasons(history, at, node).map((feed) => ({ node: feed >> 1, tick: at }));
          for (const cause of from) now.add(cause.node);
          if (kind[node] === REGISTER && at > 0) {
            const source = before.get(node)! >> 1;
            earlier.add(source);
            from.push({ node: source, tick: at - 1 });
          }
          story.push({ node, tick: at, from });
        }
        now = earlier;
      }
      return story;
    },
  };
}
