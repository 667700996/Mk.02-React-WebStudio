/**
 * # Which way to draw next
 *
 * A canvas gives out one kind of context for its whole life, and not every thread has a GPU to offer.
 * So the field is started, and if that ends badly, started again on a fresh canvas in another way. The
 * order is decided here, apart from the page, where it can be tested.
 *
 * No attempt is ever made twice: a worker comes before the main thread, WebGPU before WebGL2, and the
 * field without a GPU after both.
 */

import type { FieldApi } from './backend.ts';
import type { FieldThread } from './protocol.ts';

/** `prefer` as in `createRenderer`: without it both APIs are tried in turn. */
export type Attempt = { thread: FieldThread; prefer?: FieldApi };

/** What a device and the address of the page allow. */
export type Circumstances = { gpu: boolean; transfer: boolean; mainThread: boolean; prefer?: FieldApi };

/** Always in a worker, where its work holds up nobody. */
const withoutGpu = (transfer: boolean): Attempt | null => (transfer ? { thread: 'worker', prefer: 'wasm' } : null);

export function firstAttempt({ gpu, transfer, mainThread, prefer }: Circumstances): Attempt | null {
  if (!gpu || prefer === 'wasm') return withoutGpu(transfer);
  return { thread: transfer && !mainThread ? 'worker' : 'main', prefer };
}

/**
 * What to try after `attempt`. `failed` is the API that was running and is gone for good, or null if none
 * ever started. Null means that the page does without the field.
 */
export function nextAttempt(attempt: Attempt, failed: FieldApi | null, transfer: boolean): Attempt | null {
  if (attempt.prefer === 'wasm') return null;
  if (failed === 'webgpu') return { ...attempt, prefer: 'webgl2' };
  // Some engines have OffscreenCanvas but give a worker no GPU context.
  if (!failed && attempt.thread === 'worker') return { ...attempt, thread: 'main' };
  return withoutGpu(transfer);
}
