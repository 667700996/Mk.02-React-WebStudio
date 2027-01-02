/**
 * # Multiplying instead of dividing
 *
 * Nothing that a processor does with whole numbers takes longer than dividing. If it is known what by, a multiplication does as well: by
 * a number that is close to a power of two over the divisor, after which the lower part of the product is thrown away. After Granlund
 * and Montgomery, with the other rounding of Robison for those divisors for which theirs takes one bit too many.
 */

import { addNode, addNumber, blocksOf, copyOf, nodeAt, replace, widthAt, type Graph, type Node, type Op } from '../graph/graph.ts';
import type { Type } from '../language/syntax.ts';
import { dividesBy, dividesSigned } from '../proof/terms.ts';

const MOST = (1n << 32n) - 1n;

/** What to multiply by, whether that is added once more, and how many places to go down. */
export function multiplierFor(divisor: bigint): { by: bigint; more: bigint; places: bigint } {
  for (let places = 32n; ; places++) {
    const whole = 1n << places;
    const above = whole / divisor + 1n;
    if (above <= MOST && dividesBy(above, 0n, places, MOST) === divisor) return { by: above, more: 0n, places };
    const below = whole / divisor;
    if (below <= MOST && dividesBy(below, below, places, MOST) === divisor) return { by: below, more: below, places };
  }
}

/** The same for numbers with a sign, where one has to be added below zero. */
export function signedMultiplierFor(divisor: bigint): { by: bigint; places: bigint } {
  for (let places = 32n; ; places++) {
    const by = (1n << places) / divisor + 1n;
    if (dividesSigned(by, places) === divisor) return { by, places };
  }
}

const isPower = (value: bigint) => !(value & (value - 1n));

export function divideFaster(before: Graph): { graph: Graph; faster: Node[] } {
  const graph = copyOf(before);
  const faster: Node[] = [];
  const by = new Map<number, number>();
  for (const [, block] of blocksOf(graph)) {
    block.body = block.body.flatMap((id) => {
      const node = nodeAt(graph, id);
      const { op, type, inputs: [a, b] } = node;
      if (!['div', 'mod', 'sdiv', 'smod'].includes(op) || nodeAt(graph, b).op !== 'number') return [id];
      const divisor = nodeAt(graph, b).value;
      const width = widthAt(graph, id);
      const body: number[] = [];
      const number = (value: bigint, of: Type) => addNumber(graph, value, of, node.site);
      const make = (made: Op, of: Type, inputs: number[]) => {
        body.push(addNode(graph, { ...node, op: made, type: of, inputs, name: null }));
        return body[body.length - 1];
      };
      let quotient: number;
      if (op === 'div' || op === 'mod') {
        if (width !== 32 || divisor < 2n || isPower(divisor)) return [id];
        const { by: times, more, places } = multiplierFor(divisor);
        const product = make('mul', 'u64', [make('wide', 'u64', [a]), number(times, 'u64')]);
        quotient = make('low', type, [make('shr', 'u64', [more ? make('add', 'u64', [product, number(more, 'u64')]) : product, number(places, 'u64')])]);
      } else if (divisor < 2n || divisor >> BigInt(width - 1)) return [id];
      else if (!isPower(divisor)) {
        if (width !== 32) return [id];
        const { by: times, places } = signedMultiplierFor(divisor);
        const down = make('low', type, [make('sshr', 'i64', [make('mul', 'i64', [make('swide', 'i64', [a]), number(times, 'i64')]), number(places, 'i64')])]);
        // A shift rounds down, and this has to be rounded towards zero. The highest bit is one exactly below zero.
        quotient = make('add', type, [down, make('shr', type, [a, number(31n, type)])]);
      } else {
        // Here a little is added before the shift, and only below zero.
        const places = BigInt(divisor.toString(2).length - 1);
        const sign = make('sshr', type, [a, number(BigInt(width - 1), type)]);
        quotient = make('sshr', type, [make('add', type, [a, make('shr', type, [sign, number(BigInt(width) - places, type)])]), number(places, type)]);
      }
      const isRest = op === 'mod' || op === 'smod';
      const last = isRest ? make('sub', type, [a, make('mul', type, [quotient, b])]) : quotient;
      graph.nodes[last] = { ...nodeAt(graph, last), name: node.name };
      by.set(id, last);
      faster.push(node);
      return body;
    });
  }
  replace(graph, by);
  return { graph, faster };
}
