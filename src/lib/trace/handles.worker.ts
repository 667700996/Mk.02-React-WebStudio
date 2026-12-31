/** The puller, in a thread of its own. */

import { createPuller, type Order } from './puller.ts';

const obey = createPuller((message) => self.postMessage(message));
self.onmessage = ({ data }: MessageEvent<Order>) => obey(data);
