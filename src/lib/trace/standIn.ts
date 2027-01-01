/**
 * # In place of a GPU
 *
 * Where there is no GPU, or it has given up, the drawing shaders run in WebAssembly beside the twin (see `software.ts`), and a plain canvas
 * takes their picture. The same pipeline lays down the frames that were kept once more, when a field that stands still has to change its
 * ink. A GPU is then given the result.
 */

import type { FieldTheme } from '../field/protocol.ts';
import type { PixelWindow } from '../field/read.ts';
import type { Look, Pipeline } from '../field/software.ts';
import type { DrawnFrame } from './picture.ts';

/** Fetched only when it is needed. */
export const openPipeline = async (particles: number) => (await import('../field/software.ts')).createPipeline(particles);

/** Draws frames again from a blank canvas, in other colours, which they keep. */
export function redraw(pipeline: Pipeline, frames: readonly DrawnFrame[], count: number, colors: FieldTheme) {
  pipeline.resize(frames[0].width, frames[0].height);
  frames.forEach((kept, i) => {
    kept.colors = colors;
    pipeline.state.set(kept.state);
    pipeline.draw(count, kept, i < frames.length - 1);
  });
}

export function createStandIn(canvas: HTMLCanvasElement, pipeline: Pipeline) {
  const context = canvas.getContext('2d')!;
  const show = () => context.putImageData(new ImageData(pipeline.shown, context.canvas.width, context.canvas.height), 0, 0);
  context.canvas.addEventListener('contextrestored', show); // Lost with a GPU, even though none was asked for.
  return {
    pipeline,
    show,
    resize(width: number, height: number) {
      const { canvas } = context;
      [canvas.width, canvas.height] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
      pipeline.resize(canvas.width, canvas.height);
    },
    paint(state: Float32Array, count: number, look: Look) {
      pipeline.state.set(state);
      pipeline.draw(count, look);
      show();
    },
    /** A window of the picture, as a copy. */
    cut({ x, y, width, height }: PixelWindow) {
      const pixels = new Uint8Array(width * height * 4);
      for (let row = 0; row < height; row++) {
        const from = ((y + row) * context.canvas.width + x) * 4;
        pixels.set(pipeline.picture.subarray(from, from + width * 4), row * width * 4);
      }
      return pixels;
    },
  };
}
