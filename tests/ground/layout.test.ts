/**
 * Drawings of graphs, checked by slower ways to the same result: every pair of nodes instead of a tree of cells, every assignment of
 * ranks instead of the simplex, every pair of lines instead of a count by sorting. What has no single right answer is held to what can be
 * seen in it: a grid lies flat, a ring is open, no two boxes overlap, and no curve runs through a node that is not its own.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { coarsen, type Level } from '../../src/ground/layout/coarsen.ts';
import { arcsToTurn } from '../../src/ground/layout/cycles.ts';
import { forceLayout } from '../../src/ground/layout/force.ts';
import { componentsOf, graphOf, type Graph } from '../../src/ground/layout/graph.ts';
import { layered } from '../../src/ground/layout/layered.ts';
import { crossingsOf, rowsOf, untangle } from '../../src/ground/layout/order.ts';
import { scaledDown } from '../../src/ground/layout/scaling.ts';
import { ranksOf } from '../../src/ground/layout/simplex.ts';
import { createTree } from '../../src/ground/layout/tree.ts';
import { forAll, gen, mulberry32, type Gen } from '../support/property.ts';

const pairsGen = (nodes: number, most: number): Gen<{ count: number; pairs: number[] }> => (random) => {
  const count = gen.int(1, nodes)(random);
  return { count, pairs: gen.array(gen.int(0, count - 1), 0, most)(random).flatMap((from) => [from, gen.int(0, count - 1)(random)]) };
};

const grid = (wide: number, high: number) => {
  const pairs: number[] = [];
  for (let i = 0; i < wide * high; i++) {
    if ((i + 1) % wide > 0) pairs.push(i, i + 1);
    if (i + wide < wide * high) pairs.push(i, i + wide);
  }
  return graphOf(wide * high, pairs);
};
const ring = (count: number) => graphOf(count, Array.from({ length: count }, (_, i) => [i, (i + 1) % count]).flat());

const finished = (graph: Graph, options: Parameters<typeof forceLayout>[1] = {}, budget = 1e9) => {
  const layout = forceLayout(graph, options);
  while (!layout.step(budget));
  return layout.positions();
};

function distance(at: Float32Array, dimensions: number, i: number, j: number) {
  let square = 0;
  for (let axis = 0; axis < dimensions; axis++) square += (at[i * dimensions + axis] - at[j * dimensions + axis]) ** 2;
  return Math.sqrt(square);
}

/** How far the distances from some of the nodes are from the numbers of steps in the graph, at the best scale: 0 for a perfect picture. */
function stress({ count, start, ends }: Graph, at: Float32Array, dimensions: number): number {
  let squares = 0;
  let sum = 0;
  let pairs = 0;
  for (let from = 0; from < count; from += 11) {
    const steps = new Map([[from, 0]]);
    for (const [node, far] of steps) {
      for (const end of ends.subarray(start[node], start[node + 1])) if (!steps.has(end)) steps.set(end, far + 1);
      if (far === 0) continue;
      const ratio = distance(at, dimensions, from, node) / far;
      squares += ratio * ratio;
      sum += ratio;
      pairs++;
    }
  }
  return 1 - (sum * sum) / (squares * pairs);
}

test('a graph holds each link once from both sides, with the weights of its doubles added up', () => {
  forAll(pairsGen(12, 30), ({ count, pairs }) => {
    const table = Array.from({ length: count }, () => new Map<number, number>());
    for (let k = 0; k < pairs.length; k += 2) {
      const [a, b] = [pairs[k], pairs[k + 1]];
      if (a === b) continue;
      table[a].set(b, (table[a].get(b) ?? 0) + k + 1);
      table[b].set(a, table[a].get(b)!);
    }
    const graph = graphOf(count, pairs, pairs.filter((_, k) => k % 2 === 0).map((_, link) => link * 2 + 1));
    table.forEach((links, node) => {
      const [from, to] = [graph.start[node], graph.start[node + 1]];
      const expected = [...links].sort(([a], [b]) => a - b);
      assert.deepEqual([...graph.ends.subarray(from, to)].map((end, k) => [end, graph.weights[from + k]]), expected);
    });
    // Joined by links means equal in the finest numbering that all links agree on.
    const label = Array.from({ length: count }, (_, i) => i);
    for (let round = 0; round < count; round++) {
      for (let k = 0; k < pairs.length; k += 2) label[pairs[k]] = label[pairs[k + 1]] = Math.min(label[pairs[k]], label[pairs[k + 1]]);
    }
    const { parts, of } = componentsOf(graph);
    assert.equal(parts, new Set(label).size);
    for (let i = 0; i < count; i++) for (let j = 0; j < i; j++) assert.equal(of[i] === of[j], label[i] === label[j]);
  });
  assert.throws(() => graphOf(2, [0, 2]), RangeError);
});

test('folding a graph keeps its mass, its weight and its connections, and gets on even with a star', () => {
  const total = (values: Float64Array) => values.reduce((sum, value) => sum + value, 0);
  const levelOf = (graph: Graph): Level => ({ graph, masses: new Float64Array(graph.count).fill(1), parent: null });
  forAll(pairsGen(60, 120), ({ count, pairs }) => {
    const fine = levelOf(graphOf(count, pairs));
    const coarse = coarsen(fine, mulberry32(count));
    assert.equal(total(coarse.masses), count);
    let within = 0;
    for (let i = 0; i < count; i++) {
      for (let k = fine.graph.start[i]; k < fine.graph.start[i + 1]; k++) {
        if (fine.parent![i] === fine.parent![fine.graph.ends[k]]) within += fine.graph.weights[k];
      }
    }
    assert.equal(total(coarse.graph.weights) + within, total(fine.graph.weights));
    const [before, after] = [componentsOf(fine.graph), componentsOf(coarse.graph)];
    assert.equal(after.parts, before.parts);
    for (let i = 0; i < count; i++) assert.equal(after.of[fine.parent![i]] === after.of[fine.parent![0]], before.of[i] === before.of[0]);
  });
  const star = graphOf(1000, Array.from({ length: 999 }, (_, i) => [0, i + 1]).flat());
  assert.ok(coarsen(levelOf(star), mulberry32(1)).graph.count < 500);
  assert.ok(coarsen(levelOf(grid(30, 30)), mulberry32(1)).graph.count < 600);
});

test('the push by cells comes close to the sum over all pairs, and reaches it as the angle closes', () => {
  for (const dimensions of [2, 3] as const) {
    const random = mulberry32(dimensions);
    const count = 700;
    // Half of the nodes lie in a dense knot, and two at the same place.
    const places = new Float64Array(count * 3).map((_, k) => (k % 3 < dimensions ? random() * (k % 2 ? 100 : 3) : 0));
    places.copyWithin(0, 3, 6);
    const masses = new Float64Array(count).map(() => 1 + Math.floor(random() * 5));
    const exact = new Float64Array(count * 3);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < count; j++) {
        const way = [0, 1, 2].map((axis) => places[i * 3 + axis] - places[j * 3 + axis]);
        const square = way.reduce((sum, one) => sum + one * one, 0);
        if (square > 0) way.forEach((one, axis) => (exact[i * 3 + axis] += (masses[j] * one) / square));
      }
    }
    const tree = createTree(dimensions, places, masses);
    tree.build();
    const errorAt = (angle: number) => {
      const push = new Float64Array(count * 3);
      for (let from = 0; from < count; from += 100) tree.repel(from, from + 100, angle, push);
      let wrong = 0;
      let all = 0;
      exact.forEach((one, k) => {
        wrong += (push[k] - one) ** 2;
        all += one * one;
      });
      return Math.sqrt(wrong / all);
    };
    const errors = [1.2, 0.6, 0.3, 0.1].map(errorAt);
    assert.ok(errors[0] < 0.06, `${errors}`);
    errors.forEach((error, k) => k > 0 && assert.ok(error < errors[k - 1] / 2, `${errors}`));
    assert.ok(errorAt(0) < 1e-12);
  }
});

test('a grid and a ring lie open, from every seed', () => {
  const lattice = grid(30, 18);
  for (let seed = 1; seed <= 4; seed++) {
    const at = finished(lattice, { seed });
    assert.ok(stress(lattice, at, 2) < 0.03, `seed ${seed}`);
    // The links stand upright or lie flat, whichever way the layout began.
    for (let i = 0; i < lattice.count; i++) {
      const others = [...at.keys()].filter((j) => j < lattice.count && j !== i);
      const closest = others.reduce((best, j) => (distance(at, 2, i, j) < distance(at, 2, i, best) ? j : best));
      const ends = [...lattice.ends.subarray(lattice.start[i], lattice.start[i + 1])];
      assert.ok(ends.includes(closest), `${closest} is no neighbour of ${i}`);
      for (const end of ends) {
        const [dx, dy] = [0, 1].map((axis) => Math.abs(at[end * 2 + axis] - at[i * 2 + axis]));
        assert.ok(Math.min(dx, dy) < 0.4 * Math.max(dx, dy), `the link from ${i} to ${end} leans`);
      }
    }
  }
  // A longer strip is twisted into a bow tie from seed 13 when steps do not heed the push.
  const strip = grid(40, 25);
  for (const seed of [1, 13]) assert.ok(stress(strip, finished(strip, { seed }), 2) < 0.045, `twisted from seed ${seed}`);
  const random = mulberry32(9);
  assert.ok(stress(lattice, new Float32Array(lattice.count * 2).map(() => random()), 2) > 0.3);

  const circle = ring(120);
  for (const dimensions of [2, 3] as const) {
    const at = finished(circle, { dimensions });
    const fromMiddle = Array.from({ length: 120 }, (_, i) => Math.hypot(...at.subarray(i * dimensions, (i + 1) * dimensions)));
    assert.ok(Math.min(...fromMiddle) > 0.9 * Math.max(...fromMiddle));
    assert.ok(Math.abs(Math.max(...fromMiddle) - 120 / (2 * Math.PI)) < 1);
  }
});

test('scaling draws a path as a line and a ring as a circle from nothing but the ways between their nodes', () => {
  const path = graphOf(30, Array.from({ length: 29 }, (_, i) => [i, i + 1]).flat());
  const line = scaledDown(path, 2, mulberry32(4));
  for (let i = 0; i < 30; i++) assert.ok(Math.abs(Math.abs(line[i * 3] - line[0]) - i) < 0.25);
  const circle = scaledDown(ring(36), 2, mulberry32(4));
  const radii = Array.from({ length: 36 }, (_, i) => Math.hypot(circle[i * 3], circle[i * 3 + 1]));
  assert.ok(Math.max(...radii) - Math.min(...radii) < 0.3 && Math.min(...radii) > 6);
});

test('the median link is 1 long, the middle is 0, and the same seed gives the same bytes however the work is cut', () => {
  const graph = graphOf(400, Array.from({ length: 1400 }, ((random) => () => Math.floor(random() ** 1.5 * 400))(mulberry32(3))));
  for (const dimensions of [2, 3] as const) {
    const at = finished(graph, { dimensions, seed: 5 });
    assert.deepEqual(finished(graph, { dimensions, seed: 5 }, 700), at);
    assert.notDeepEqual(finished(graph, { dimensions, seed: 6 }), at);
    const lengths: number[] = [];
    for (let i = 0; i < graph.count; i++) {
      for (const end of graph.ends.subarray(graph.start[i], graph.start[i + 1])) lengths.push(distance(at, dimensions, i, end));
    }
    assert.ok(Math.abs(lengths.sort((a, b) => a - b)[lengths.length >> 1] - 1) < 0.02);
    for (let axis = 0; axis < dimensions; axis++) {
      const along = at.filter((_, k) => k % dimensions === axis);
      assert.ok(Math.abs(Math.min(...along) + Math.max(...along)) < 1e-3);
    }
  }
});

test('while a layout unfolds no node hides another, and the picture grows clearer', () => {
  const graph = grid(20, 20);
  const layout = forceLayout(graph);
  const seen: number[] = [];
  for (let done = false; !done;) {
    done = layout.step(4000);
    const at = layout.positions();
    assert.ok(at.every(Number.isFinite));
    assert.equal(new Set(Array.from({ length: 400 }, (_, i) => `${at[i * 2]} ${at[i * 2 + 1]}`)).size, 400);
    seen.push(stress(graph, at, 2));
  }
  assert.ok(seen.length > 5);
  assert.ok(seen[0] > 2 * seen[seen.length - 1]);
});

test('parts that nothing connects stand apart, and close together', () => {
  const parts = [grid(9, 9), ring(40), ring(12), ...Array.from({ length: 30 }, (_, i) => ring(1 + (i % 5)))];
  const pairs: number[] = [];
  const of: number[] = [];
  parts.forEach(({ count, start, ends }, part) => {
    const first = of.length;
    for (let i = 0; i < count; i++) {
      of.push(part);
      for (const end of ends.subarray(start[i], start[i + 1])) pairs.push(first + i, first + end);
    }
  });
  const whole = graphOf(of.length, pairs);
  for (const dimensions of [2, 3] as const) {
    const at = finished(whole, { dimensions });
    let far = 0;
    for (let i = 0; i < of.length; i++) {
      far = Math.max(far, distance(at, dimensions, i, 0));
      for (let j = 0; j < i; j++) if (of[i] !== of[j]) assert.ok(distance(at, dimensions, i, j) > 0.9, `${i} and ${j}`);
    }
    assert.ok(far < 30, `${far}`);
  }
});

const arcsOf = (pairs: readonly number[]) => ({
  tail: Int32Array.from(pairs.filter((_, k) => k % 2 === 0)),
  head: Int32Array.from(pairs.filter((_, k) => k % 2 === 1)),
});

/** Takes away nodes that nothing enters until none is left, which works only without a cycle. */
function hasCycle(count: number, tail: ArrayLike<number>, head: ArrayLike<number>): boolean {
  let left = Array.from(tail, (from, arc) => [from, head[arc]]);
  for (let round = 0; round <= count; round++) left = left.filter(([from]) => left.some(([, to]) => to === from));
  return left.length > 0;
}

test('turning the chosen arcs leaves no cycle, turns few, and none where there was no cycle', () => {
  forAll(pairsGen(14, 40), ({ count, pairs }) => {
    const seen = new Set<string>();
    const simple = pairs.flatMap((from, k) => {
      const to = pairs[k + 1];
      if (k % 2 || from === to || seen.has(`${from} ${to}`) || seen.has(`${to} ${from}`)) return [];
      seen.add(`${from} ${to}`);
      return [from, to];
    });
    for (const [list, few] of [[pairs, false], [simple, true]] as const) {
      const { tail, head } = arcsOf(list);
      const turned = arcsToTurn(count, tail, head);
      const kept = [...tail.keys()].filter((arc) => tail[arc] !== head[arc]);
      const [from, to] = [kept.map((arc) => (turned[arc] ? head : tail)[arc]), kept.map((arc) => (turned[arc] ? tail : head)[arc])];
      assert.ok(!hasCycle(count, from, to));
      const turns = turned.reduce((sum, one) => sum + one, 0);
      if (few) assert.ok(turns <= tail.length / 2 - new Set(list).size / 6);
      if (!hasCycle(count, tail, head)) assert.equal(turns, 0);
    }
  });
});

test('the ranks are the best of all: no other choice has shorter arcs', () => {
  const small: Gen<{ count: number; arcs: [number, number, number][] }> = (random) => {
    const count = gen.int(2, 6)(random);
    const arc = () => {
      const from = gen.int(0, count - 2)(random);
      return [from, gen.int(from + 1, count - 1)(random), gen.int(0, 4)(random)] as [number, number, number];
    };
    return { count, arcs: gen.array(arc, 0, 10)(random) };
  };
  forAll(small, ({ count, arcs }) => {
    const cost = (ranks: ArrayLike<number>) => arcs.reduce((sum, [from, to, weight]) => sum + weight * (ranks[to] - ranks[from]), 0);
    const { tail, head } = arcsOf(arcs.flatMap(([from, to]) => [from, to]));
    const ranks = ranksOf(count, tail, head, arcs.map(([, , weight]) => weight));
    for (const [from, to] of arcs) assert.ok(ranks[from] < ranks[to]);
    let best = Infinity;
    const tried: number[] = [];
    (function choose(node: number) {
      if (node === count) best = Math.min(best, cost(tried));
      else for (let rank = 0; rank < count; rank++) {
        tried[node] = rank;
        if (arcs.every(([from, to]) => to !== node || tried[from] < rank)) choose(node + 1);
      }
    })(0);
    assert.equal(cost(ranks), best);
  });
  assert.throws(() => ranksOf(3, Int32Array.of(0, 1, 2), Int32Array.of(1, 2, 1), [1, 1, 1]), RangeError);
});

test('crossings are counted exactly, and untangling leaves fewer of them and none in a tree', () => {
  const rowed: Gen<{ rank: number[]; lines: [number, number][] }> = (random) => {
    const sizes = gen.array(gen.int(1, 8), 2, 5)(random);
    const rank = sizes.flatMap((size, r) => Array.from({ length: size }, () => r));
    const lines = gen.array(gen.int(0, rank.length - 1), 0, 40)(random).flatMap((from): [number, number][] => {
      const next = [...rank.keys()].filter((node) => rank[node] === rank[from] + 1);
      return next.length > 0 ? [[from, gen.pick(next)(random)]] : [];
    });
    return { rank, lines };
  };
  forAll(rowed, ({ rank, lines }) => {
    const part = new Int32Array(rank.length);
    const rows = rowsOf(Int32Array.from(rank), Int32Array.from(lines, ([from]) => from), Int32Array.from(lines, ([, to]) => to), part);
    const pairwise = () => {
      let crossings = 0;
      lines.forEach(([a, b], k) => {
        for (const [c, d] of lines.slice(0, k)) {
          if (rank[a] === rank[c] && (rows.place[a] - rows.place[c]) * (rows.place[b] - rows.place[d]) < 0) crossings++;
        }
      });
      return crossings;
    };
    const before = pairwise();
    assert.equal(crossingsOf(rows), before);
    untangle(rows, part);
    assert.equal(crossingsOf(rows), pairwise());
    const after = pairwise();
    assert.ok(after <= before);
    rows.order.forEach((right, k) => {
      const left = rows.order[k - 1];
      if (k === 0 || rank[left] !== rank[right]) return;
      const exchange = () => ([rows.place[left], rows.place[right]] = [rows.place[right], rows.place[left]]);
      exchange();
      assert.ok(pairwise() >= after);
      exchange();
    });
    assert.deepEqual([...rows.order].sort((a, b) => a - b), [...rank.keys()]);
  });

  // Two rows of five in every order: the search has to find nearly all that can be saved.
  const orders = (items: number[]): number[][] =>
    items.length < 2 ? [items] : items.flatMap((item, k) => orders(items.toSpliced(k, 1)).map((rest) => [item, ...rest]));
  const five = orders([0, 1, 2, 3, 4]);
  const random = mulberry32(8);
  let found = 0;
  let least = 0;
  for (let round = 0; round < 40; round++) {
    const tail = Int32Array.from({ length: 11 }, () => Math.floor(random() * 5));
    const head = tail.map(() => 5 + Math.floor(random() * 5));
    const rows = rowsOf(Int32Array.of(0, 0, 0, 0, 0, 1, 1, 1, 1, 1), tail, head, new Int32Array(10));
    untangle(rows, new Int32Array(10));
    found += crossingsOf(rows);
    // Which of two lower places comes first decides alone, for each pair, how many crossings it has.
    least += Math.min(...five.map((upper) => {
      const costs = five[0].map((a) => five[0].map((b) => {
        let crossings = 0;
        for (let i = 0; i < 11; i++) {
          for (let j = 0; j < 11; j++) if (head[i] === 5 + a && head[j] === 5 + b && upper[tail[i]] > upper[tail[j]]) crossings++;
        }
        return crossings;
      }));
      const costOf = (lower: number[]) =>
        lower.reduce((sum, a, k) => sum + lower.slice(k + 1).reduce((more, b) => more + costs[a][b], 0), 0);
      return Math.min(...five.map(costOf));
    }));
  }
  assert.ok(found >= least && found <= 1.1 * least, `${found} crossings where ${least} are enough`);

  // The ladder drawn with its sides exchanged at every step: all crossings can go.
  const steps = 12;
  const lines = Array.from({ length: steps * 2 }, (_, i) => [i, i + 2 + (i % 2 ? -1 : 1)]);
  const rank = Int32Array.from({ length: steps * 2 + 2 }, (_, i) => i >> 1);
  const rows = rowsOf(rank, Int32Array.from(lines, ([from]) => from), Int32Array.from(lines, ([, to]) => to), new Int32Array(rank.length));
  rows.order.forEach((_, k) => (rows.order[k] = k));
  rows.order.forEach((node, k) => (rows.place[node] = k & 1));
  assert.equal(crossingsOf(rows), steps);
  untangle(rows, new Int32Array(rank.length));
  assert.equal(crossingsOf(rows), 0);
});

test('in rows, no box touches another, arcs run down unless turned, and curves meet no node but their own', () => {
  const boxed: Gen<{ count: number; pairs: number[]; sizes: number[] }> = (random) => {
    const graph = pairsGen(16, 26)(random);
    return { ...graph, sizes: Array.from({ length: graph.count * 2 }, () => gen.int(4, 60)(random)) };
  };
  forAll(boxed, ({ count, pairs, sizes }) => {
    const { ranks, x, y, width, height, routes, turned } = layered(count, pairs, { sizes, gap: 12, rowGap: 20 });
    /** How far a point is outside of a box, or how deep inside if negative. */
    const outside = (node: number, px: number, py: number) =>
      Math.max(Math.abs(px - x[node]) - sizes[node * 2] / 2, Math.abs(py - y[node]) - sizes[node * 2 + 1] / 2);
    for (let i = 0; i < count; i++) {
      const [w, h] = [sizes[i * 2] / 2, sizes[i * 2 + 1] / 2];
      assert.ok(x[i] - w > -0.01 && x[i] + w < width + 0.01 && y[i] - h > -0.01 && y[i] + h < height + 0.01);
      for (let j = 0; j < i; j++) {
        const [apartX, apartY] = [Math.abs(x[i] - x[j]) - w - sizes[j * 2] / 2, Math.abs(y[i] - y[j]) - h - sizes[j * 2 + 1] / 2];
        assert.ok(ranks[i] === ranks[j] ? apartX > 11.9 : apartY > 19.9, `${i} and ${j}`);
      }
    }
    for (let arc = 0; arc < turned.length; arc++) {
      const [from, to] = [pairs[arc * 2], pairs[arc * 2 + 1]];
      if (from !== to) assert.equal(ranks[from] > ranks[to], turned[arc] === 1);
      const points = routes.points.subarray(routes.start[arc] * 2, routes.start[arc + 1] * 2);
      assert.ok(Math.abs(outside(from, points[0], points[1])) < 0.01);
      assert.ok(Math.abs(outside(to, points[points.length - 2], points[points.length - 1])) < 0.01);
      for (let k = 0; k + 8 <= points.length; k += 6) {
        for (let t = 0; t <= 1; t += 0.125) {
          const share = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
          const [px, py] = [0, 1].map((axis) => share.reduce((sum, one, n) => sum + one * points[k + n * 2 + axis], 0));
          for (let node = 0; node < count; node++) {
            if (node !== from && node !== to) assert.ok(outside(node, px, py) > 1, `arc ${arc} runs into ${node}`);
          }
        }
      }
    }
  });
});

test('a tree in rows is its own mirror image, and a chain beside it runs straight', () => {
  const depth = 5;
  const count = 2 ** depth - 1;
  const arcs = Array.from({ length: count - 1 }, (_, i) => [i >> 1, i + 1]).flat();
  const { x, width } = layered(count, arcs, { sizes: new Array(count * 2).fill(10) });
  for (let r = 0; r < depth; r++) {
    const row = [...x.subarray(2 ** r - 1, 2 ** (r + 1) - 1)].sort((a, b) => a - b);
    row.forEach((at, k) => assert.ok(Math.abs(at + row[row.length - 1 - k] - width) < 0.01));
  }
  // From 0 to 9 by a chain of many steps, and by one long arc past them.
  const chain = Array.from({ length: 9 }, (_, i) => [i, i + 1]).flat();
  const { routes } = layered(10, [...chain, 0, 9], { sizes: new Array(20).fill(10) });
  const bends = [...routes.points.subarray(routes.start[9] * 2, routes.start[10] * 2)].filter((_, k) => k % 2 === 0).slice(3, -3);
  assert.ok(bends.length > 40 && Math.max(...bends) - Math.min(...bends) < 0.01);
});
