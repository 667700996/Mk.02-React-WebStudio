/**
 * # The thread beside the search
 *
 * Finds places for the gates first, so that there is something to see, and then tries the chip at random. After half a minute it gives
 * up, as most tests do.
 */

import type { SideNews } from './inquiry.ts';
import type { Circuit } from './logic/circuit.ts';
import { drawingOf } from './logic/drawing.ts';
import { createTries } from './prove/tries.ts';

/** Milliseconds between two reports, and until it gives up. */
const REPORT = 200;
const PATIENCE = 30_000;
/** More gates than this are not drawn. */
const MOST_DRAWN = 8_000;

const tell = (news: SideNews) => self.postMessage(news);

self.onmessage = ({ data: circuit }: MessageEvent<Circuit>) => {
  tell({ kind: 'drawing', drawing: circuit.nodes.count > MOST_DRAWN ? null : drawingOf(circuit) });
  if (!circuit.claims.some(({ mode }) => mode === 'always')) return;
  const { go } = createTries(circuit);
  let spent = 0;
  const run = () => {
    const began = performance.now();
    let state: ReturnType<typeof go>;
    do state = go(64);
    while (!state.broken && performance.now() - began < REPORT);
    spent += performance.now() - began;
    // If no run keeps to what is assumed there is nothing to try.
    const stopped = !state.broken && (spent > PATIENCE || !state.ticks);
    tell({ kind: 'tries', ...state, seconds: spent / 1000, stopped });
    if (!state.broken && !stopped) self.setTimeout(run, 0);
  };
  run();
};
