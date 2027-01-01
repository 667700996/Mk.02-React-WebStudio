/**
 * # The puller
 *
 * Finding what moves an edge takes thousands of runs of the shader, and following the hand some fifty for each step. So it is done in a
 * thread of its own, which also keeps what is held: that holds functions, and those cannot be sent. Here is what it is asked, and what it
 * answers.
 */

import type { Moment } from '../shader/fragment.ts';
import type { Place } from './edges.ts';
import { compareHandles, findMovers, pull, takeHold, type Grip, type Handle, type Pulled } from './handles.ts';

export type Order =
  | { kind: 'take'; nth: number; source: string; moment: Moment; colours: Float32Array; place: Place; reach: number }
  /** Asks for the numbers once more, after the text has changed. */
  | { kind: 'again'; nth: number; text: string }
  /** `free`: nobody has chosen this number, so another may take its place. */
  | { kind: 'pull'; nth: number; text: string; handle: Pick<Handle, 'index' | 'speed'>; free: boolean; to: Place; slack: number };
export type Reply = { nth: number } & (
  | { kind: 'taken'; grip: Pick<Grip, 'place' | 'across' | 'sharp'> | null }
  | { kind: 'handles'; handles: Handle[] }
  /** `index`: of the number that was turned. */
  | { kind: 'pulled'; pulled: Pulled; index: number }
);

export function createPuller(reply: (message: Reply) => void) {
  let grip: Grip | null = null;
  /** As it was when it was taken hold of, and what moved it then. */
  let first: { grip: Grip; handles: Handle[] } | null = null;

  /**
   * Turns the number as far as it goes. The best one need not go all the way: pulled inwards, the width of a ring ends at nought, and
   * then it is the radius that was meant. So another that does arrive begins anew from the first text.
   */
  function follow(held: Grip, { text, handle, free, to, slack }: Extract<Order, { kind: 'pull' }>) {
    const pulled = pull(held, text, handle, to, slack);
    if (pulled.arrived || !free || !first) return { pulled, index: handle.index };
    for (const other of first.handles) {
      const instead = other.index !== handle.index && pull(first.grip, first.grip.source, other, to, slack);
      if (instead && instead.arrived) return { pulled: instead, index: other.index };
    }
    return { pulled, index: handle.index };
  }

  return (order: Order) => {
    const { nth } = order;
    if (order.kind === 'take') {
      const { source, moment, colours, place, reach } = order;
      grip = takeHold(source, moment, colours, place, reach);
      reply({ nth, kind: 'taken', grip: grip && { place: grip.place, across: grip.across, sharp: grip.sharp } });
      first = grip && { grip, handles: compareHandles(grip, source, findMovers(grip, source), colours) };
      if (first) reply({ nth, kind: 'handles', handles: first.handles });
    } else if (grip && order.kind === 'again') {
      reply({ nth, kind: 'handles', handles: findMovers(grip, order.text) });
    } else if (grip && order.kind === 'pull') {
      const { pulled, index } = follow(grip, order);
      grip = { ...grip, place: pulled.place, across: pulled.across };
      reply({ nth, kind: 'pulled', pulled, index });
    }
  };
}
