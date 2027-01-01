/**
 * # The thread that looks for mistakes
 *
 * Reads a text and settles its claims, and tells each finding as soon as it is there. A new text gets a thread of its own, and the old
 * one is stopped in the middle of its work. So no text, however long it takes, holds the page up.
 */

import { inquire } from './inquiry.ts';

self.onmessage = ({ data: text }: MessageEvent<string>) => {
  for (const news of inquire(text, () => performance.now())) self.postMessage(news);
};
