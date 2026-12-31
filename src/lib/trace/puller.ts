/**
 * # The puller
 *
 * Finding what moves an edge takes thousands of runs of the shader, and following the hand some fifty for
 * each step. So it is done in a thread of its own, which also keeps what is held: that holds functions,
 * and those cannot be sent. Here is what it is asked, and what it answers.
 */

import type { Moment } from '../shader/fragment.ts';
import type { Place } from './edges.ts';
import { compareHandles, findMovers, pull, takeHold, type Grip, type Handle, type Pulled } from './handles.ts';

export type Order =
  | { kind: 'take'; nth: number; source: string; moment: Moment; colours: Float32Array; place: Place; reach: number }
  /** Asks for the numbers once more, after the text has changed. */
  | { kind: 'again'; nth: number; text: string }
  | { kind: 'pull'; nth: number; text: string; handle: Pick<Handle, 'index' | 'speed'>; to: Place; slack: number };
export type Reply = { nth: number } & (
  | { kind: 'taken'; grip: Pick<Grip, 'place' | 'across' | 'sharp'> | null }
  | { kind: 'handles'; handles: Handle[] }
  | { kind: 'pulled'; pulled: Pulled }
);

export function createPuller(reply: (message: Reply) => void) {
  let grip: Grip | null = null;
  return (order: Order) => {
    const { nth } = order;
    if (order.kind === 'take') {
      const { source, moment, colours, place, reach } = order;
      grip = takeHold(source, moment, colours, place, reach);
      reply({ nth, kind: 'taken', grip: grip && { place: grip.place, across: grip.across, sharp: grip.sharp } });
      if (grip) reply({ nth, kind: 'handles', handles: compareHandles(grip, source, findMovers(grip, source), colours) });
    } else if (grip && order.kind === 'again') {
      reply({ nth, kind: 'handles', handles: findMovers(grip, order.text) });
    } else if (grip && order.kind === 'pull') {
      const pulled = pull(grip, order.text, order.handle, order.to, order.slack);
      grip = { ...grip, place: pulled.place, across: pulled.across };
      reply({ nth, kind: 'pulled', pulled });
    }
  };
}
