/**
 * # Side by side
 *
 * The parts of a graph that nothing connects are laid out alone, then set next to each other. Boxes would waste the room around a round
 * part, so each part is reduced to the squares of a grid that its nodes and links touch, with one square of air around them. The largest
 * part comes first. Each of the others tries the places of a widening circle around the middle, and stays at the first where all its
 * squares are free.
 */

import { mulberry32 } from '../../lib/property.ts';
import type { Graph } from './graph.ts';

export type Piece = {
  graph: Graph;
  /** The number of each node in the whole graph. */
  nodes: Int32Array;
  /** Three coordinates for each seat, and the seat of each node: nodes that are still folded together share one. */
  places: Float64Array;
  seat: Int32Array;
};

/** The grid divides the longest side of the largest piece into so many squares at most. */
const FINEST = 256;
/** The radius of the cloud around a seat, against the links that leave it. */
const CLOUD = 0.45;
/** No square lies further from the middle than this on any axis. */
const REACH = 2 ** 16;
const keyOf = (x: number, y: number, z: number) => (x * 2 * REACH + y) * 2 * REACH + z;

/** Every node of every piece in one picture, with the middle of its box at 0 and the median link 1 long. */
export function pack(count: number, pieces: readonly Piece[], dimensions: 2 | 3): Float32Array {
  const all = new Float64Array(count * dimensions);
  const drawn = pieces.map((piece) => toUnit(piece, dimensions));
  const longest = drawn.reduce((side, points) => points.reduce((far, at) => Math.max(far, 2 * Math.abs(at)), side), 0);
  const square = Math.max(1, longest / FINEST);
  const layers = dimensions === 3 ? [-1, 0, 1] : [0];
  const around = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => layers.map((z) => keyOf(x, y, z))));
  const circle = widening(dimensions);
  const taken = new Set<number>();
  const searched = new Map<string, number>();
  pieces.forEach((piece, p) => {
    const points = drawn[p];
    let shift = [0, 0, 0];
    if (pieces.length > 1) {
      const squares = squaresOf(piece.graph, points, square);
      // What was taken stays taken, so a piece goes on searching where the last one of its shape found room.
      const shape = squares.join();
      let at = searched.get(shape) ?? 0;
      let key = keyOf(...circle(at));
      while (squares.some((own) => taken.has(own + key))) key = keyOf(...circle(++at));
      searched.set(shape, at);
      shift = circle(at);
      for (const own of squares) for (const near of around) taken.add(own + key + near);
    }
    piece.nodes.forEach((node, i) => {
      for (let axis = 0; axis < dimensions; axis++) all[node * dimensions + axis] = points[i * 3 + axis] + shift[axis] * square;
    });
  });
  centre(all, dimensions);
  return Float32Array.from(all);
}

/** The places of a piece's nodes around 0, on the scale where the median of its links is 1. */
function toUnit({ graph, nodes, places, seat }: Piece, dimensions: 2 | 3): Float64Array {
  const points = new Float64Array(graph.count * 3);
  seat.forEach((at, i) => points.set(places.subarray(at * 3, at * 3 + 3), i * 3));
  if (places.length < points.length) scatter(graph, nodes, points, seat, dimensions);
  centre(points, 3);
  const lengths = new Float64Array(graph.ends.length >> 1);
  let links = 0;
  eachLink(graph, (i, j) => {
    const length = linkLength(points, i, j);
    if (length > 0) lengths[links++] = length;
  });
  if (links === 0) return points;
  const median = lengths.subarray(0, links).sort()[links >> 1];
  return points.map((at) => at / median);
}

/**
 * Nodes that are still folded together would hide each other. Each one stands off its seat in a direction of its own, by less than half
 * the length of the links there, so that every seat is a small cloud.
 */
function scatter(graph: Graph, nodes: Int32Array, points: Float64Array, seat: Int32Array, dimensions: 2 | 3) {
  const lengths = new Float64Array(graph.count);
  const links = new Int32Array(graph.count);
  eachLink(graph, (i, j) => {
    if (seat[i] === seat[j]) return;
    const length = linkLength(points, i, j);
    for (const at of [seat[i], seat[j]]) {
      lengths[at] += length;
      links[at]++;
    }
  });
  nodes.forEach((node, i) => {
    const random = mulberry32(node);
    const height = dimensions === 3 ? 2 * random() - 1 : 0;
    const turn = 2 * Math.PI * random();
    const near = links[seat[i]] > 0 ? lengths[seat[i]] / links[seat[i]] : 1;
    const off = CLOUD * near * random() ** (1 / dimensions);
    points[i * 3] += off * Math.sqrt(1 - height * height) * Math.cos(turn);
    points[i * 3 + 1] += off * Math.sqrt(1 - height * height) * Math.sin(turn);
    points[i * 3 + 2] += off * height;
  });
}

function eachLink({ count, start, ends }: Graph, visit: (i: number, j: number) => void) {
  for (let i = 0; i < count; i++) {
    for (let k = start[i]; k < start[i + 1]; k++) if (ends[k] > i) visit(i, ends[k]);
  }
}

export function linkLength(places: Float64Array, i: number, j: number) {
  const dx = places[i * 3] - places[j * 3];
  const dy = places[i * 3 + 1] - places[j * 3 + 1];
  const dz = places[i * 3 + 2] - places[j * 3 + 2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function centre(points: Float64Array, dimensions: number) {
  for (let axis = 0; axis < dimensions; axis++) {
    let low = Infinity;
    let high = -Infinity;
    for (let k = axis; k < points.length; k += dimensions) {
      low = Math.min(low, points[k]);
      high = Math.max(high, points[k]);
    }
    for (let k = axis; k < points.length; k += dimensions) points[k] -= (low + high) / 2;
  }
}

/** The squares that nodes and links pass through. */
function squaresOf(graph: Graph, points: Float64Array, square: number): number[] {
  const squares = new Set<number>();
  const mark = (i: number, j: number, share: number) => {
    const [x, y, z] = [0, 1, 2].map((axis) => Math.round((points[i * 3 + axis] * (1 - share) + points[j * 3 + axis] * share) / square));
    squares.add(keyOf(x, y, z));
  };
  for (let i = 0; i < graph.count; i++) mark(i, i, 0);
  eachLink(graph, (i, j) => {
    const far = Math.max(...[0, 1, 2].map((axis) => Math.abs(points[i * 3 + axis] - points[j * 3 + axis])));
    const steps = Math.ceil((far * 2) / square);
    for (let step = 1; step < steps; step++) mark(i, j, step / steps);
  });
  return [...squares];
}

/** All whole offsets, the nearest first. */
function widening(dimensions: 2 | 3): (at: number) => [number, number, number] {
  let radius = 0;
  let offsets = new Int32Array(0);
  const widen = () => {
    radius = radius * 2 || 8;
    const depth = dimensions === 3 ? radius : 0;
    // Sorted by counting, which keeps those already given out where they were.
    const place = new Int32Array(radius * radius + 2);
    const each = (visit: (square: number, x: number, y: number, z: number) => void) => {
      for (let x = -radius; x <= radius; x++) {
        for (let y = -radius; y <= radius; y++) {
          for (let z = -depth; z <= depth; z++) {
            const square = x * x + y * y + z * z;
            if (square <= radius * radius) visit(square, x, y, z);
          }
        }
      }
    };
    each((square) => place[square + 1]++);
    for (let i = 1; i < place.length; i++) place[i] += place[i - 1];
    offsets = new Int32Array(place[place.length - 1] * 3);
    each((square, x, y, z) => offsets.set([x, y, z], place[square]++ * 3));
  };
  return (at) => {
    while (at * 3 >= offsets.length) widen();
    return [offsets[at * 3], offsets[at * 3 + 1], offsets[at * 3 + 2]];
  };
}