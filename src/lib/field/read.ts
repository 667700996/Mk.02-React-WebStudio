/**
 * Copies the field's particles, and a window of its picture, back from the GPU. Apart from the
 * renderers, because the home page never does this and should not download it.
 */

import type { FieldRenderer } from './backend.ts';

/** A rectangle of the picture in device pixels, from its top left corner, y down. */
export type PixelWindow = { x: number; y: number; width: number; height: number };

/** The GPU's memory after frame number `frame`. */
export type FieldReading = {
  frame: number;
  /** The particles drawn, four floats each. */
  state: Float32Array;
  /** The window asked for: red, green, blue, alpha, row by row from the top. */
  pixels: Uint8Array | null;
};

/** WebGPU copies textures into buffers in rows of a multiple of this many bytes. */
const ROW = 256;

/** Null when the context is lost, or goes while the copy is under way. */
export async function readField(renderer: FieldRenderer, window: PixelWindow | null = null): Promise<FieldReading | null> {
  const source = renderer.contents();
  if (!source) return null;
  const { frame } = source;
  const size = renderer.count * 16;

  if ('device' in source) {
    const { device, buffer, trail } = source;
    const target = (bytes: number) => device.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const copy = target(size);
    const row = window ? Math.ceil((window.width * 4) / ROW) * ROW : 0;
    const picture = window && target(row * window.height);
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(buffer, 0, copy, 0, size);
    if (picture) {
      encoder.copyTextureToBuffer({ texture: trail, origin: [window.x, window.y] }, { buffer: picture, bytesPerRow: row }, [window.width, window.height]);
    }
    device.queue.submit([encoder.finish()]);
    try {
      await Promise.all([copy.mapAsync(GPUMapMode.READ), picture?.mapAsync(GPUMapMode.READ)]);
      const state = new Float32Array(copy.getMappedRange().slice(0));
      if (!picture) return { frame, state, pixels: null };
      const bytes = new Uint8Array(picture.getMappedRange());
      const blueFirst = trail.format.startsWith('bgra');
      const pixels = new Uint8Array(window.width * window.height * 4);
      for (let y = 0; y < window.height; y++) {
        for (let k = 0; k < window.width * 4; k++) pixels[y * window.width * 4 + k] = bytes[y * row + (blueFirst && k % 4 !== 3 ? k + 2 - 2 * (k % 4) : k)];
      }
      return { frame, state, pixels };
    } catch {
      return null;
    } finally {
      copy.destroy();
      picture?.destroy();
    }
  }

  // Reading memory the GPU is still writing would stall this thread until it finished. So the
  // GPU copies it aside first, and the copy is fetched once a fence says that it is there.
  const { gl, buffer, trail } = source;
  const copy = gl.createBuffer();
  gl.bindBuffer(gl.COPY_READ_BUFFER, buffer);
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, copy);
  gl.bufferData(gl.COPY_WRITE_BUFFER, size, gl.STREAM_READ);
  gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, size);
  gl.bindBuffer(gl.COPY_READ_BUFFER, null);
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
  const picture = window && gl.createBuffer();
  if (picture) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, trail);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, picture);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, window.width * window.height * 4, gl.STREAM_READ);
    // OpenGL counts rows from the bottom.
    gl.readPixels(window.x, renderer.resolution[1] - window.y - window.height, window.width, window.height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  while (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  // Lost meanwhile, disposed of, or lost and already back: the copy went with the old context.
  if (!gl.isSync(fence)) return null;
  const fetch = <T extends Float32Array | Uint8Array>(from: WebGLBuffer, into: T): T => {
    gl.bindBuffer(gl.COPY_READ_BUFFER, from);
    gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, into);
    gl.bindBuffer(gl.COPY_READ_BUFFER, null);
    gl.deleteBuffer(from);
    return into;
  };
  const state = fetch(copy, new Float32Array(size / 4));
  let pixels: Uint8Array | null = null;
  if (picture) {
    const upward = fetch(picture, new Uint8Array(window.width * window.height * 4));
    pixels = new Uint8Array(upward.length);
    const row = window.width * 4;
    for (let y = 0; y < window.height; y++) pixels.set(upward.subarray((window.height - 1 - y) * row, (window.height - y) * row), y * row);
  }
  gl.deleteSync(fence);
  return { frame, state, pixels };
}
