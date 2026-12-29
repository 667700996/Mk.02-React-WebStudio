/**
 * Copies the field's particles back from the GPU. Apart from the renderers, because the home page
 * never does this and should not download it.
 */

import type { FieldRenderer } from './backend.ts';

/** The first particles as the GPU held them after frame number `frame`: four floats each. */
export type FieldReading = { frame: number; state: Float32Array };

/** Null when the context is lost, or goes while the copy is under way. */
export async function readParticles(renderer: FieldRenderer): Promise<FieldReading | null> {
  const source = renderer.particles();
  if (!source) return null;
  const { frame } = source;
  const size = renderer.count * 16;

  if ('device' in source) {
    const { device, buffer } = source;
    const copy = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(buffer, 0, copy, 0, size);
    device.queue.submit([encoder.finish()]);
    try {
      await copy.mapAsync(GPUMapMode.READ);
      return { frame, state: new Float32Array(copy.getMappedRange().slice(0)) };
    } catch {
      return null;
    } finally {
      copy.destroy();
    }
  }

  // Reading a buffer the GPU is still writing would stall this thread until it finished. So the
  // GPU copies it aside first, and the copy is fetched once a fence says that it is there.
  const { gl, buffer } = source;
  const copy = gl.createBuffer();
  gl.bindBuffer(gl.COPY_READ_BUFFER, buffer);
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, copy);
  gl.bufferData(gl.COPY_WRITE_BUFFER, size, gl.STREAM_READ);
  gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, size);
  gl.bindBuffer(gl.COPY_READ_BUFFER, null);
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  while (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  // Lost meanwhile, disposed of, or lost and already back: the copy went with the old context.
  if (!gl.isSync(fence)) return null;
  const state = new Float32Array(size / 4);
  gl.bindBuffer(gl.COPY_READ_BUFFER, copy);
  gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, state);
  gl.bindBuffer(gl.COPY_READ_BUFFER, null);
  gl.deleteBuffer(copy);
  gl.deleteSync(fence);
  return { frame, state };
}
