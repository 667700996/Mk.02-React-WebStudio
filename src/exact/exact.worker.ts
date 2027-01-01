/**
 * # A thread that draws
 *
 * Several of them share a picture. Between two slices of work each looks for new orders, so all of them turn to another formula or
 * another window as soon as the pixel at hand is done. That mostly takes milliseconds.
 */

import { createSession, type Order } from './session.ts';

/** Milliseconds of work between two looks for orders. */
const SLICE = 12;

const session = createSession((news) => self.postMessage(news), () => performance.now());
let isAwake = false;
/** A message to itself comes after those that wait already, and without the pause that a timer has. */
const { port1, port2 } = new MessageChannel();
port1.onmessage = () => {
  isAwake = session.work(SLICE);
  if (isAwake) port2.postMessage(null);
};

self.onmessage = ({ data }: MessageEvent<Order>) => {
  session.take(data);
  if (isAwake) return;
  isAwake = true;
  port2.postMessage(null);
};
