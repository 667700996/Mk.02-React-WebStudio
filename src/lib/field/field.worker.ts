/**
 * # Field worker
 *
 * The entire simulation and render loop, off the main thread. The page transfers control of
 * its canvas here once; from then on, scrolling, typing and hydration on the main thread
 * cannot cost the field a frame — and the field cannot cost the page an interaction.
 */

import { runField, type FieldController } from './loop.ts';
import type { FromField, ToField } from './protocol.ts';

const post = (message: FromField) => self.postMessage(message);
let controller: FieldController | null = null;

self.onmessage = (event: MessageEvent<ToField>) => {
  const message = event.data;
  if (message.type === 'init') {
    const { canvas, ...init } = message;
    controller = runField(canvas, init, post, 'worker');
    return;
  }
  controller?.handle(message);
  if (message.type === 'dispose') {
    controller = null;
    self.close();
  }
};
