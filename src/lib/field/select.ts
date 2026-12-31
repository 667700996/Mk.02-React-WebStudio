/**
 * # Backend selection
 *
 * WebGPU first, WebGL2 second. The order matters because a canvas accepts
 * exactly one kind of context for its whole life: the WebGPU path takes the context only after
 * it holds a device, so a refusal anywhere along the way leaves the canvas free for WebGL2.
 *
 * The stand-in for a GPU is never the answer to a refusal here: this thread may have none to offer
 * and another one may. The page asks for it once every thread has been tried.
 */

import type { FieldApi, FieldRenderer } from './backend.ts';
import { createWebGLRenderer } from './renderer.ts';
import { createWebGPURenderer } from './webgpu.ts';

export async function createRenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  capacity: number,
  prefer?: FieldApi,
): Promise<FieldRenderer | null> {
  if (prefer === 'wasm') return (await import('./software.ts')).createSoftwareRenderer(canvas, capacity);
  if (prefer !== 'webgl2') {
    const gpu = await createWebGPURenderer(canvas, capacity).catch(() => null);
    if (gpu) return gpu;
  }
  return createWebGLRenderer(canvas, capacity);
}
