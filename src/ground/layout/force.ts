/**
 * # A graph finds its shape
 *
 * Nodes push each other away, links pull them together, and where the two agree the graph lies open. Done directly this ends in a tangle,
 * since a large graph cannot turn itself over in small steps. So the graph is first folded until few nodes are left, laid out there by
 * the ways between them, and unfolded level by level: each one begins with the shape of the coarser one and has only its detail to find.
 * There is no step length to cool down. Each node goes as far as the stiffness of its links and of the push allows, and keeps some of its
 * speed as long as that agrees with the forces. These forces draw the rim of a graph wider than its middle. A last phase therefore
 * changes the question: every link wants to have length 1, and the push only settles what the links leave open, as in the maxent-stress
 * model of Gansner, Hu and North. The work is cut into slices, so a page can show the layout as it unfolds and stop it at any time. How
 * it is cut has no influence on the result.
 */

import { mulberry32, type Random } from '../../lib/property.ts';
import { coarsen, type Level } from './coarsen.ts';
import { splitGraph, type Graph } from './graph.ts';
import { linkLength, pack, type Piece } from './pack.ts';
import { scaledDown } from './scaling.ts';
import { createTree, type Tree } from './tree.ts';

export type ForceLayout = {
  /** Works until about `budget` nodes have been visited or the layout is finished, and says whether it is. */
  step(budget: number): boolean;
  /** The layout as it stands: `dimensions` numbers for each node, the median link 1 long, the middle at 0. */
  positions(): Float32Array;
};

/** The push between two nodes at distance 1, where a link pulls with 1. */
const PUSH = 0.2;
/** Folding ends at this many nodes, which are few enough to compare the ways between all of them. */
const FEW = 40;
/** Neighbours answer each other's moves, so each goes half of the way. */
const EASE = 0.5;
/** A level is done when its steps are this small against its links. Small ones are cheap, and get more care. */
const still = (count: number) => (count > 300 ? 0.002 : 0.0005);
/** Nodes between two chances to pause. */
const SLICE = 512;
/** The scatter of unfolded nodes, against the links around them. */
const SCATTER = 0.3;
/**
 * Rounds for a level: small ones decide the shape and cost little, large ones only make room for their detail. The part above the least
 * costs less with every level that is larger.
 */
const LEAST = 18;
const MOST = 250;
const CARE = 1e7;
/** The push of the last phase, against the reach of the whole layout. */
const GENTLE = 0.25;
/** Links count as a lattice when four times their angles agree to this degree. */
const LATTICE = 0.35;
/** A cell that looks smaller than `angle`, in radians, counts as one place. */
type Options = { dimensions?: 2 | 3; seed?: number; angle?: number };
type Part = Piece & { graph: Graph; /** The present place of each node, in `places`. */ seat: Int32Array };

export function forceLayout(graph: Graph, { dimensions = 2, seed = 1, angle = 1.2 }: Options = {}): ForceLayout {
  const parts: Part[] = splitGraph(graph)
    .map((part) => ({ ...part, seat: new Int32Array(part.nodes.length), places: new Float64Array(3) }))
    .sort((a, b) => b.nodes.length - a.nodes.length);
  const work = (function* () {
    for (const part of parts) yield* unfold(part, dimensions, angle, mulberry32(seed));
  })();
  let done = false;
  return {
    step(budget) {
      for (let left = budget; left > 0 && !done;) {
        const slice = work.next();
        if (slice.done) done = true;
        else left -= slice.value;
      }
      return done;
    },
    positions: () => pack(graph.count, parts, dimensions),
  };
}
type Sheet = { graph: Graph; masses: Float64Array; places: Float64Array; tree: Tree; angle: number; unit: number };

function* unfold(part: Part, dimensions: 2 | 3, angle: number, random: Random): Generator<number, void> {
  if (part.graph.count === 1) return;
  const { weights } = part.graph;
  const unit = weights.length / weights.reduce((sum, weight) => sum + weight, 0);
  const levels: Level[] = [{ graph: part.graph, masses: new Float64Array(part.graph.count).fill(1), parent: null }];
  while (levels[levels.length - 1].graph.count > FEW) {
    const level = levels[levels.length - 1];
    levels.push(coarsen(level, random));
    yield level.graph.count;
  }
  let places = scaledDown(levels[levels.length - 1].graph, dimensions, random);
  for (let depth = levels.length - 1; depth >= 0; depth--) {
    const level = levels[depth];
    if (level.parent) places = prolong(level, level.parent, places, dimensions, random);
    part.seat.forEach((_, i) => {
      let seat = i;
      for (let above = 0; above < depth; above++) seat = levels[above].parent![seat];
      part.seat[i] = seat;
    });
    part.places = places;
    const tree = createTree(dimensions, places, level.masses);
    const sheet = { ...level, places, tree, angle, unit };
    if (level.graph.count > 1) rescale(level.graph, level.masses, places, unit);
    const rounds = Math.min(MOST, Math.ceil(LEAST + CARE / level.graph.count ** 2));
    yield* relax(sheet, 0, PUSH, rounds);
    if (dimensions === 2) turnUpright(level.graph, places);
    if (depth > 0) continue;
    const link = meanLink(level.graph, places);
    for (let k = 0; k < places.length; k++) places[k] /= link;
    const reach = places.reduce((far, at) => Math.max(far, Math.abs(at)), 0);
    for (const fade of [1, 0.25]) yield* relax(sheet, 1, (fade * GENTLE) / reach, rounds / 2);
    if (dimensions === 2) turnUpright(level.graph, places);
  }
}

/** Sets each node halfway between the place of its parent and the places of its neighbours' parents. */
function prolong({ graph }: Level, parent: Int32Array, above: Float64Array, dimensions: 2 | 3, random: Random): Float64Array<ArrayBuffer> {
  const places = new Float64Array(graph.count * 3);
  const { start, ends, weights } = graph;
  for (let i = 0; i < graph.count; i++) {
    const own = parent[i] * 3;
    let total = 0;
    let size = 0;
    for (let k = start[i]; k < start[i + 1]; k++) {
      const other = parent[ends[k]] * 3;
      const share = weights[k] / 2;
      const dx = above[other] - above[own];
      const dy = above[other + 1] - above[own + 1];
      const dz = above[other + 2] - above[own + 2];
      places[i * 3] += share * dx;
      places[i * 3 + 1] += share * dy;
      places[i * 3 + 2] += share * dz;
      size += share * Math.hypot(dx, dy, dz);
      total += weights[k];
    }
    // Nodes that would share a place are strewn around it. Exact symmetry would otherwise keep them there.
    const strewn = SCATTER * (size || total);
    for (let axis = 0; axis < dimensions; axis++) {
      places[i * 3 + axis] = above[own + axis] + (places[i * 3 + axis] + strewn * (random() - 0.5)) / total;
    }
  }
  return places;
}

/**
 * Lets the places follow the forces until they hardly move. Each node goes as far as the stiffness of its own links allows, and carries
 * on in the direction it had: this momentum is what carries a bend out of a long shape, where steps downhill alone would take forever.
 * When it no longer goes with the forces it is dropped, and builds up anew. With `rest` 0 a link pulls with the square of its length,
 * with `rest` 1 it is a spring of that length.
 */
function* relax(sheet: Sheet, rest: 0 | 1, strength: number, rounds: number): Generator<number, void> {
  const { places, tree, angle, graph } = sheet;
  if (graph.count < 2) return;
  const moves = new Float64Array(graph.count * 3);
  const before = places.slice();
  const sums = new Float64Array(5);
  let speed = 1;
  for (let round = 0; round < rounds; round++) {
    tree.build();
    yield graph.count >> 2;
    sums.fill(0);
    for (let from = 0; from < graph.count; from += SLICE) {
      const to = Math.min(graph.count, from + SLICE);
      tree.repel(from, to, angle, moves);
      pull(sheet, rest, strength, from, to, moves, sums);
      yield to - from;
    }
    const link = sums[0] / graph.ends.length;
    const { along, moved } = temper(places, before, moves, sums, link);
    if (along < 0) speed = 1;
    const faster = (1 + Math.sqrt(1 + 4 * speed * speed)) / 2;
    advance(places, before, moves, (speed - 1) / faster);
    speed = faster;
    if (Math.sqrt(moved / graph.count) < still(graph.count) * link) return;
  }
}

/**
 * Turns the push on the nodes order[from] up to order[to] into their moves. Adds to `sums` the lengths of their links, their stiffness
 * and the three components of the force on them.
 */
function pull(sheet: Sheet, rest: 0 | 1, strength: number, from: number, to: number, moves: Float64Array, sums: Float64Array) {
  const { places, tree: { order }, masses, unit, graph: { start, ends, weights } } = sheet;
  for (let n = from; n < to; n++) {
    const i = order[n];
    const x = places[i * 3];
    const y = places[i * 3 + 1];
    const z = places[i * 3 + 2];
    let px = moves[i * 3] * strength * masses[i];
    let py = moves[i * 3 + 1] * strength * masses[i];
    let pz = moves[i * 3 + 2] * strength * masses[i];
    const shove = Math.sqrt(px * px + py * py + pz * pz);
    let stiffness = 0;
    let near = 0;
    for (let k = start[i]; k < start[i + 1]; k++) {
      const j = ends[k] * 3;
      const dx = places[j] - x;
      const dy = places[j + 1] - y;
      const dz = places[j + 2] - z;
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9;
      const weight = weights[k] * unit;
      const force = weight * (rest === 0 ? length : 1 - 1 / length);
      near += length;
      stiffness += rest === 0 ? 2 * force : weight;
      px += dx * force;
      py += dy * force;
      pz += dz * force;
    }
    // Where the push is strong it changes over a short way as well. Longer steps would fold the graph over.
    stiffness += (shove * (start[i + 1] - start[i])) / near;
    sums[0] += near;
    sums[1] += stiffness;
    sums[2] += px;
    sums[3] += py;
    sums[4] += pz;
    moves[i * 3] = (px * EASE) / stiffness;
    moves[i * 3 + 1] = (py * EASE) / stiffness;
    moves[i * 3 + 2] = (pz * EASE) / stiffness;
  }
}

/** Takes out of the moves what would shift the whole, which only comes from rounding far cells, and what is longer than a link. */
function temper(places: Float64Array, before: Float64Array, moves: Float64Array, sums: Float64Array, link: number) {
  let along = 0;
  let moved = 0;
  for (let k = 0; k < places.length; k++) {
    const move = Math.max(-link, Math.min(link, moves[k] - (sums[2 + (k % 3)] * EASE) / sums[1]));
    along += move * (places[k] + move - before[k]);
    moved += move * move;
    moves[k] = move;
  }
  return { along, moved };
}

function advance(places: Float64Array, before: Float64Array, moves: Float64Array, momentum: number) {
  for (let k = 0; k < places.length; k++) {
    const next = places[k] + moves[k];
    places[k] = next + momentum * (next - before[k]);
    before[k] = next;
  }
}

/**
 * Push and pull balance at one size of the whole picture, which can be written down: where the pull summed over all links, times their
 * length, equals the push summed over all pairs, times theirs.
 */
function rescale({ count, start, ends, weights }: Graph, masses: Float64Array, places: Float64Array, unit: number) {
  let mass = 0;
  let squares = 0;
  let pull = 0;
  for (let i = 0; i < count; i++) {
    mass += masses[i];
    squares += masses[i] ** 2;
    for (let k = start[i]; k < start[i + 1]; k++) pull += weights[k] * unit * linkLength(places, i, ends[k]) ** 3;
  }
  const scale = Math.cbrt((PUSH * (mass * mass - squares)) / pull);
  for (let k = 0; k < places.length; k++) places[k] *= scale;
}

/**
 * Turns a layout on the plane so that it stands straight. A lattice shows in its links: four times their angles point one way. They come
 * to lie along the axes. Anything else is turned to be wider than high.
 */
function turnUpright({ count, start, ends }: Graph, places: Float64Array) {
  let across = 0;
  let along = 0;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < count; i++) {
    mx += places[i * 3] / count;
    my += places[i * 3 + 1] / count;
    for (let k = start[i]; k < start[i + 1]; k++) {
      const angle = 4 * Math.atan2(places[ends[k] * 3 + 1] - places[i * 3 + 1], places[ends[k] * 3] - places[i * 3]);
      along += Math.cos(angle) / ends.length;
      across += Math.sin(angle) / ends.length;
    }
  }
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (let i = 0; i < count; i++) {
    const x = places[i * 3] - mx;
    const y = places[i * 3 + 1] - my;
    xx += x * x;
    xy += x * y;
    yy += y * y;
  }
  const widest = Math.atan2(2 * xy, xx - yy) / 2;
  let turn = widest;
  if (Math.hypot(along, across) > LATTICE) {
    turn = Math.atan2(across, along) / 4;
    turn += Math.round((widest - turn) / (Math.PI / 2)) * (Math.PI / 2);
  }
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  for (let k = 0; k < places.length; k += 3) {
    const x = places[k];
    places[k] = x * cos + places[k + 1] * sin;
    places[k + 1] = places[k + 1] * cos - x * sin;
  }
}

function meanLink({ count, start, ends }: Graph, places: Float64Array) {
  let links = 0;
  for (let i = 0; i < count; i++) {
    for (let k = start[i]; k < start[i + 1]; k++) links += linkLength(places, i, ends[k]);
  }
  return links / ends.length;
}