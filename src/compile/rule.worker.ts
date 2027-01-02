/**
 * # The thread that tries a rule
 *
 * A rule may take long for one of the types, and the function should not have to wait for that.
 */

import { tryRule } from './inquiry.ts';

self.onmessage = ({ data: text }: MessageEvent<string>) => {
  for (const news of tryRule(text)) self.postMessage(news);
};
