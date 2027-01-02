/**
 * # The thread that optimises
 *
 * Takes a function and perhaps a rule, and tells of each step as soon as it is made, and again as soon as it is proven. A new text gets a
 * thread of its own, and the old one is stopped in the middle of its work.
 */

import { inquire } from './inquiry.ts';

self.onmessage = ({ data: [text, rule] }: MessageEvent<[string, string | null]>) => {
  for (const news of inquire(text, rule, () => performance.now())) self.postMessage(news);
};
