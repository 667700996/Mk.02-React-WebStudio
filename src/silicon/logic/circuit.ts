/**
 * # Gates and what is remembered
 *
 * A circuit is a row of nodes, each one bit wide and each fed only by nodes before it, so that going through the row once settles
 * everything. There are three gates: *and*, *differs* and *choose*. A wire can be taken upside down for free, which is why there is no
 * gate for *not*. Between two ticks of the clock only registers remember.
 *
 * A gate that was built before is used again, and what the constants settle is never built. So two texts that say the same in the same
 * way become the same circuit, and nothing has to be proven about them.
 */

import type { Logic } from '../../decide/sat/words.ts';

/** Twice the number of a node, plus one if it is taken upside down. Node 0 is always true. */
export type Wire = number;
export const HIGH: Wire = 0;
export const LOW: Wire = 1;

export const CONSTANT = 0;
export const INPUT = 1;
export const REGISTER = 2;
export const AND = 3;
export const DIFFERS = 4;
export const CHOOSE = 5;

/** Nodes by number: what each is, and the wires that feed it. For a choice, `a` is the condition. */
export type Nodes = { count: number; kind: Uint8Array; a: Int32Array; b: Int32Array; c: Int32Array; /** The place in the text that asked for it first. */ site: Int32Array };

export type Named = { name: string; bits: readonly Wire[] };
export type Register = Named & { /** What it holds before the first tick, and what it takes in at each. */ start: bigint; next: readonly Wire[] };
export type Claim = { mode: 'always' | 'assume'; wire: Wire; site: number };
/** Where in the text a gate was asked for, and within which chips that were put into each other. */
export type Site = { at: number; end: number; path: string };

export type Circuit = {
  nodes: Nodes;
  inputs: Named[];
  outputs: Named[];
  wires: Named[];
  registers: Register[];
  claims: Claim[];
  sites: Site[];
};

/** Builds gates one by one. With the one after `most` it calls `full`, and if it was asked for more than `calls` it calls `weary`. Both are there to throw. */
export function createBuilder({ most = Infinity, calls = Infinity, full = () => {}, weary = () => {} }: { most?: number; calls?: number; full?: () => void; weary?: () => void } = {}) {
  let asked = 0;
  const kind: number[] = [CONSTANT];
  const feeds: [number[], number[], number[]] = [[0], [0], [0]];
  const site: number[] = [-1];
  const known = new Map<string, Wire>();
  const here = { site: -1 };

  function node(what: number, a = 0, b = 0, c = 0): Wire {
    if (kind.length > most) full();
    feeds[0].push(a);
    feeds[1].push(b);
    feeds[2].push(c);
    site.push(here.site);
    return 2 * (kind.push(what) - 1);
  }
  function once(what: number, a: Wire, b: Wire, c = 0): Wire {
    const key = `${what},${a},${b},${c}`;
    let wire = known.get(key);
    if (wire === undefined) known.set(key, (wire = node(what, a, b, c)));
    return wire;
  }

  function both(a: Wire, b: Wire): Wire {
    if (++asked > calls) weary();
    if (a > b) return both(b, a);
    if (a === HIGH || a === b) return b;
    if (a === LOW || a === (b ^ 1)) return LOW;
    return once(AND, a, b);
  }
  /** Pairs of pairs rather than one after the other, so that the last does not wait for all the others. */
  function and(...wires: Wire[]): Wire {
    let row = [...new Set(wires)];
    while (row.length > 1) row = Array.from({ length: (row.length + 1) >> 1 }, (_, i) => both(row[2 * i], row[2 * i + 1] ?? HIGH));
    return row[0] ?? HIGH;
  }
  const or = (...wires: Wire[]): Wire => and(...wires.map((wire) => wire ^ 1)) ^ 1;

  function xor(a: Wire, b: Wire): Wire {
    if (++asked > calls) weary();
    const flip = (a & 1) ^ (b & 1);
    const [x, y] = [Math.min(a, b) & ~1, Math.max(a, b) & ~1];
    if (x === y) return LOW ^ flip;
    if (x === HIGH) return y ^ 1 ^ flip;
    return once(DIFFERS, x, y) ^ flip;
  }

  function choose(condition: Wire, a: Wire, b: Wire): Wire {
    if (++asked > calls) weary();
    if (condition & 1) return choose(condition ^ 1, b, a);
    if (condition === HIGH || a === b) return a;
    if (kind[condition >> 1] === DIFFERS) {
      // Two wires that differ are each other upside down, and two that do not are one. So only the first has to be named.
      const [x, y] = [feeds[0][condition >> 1], feeds[1][condition >> 1]];
      if (a >> 1 === y >> 1) return choose(condition, a ^ y ^ x ^ 1, b);
      if (b >> 1 === y >> 1) return choose(condition, a, b ^ y ^ x);
    }
    if (a === HIGH || a === condition) return or(condition, b);
    if (a === LOW || a === (condition ^ 1)) return both(condition ^ 1, b);
    if (b === HIGH || b === (condition ^ 1)) return or(condition ^ 1, a);
    if (b === LOW || b === condition) return both(condition, a);
    if (a === (b ^ 1)) return xor(condition, a) ^ 1;
    return a & 1 ? once(CHOOSE, condition, a ^ 1, b ^ 1) ^ 1 : once(CHOOSE, condition, a, b);
  }

  const logic: Logic = { and, or, xor, choose };
  return {
    logic,
    /** What is built from now on belongs to this place in the text. */
    here,
    input: () => node(INPUT),
    register: () => node(REGISTER),
    nodes: (): Nodes => ({
      count: kind.length,
      kind: Uint8Array.from(kind),
      a: Int32Array.from(feeds[0]),
      b: Int32Array.from(feeds[1]),
      c: Int32Array.from(feeds[2]),
      site: Int32Array.from(site),
    }),
  };
}

export function feedsOf({ kind, a, b, c }: Nodes, node: number): Wire[] {
  if (kind[node] < AND) return [];
  return kind[node] === CHOOSE ? [a[node], b[node], c[node]] : [a[node], b[node]];
}

/** Every bit that is remembered: its node, what it takes in at a tick, and whether it begins as true. */
export const latchesOf = ({ registers }: Circuit): { node: number; next: Wire; start: boolean }[] =>
  registers.flatMap(({ bits, next, start }) => bits.map((bit, i) => ({ node: bit >> 1, next: next[i], start: ((start >> BigInt(i)) & 1n) === 1n })));

/** How many gates a signal goes through before it gets to each node. The highest number sets the pace of the clock. */
export function depthsOf(nodes: Nodes): Int32Array {
  const depth = new Int32Array(nodes.count);
  for (let node = 0; node < nodes.count; node++) {
    for (const wire of feedsOf(nodes, node)) depth[node] = Math.max(depth[node], depth[wire >> 1] + 1);
  }
  return depth;
}

/** The circuit without what no output, no claim and no register that matters ever looks at. */
export function trimmed(circuit: Circuit): Circuit {
  const { nodes, registers } = circuit;
  const wanted = new Uint8Array(nodes.count);
  wanted[0] = 1;
  const owner = new Map(registers.flatMap(({ bits, next }) => bits.map((bit, i) => [bit >> 1, next[i]] as const)));
  const open = [...circuit.outputs.flatMap(({ bits }) => bits), ...circuit.claims.map(({ wire }) => wire), ...circuit.inputs.flatMap(({ bits }) => bits)];
  while (open.length) {
    const node = open.pop()! >> 1;
    if (wanted[node]) continue;
    wanted[node] = 1;
    open.push(...feedsOf(nodes, node));
    if (owner.has(node)) open.push(owner.get(node)!);
  }
  const place = new Int32Array(nodes.count).fill(-1);
  let count = 0;
  for (let node = 0; node < nodes.count; node++) if (wanted[node]) place[node] = count++;
  const moved = (wire: Wire): Wire => 2 * place[wire >> 1] + (wire & 1);
  const kept = [...wanted.keys()].filter((node) => wanted[node]);
  const column = (from: Int32Array) => Int32Array.from(kept, (node) => (nodes.kind[node] >= AND ? moved(from[node]) : 0));
  const rename = <T extends Named>(list: T[]) => list.map((named) => ({ ...named, bits: named.bits.map(moved) }));
  const alive = ({ bits }: Named) => bits.every((bit) => wanted[bit >> 1]);
  return {
    ...circuit,
    nodes: { count, kind: Uint8Array.from(kept, (node) => nodes.kind[node]), a: column(nodes.a), b: column(nodes.b), c: column(nodes.c), site: Int32Array.from(kept, (node) => nodes.site[node]) },
    inputs: rename(circuit.inputs),
    outputs: rename(circuit.outputs),
    wires: rename(circuit.wires.filter(alive)),
    // A register of which only some bits matter shrinks to those.
    registers: registers.flatMap((register) => {
      const left = [...register.bits.keys()].filter((i) => wanted[register.bits[i] >> 1]);
      if (!left.length) return [];
      const start = left.reduce((sum, i, to) => sum | (((register.start >> BigInt(i)) & 1n) << BigInt(to)), 0n);
      return [{ name: register.name, bits: left.map((i) => moved(register.bits[i])), next: left.map((i) => moved(register.next[i])), start }];
    }),
    claims: circuit.claims.map((claim) => ({ ...claim, wire: moved(claim.wire) })),
  };
}
