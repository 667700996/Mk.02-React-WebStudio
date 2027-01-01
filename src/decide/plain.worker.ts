/**
 * # The other runner
 *
 * The plain search in a thread of its own, so that neither of the two waits for the other. It stops when the page stops, and gives up
 * after half a minute, because it might need longer than there has been a universe.
 */

import { questionFor, type Ask } from './asks.ts';
import { createPlainSearch, type PlainState } from './plain.ts';

/** Milliseconds between two reports, and until it gives up. */
const REPORT = 200;
const PATIENCE = 30_000;

export type PlainOrder = { kind: 'ask'; ask: Ask } | { kind: 'pause'; paused: boolean };
export type PlainNews = PlainState & { seconds: number; stopped: boolean };

let go: ((more: number) => PlainState) | null = null;
let paused = false;
let spent = 0;
let timer = 0;

function run() {
  if (!go || paused) return;
  const began = performance.now();
  let state: PlainState;
  do state = go(200);
  while (state.verdict === 'unknown' && performance.now() - began < REPORT);
  spent += performance.now() - began;
  const stopped = state.verdict === 'unknown' && spent > PATIENCE;
  self.postMessage({ ...state, seconds: spent / 1000, stopped } satisfies PlainNews);
  if (state.verdict === 'unknown' && !stopped) timer = self.setTimeout(run, 0);
  else go = null;
}

self.onmessage = ({ data }: MessageEvent<PlainOrder>) => {
  self.clearTimeout(timer);
  if (data.kind === 'ask') go = createPlainSearch(questionFor(data.ask).formula);
  else ({ paused } = data);
  run();
};
