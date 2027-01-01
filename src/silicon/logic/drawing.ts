/**
 * # Where the gates stand
 *
 * Signals flow from left to right, so every gate stands to the right of all that feed it. The columns come from the same layout that
 * draws graphs elsewhere on this site. Between two ticks a register takes over what a gate at the far end came to, and that is where the
 * picture of one tick is tied to the next.
 */

import { layered } from '../../ground/layout/layered.ts';
import { feedsOf, latchesOf, type Circuit } from './circuit.ts';

export type Drawing = {
  /** The nodes that are drawn. What is always true is no gate, and feeds none. */
  nodes: Int32Array;
  /** Their places, two numbers each, about the middle. The picture is two units high at most, and `wide` across. */
  places: Float32Array;
  wide: number;
  /** Pairs of places in `nodes`: within a tick, from feed to gate, and from one tick to the next. */
  wires: Int32Array;
  crossings: Int32Array;
};

/** Twice as wide as high looks well on a screen. A picture that comes out longer or flatter than this is stretched to it. */
const SHAPE = 2;

export function drawingOf(circuit: Circuit): Drawing {
  const { nodes } = circuit;
  const drawn = Int32Array.from({ length: nodes.count - 1 }, (_, i) => i + 1);
  const pairs = Int32Array.from(Array.from(drawn, (node, i) => feedsOf(nodes, node).flatMap((wire) => [(wire >> 1) - 1, i])).flat());
  const crossings = Int32Array.from(latchesOf(circuit).filter(({ next }) => next > 1).flatMap(({ node, next }) => [(next >> 1) - 1, node - 1]));
  const { x, y, width, height } = layered(drawn.length, pairs, { sizes: new Float32Array(2 * drawn.length).fill(1), gap: 1, rowGap: 2 });
  const places = Float32Array.from({ length: 2 * drawn.length }, (_, i) => (i % 2 ? 1 - (2 * x[i >> 1]) / width : SHAPE * ((2 * y[i >> 1]) / height - 1)));
  return { nodes: drawn, places, wide: 2 * SHAPE, wires: pairs, crossings };
}
