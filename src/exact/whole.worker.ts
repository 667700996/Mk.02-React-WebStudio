/**
 * # A thread for the whole plane
 *
 * It gets one formula and answers once. How long that takes cannot be told in advance, so it has a thread to itself, and whoever has
 * waited long enough ends it.
 */

import { TooHard } from './curve/factor.ts';
import { findingOf, type Finding } from './curve/tell.ts';

export type Whole = { finding: Finding; milliseconds: number } | { kind: 'hard' };

self.onmessage = ({ data }: MessageEvent<string>) => {
  const began = performance.now();
  try {
    const finding = findingOf(data);
    self.postMessage({ finding, milliseconds: performance.now() - began } satisfies Whole);
  } catch (error) {
    if (!(error instanceof TooHard)) throw error;
    self.postMessage({ kind: 'hard' } satisfies Whole);
  }
};
