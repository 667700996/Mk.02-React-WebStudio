/**
 * # Why is it that?
 *
 * Dynamic slicing: from one value of a finished run, walk the trace backwards and keep only what
 * had a part in it. The walk follows components, not variables: the `x` of a vector built from
 * two others leads back to one of them. Conditions count too, through the `if` that let a
 * statement run and through the joins that follow one that did not.
 *
 * The promise is testable: change anything outside the slice and the value cannot change.
 */

import type { Trace } from './interpret.ts';
import type { Fragment, Shader } from './ir.ts';

const all = (size: number) => (1 << size) - 1;

/**
 * For each event, a bit per component that contributed to `target`; zero for the ones that did
 * not. Events are stored in the order they happened, so one backward pass visits every event
 * after all of its consumers.
 */
export function slice(trace: Trace<Shader | Fragment>, target: number, components = all(trace.values[target].length)): Uint16Array {
  const { nodes, values, inputs, control } = trace;
  const needed = new Uint16Array(nodes.length);
  needed[target] = components;

  for (let event = target; event >= 0; event--) {
    const mask = needed[event];
    if (!mask) continue;
    if (control[event] >= 0) needed[control[event]] = 1;
    const from = inputs[event];
    if (!from.length) continue;
    const node = nodes[event];

    switch (node.op) {
      case 'swizzle':
        node.indices.forEach((component, i) => {
          if (mask & (1 << i)) needed[from[0]] |= 1 << component;
        });
        break;
      case 'construct': {
        let offset = 0;
        for (const part of from) {
          const { length } = values[part];
          needed[part] |= (mask >> offset) & all(length);
          offset += length;
        }
        break;
      }
      case 'builtin':
        for (const arg of from) needed[arg] |= node.name === 'dot' || node.name === 'length' || node.name === 'any' ? all(values[arg].length) : mask;
        break;
      case 'set': {
        const { indices } = node;
        if (!indices) {
          needed[from[0]] |= mask;
          break;
        }
        // A partial write: the components it named came from the value, the rest from before.
        let rest = mask;
        indices.forEach((component, i) => {
          if (mask & (1 << component)) needed[from[0]] |= 1 << i;
          rest &= ~(1 << component);
        });
        if (rest && from.length > 1) needed[from[1]] |= rest;
        break;
      }
      case 'store':
        needed[from[0]] |= mask;
        needed[from[1]] |= 1;
        break;
      case 'texel':
        needed[from[0]] |= all(2);
        break;
      case 'library':
        // A number may stand for a whole vector.
        for (const arg of from) needed[arg] |= node.each && values[arg].length > 1 ? mask : all(values[arg].length);
        break;
      case 'select':
        needed[from[0]] |= mask;
        break;
      case 'loop':
        needed[from[0]] = 1;
        needed[from[1]] = 1;
        break;
      case 'element':
      case 'if':
        needed[from[0]] |= 1;
        break;
      default:
        for (const input of from) needed[input] |= mask;
    }
  }
  return needed;
}
