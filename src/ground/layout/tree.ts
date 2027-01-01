/**
 * # Far away is one place
 *
 * Every node pushes every other away, which is a sum over all pairs. Barnes and Hut replace a distant crowd by its centre of mass, and
 * the sum falls from n² terms to about n log n. The usual tree of cells with pointers is not built. The nodes are sorted along a Z-shaped
 * curve, so that every cell of the tree is a run of neighbours in one list, and the cells are written down in the order a walk would meet
 * them. Each knows where the walk goes on if it is taken as a whole. The walk is one loop without a stack.
 *
 * A plane is a space whose third coordinate is 0. A cell is measured by the diagonal of the box around its nodes, so with an angle below
 * 1 no node is ever pushed by a cell that contains it.
 */

/** A cell with no more nodes than this is not divided. */
const LEAF = 12;
/** Of a cell: the centre of mass, the mass, and the square of the diagonal. */
const CELL = 5;

export type Tree = {
  /** The nodes in the order of the curve, for walks that find their neighbours in the cache. */
  order: Int32Array;
  build(): void;
  /** Writes the push on the nodes order[from] up to order[to]: the sum of mass times direction over distance. */
  repel(from: number, to: number, angle: number, push: Float64Array): void;
};

/** A tree over `positions`, three numbers for each node, which may move between one build and the next. */
export function createTree(dimensions: 2 | 3, positions: Float64Array, masses: Float64Array): Tree {
  const count = masses.length;
  const bits = dimensions === 2 ? 16 : 10;
  const steps = 2 ** bits;
  const spread = dimensions === 2 ? spreadByOne : spreadByTwo;
  const keys = new Uint32Array(count);
  const order = new Int32Array(count);
  const spare = new Int32Array(count);
  const buckets = new Int32Array(257);
  /** Position and mass once more, in the order of the curve. */
  const sorted = new Float64Array(count * 4);
  const sortedKeys = new Uint32Array(count);
  // Each cell that is divided has two children or more, so there are fewer than two cells for each node.
  const cells = new Float64Array(2 * count * CELL);
  const skip = new Int32Array(2 * count);
  /** Where the nodes of an undivided cell begin, and -1 for the others. */
  const first = new Int32Array(2 * count);
  const last = new Int32Array(2 * count);
  let used = 0;

  function sortAlongCurve() {
    const low = [Infinity, Infinity, Infinity];
    let side = 0;
    for (let axis = 0; axis < 3; axis++) {
      let high = -Infinity;
      for (let k = axis; k < positions.length; k += 3) {
        if (positions[k] < low[axis]) low[axis] = positions[k];
        if (positions[k] > high) high = positions[k];
      }
      side = Math.max(side, high - low[axis]);
    }
    const scale = side > 0 ? (steps - 1) / side : 0;
    for (let i = 0, k = 0; i < count; i++, k += 3) {
      const x = spread((positions[k] - low[0]) * scale);
      const y = spread((positions[k + 1] - low[1]) * scale);
      const z = dimensions === 3 ? spread((positions[k + 2] - low[2]) * scale) : 0;
      keys[i] = x | (y << 1) | (z << 2);
      order[i] = i;
    }
    for (let shift = 0; shift < 32; shift += 8) {
      buckets.fill(0);
      for (let i = 0; i < count; i++) buckets[((keys[i] >>> shift) & 255) + 1]++;
      for (let b = 0; b < 255; b++) buckets[b + 1] += buckets[b];
      for (const i of order) spare[buckets[(keys[i] >>> shift) & 255]++] = i;
      order.set(spare);
    }
    for (let k = 0; k < count; k++) {
      const i = order[k];
      sortedKeys[k] = keys[i];
      sorted[k * 4] = positions[i * 3];
      sorted[k * 4 + 1] = positions[i * 3 + 1];
      sorted[k * 4 + 2] = positions[i * 3 + 2];
      sorted[k * 4 + 3] = masses[i];
    }
  }

  /** Writes the cell of the nodes from `from` up to `to`, and after it all the cells within. */
  function divide(from: number, to: number) {
    const cell = used++;
    const differing = sortedKeys[from] ^ sortedKeys[to - 1];
    if (to - from <= LEAF || differing === 0) {
      first[cell] = from;
      last[cell] = to;
    } else {
      first[cell] = -1;
      // The highest digit in which the keys differ. Cells with a single child are passed over this way.
      const digit = Math.floor((31 - Math.clz32(differing)) / dimensions) * dimensions;
      const mask = 2 ** dimensions - 1;
      for (let begin = from; begin < to;) {
        const child = (sortedKeys[begin] >>> digit) & mask;
        let end = begin + 1;
        while (end < to && ((sortedKeys[end] >>> digit) & mask) === child) end++;
        divide(begin, end);
        begin = end;
      }
    }
    skip[cell] = used;
    weigh(cell, from, to);
  }

  function weigh(cell: number, from: number, to: number) {
    let mass = 0;
    for (let k = from; k < to; k++) mass += sorted[k * 4 + 3];
    let diagonal = 0;
    for (let axis = 0; axis < dimensions; axis++) {
      let sum = 0;
      let low = Infinity;
      let high = -Infinity;
      for (let k = from * 4; k < to * 4; k += 4) {
        const at = sorted[k + axis];
        sum += at * sorted[k + 3];
        if (at < low) low = at;
        if (at > high) high = at;
      }
      cells[cell * CELL + axis] = sum / mass;
      diagonal += (high - low) ** 2;
    }
    cells[cell * CELL + 3] = mass;
    cells[cell * CELL + 4] = diagonal;
  }

  function repel(from: number, to: number, angle: number, push: Float64Array) {
    const opening = angle * angle;
    for (let k = from; k < to; k++) {
      const x = sorted[k * 4];
      const y = sorted[k * 4 + 1];
      const z = sorted[k * 4 + 2];
      let px = 0;
      let py = 0;
      let pz = 0;
      for (let cell = 0; cell < used;) {
        const c = cell * CELL;
        const dx = x - cells[c];
        const dy = y - cells[c + 1];
        const dz = z - cells[c + 2];
        const square = dx * dx + dy * dy + dz * dz;
        if (cells[c + 4] < opening * square) {
          const pull = cells[c + 3] / square;
          px += dx * pull;
          py += dy * pull;
          pz += dz * pull;
          cell = skip[cell];
          continue;
        }
        if (first[cell] >= 0) {
          for (let j = first[cell] * 4, end = last[cell] * 4; j < end; j += 4) {
            const ex = x - sorted[j];
            const ey = y - sorted[j + 1];
            const ez = z - sorted[j + 2];
            const near = ex * ex + ey * ey + ez * ez;
            if (near === 0) continue;
            const pull = sorted[j + 3] / near;
            px += ex * pull;
            py += ey * pull;
            pz += ez * pull;
          }
        }
        cell++;
      }
      const i = order[k] * 3;
      push[i] = px;
      push[i + 1] = py;
      push[i + 2] = pz;
    }
  }

  return {
    order,
    build() {
      used = 0;
      sortAlongCurve();
      if (count > 0) divide(0, count);
    },
    repel,
  };
}

/** Moves the bits of a 16-bit number apart, so that another fits between them. */
function spreadByOne(value: number): number {
  let bits = value & 0xffff;
  bits = (bits | (bits << 8)) & 0x00ff00ff;
  bits = (bits | (bits << 4)) & 0x0f0f0f0f;
  bits = (bits | (bits << 2)) & 0x33333333;
  return (bits | (bits << 1)) & 0x55555555;
}

/** The same for a 10-bit number and two others. */
function spreadByTwo(value: number): number {
  let bits = value & 0x3ff;
  bits = (bits | (bits << 16)) & 0x030000ff;
  bits = (bits | (bits << 8)) & 0x0300f00f;
  bits = (bits | (bits << 4)) & 0x030c30c3;
  return (bits | (bits << 2)) & 0x09249249;
}