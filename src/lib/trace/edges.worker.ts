/**
 * # The courtroom
 *
 * A trial runs a shader some twenty to seventy times, and nobody knows how long one run takes. So
 * edges are tried in a thread of their own, which compiles the text once more: what the compiler
 * makes of it holds functions, and those cannot be sent.
 */

import { compileFragment, type Moment } from '../shader/fragment.ts';
import type { Fragment } from '../shader/ir.ts';
import { tryEdge, type Pair } from './edges.ts';

let fragment: Fragment | null = null;

self.onmessage = ({ data: { source, moment, pair } }: MessageEvent<{ source: string; moment: Moment; pair: Pair }>) => {
  if (fragment?.source !== source) fragment = compileFragment(source);
  self.postMessage(tryEdge(fragment, moment, pair));
};
