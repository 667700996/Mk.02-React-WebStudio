/**
 * # Many of a kind
 *
 * Dots and links are kept alike: eight numbers each, in two textures of four. The first says where a thing is and how large, the second
 * how it looks and when it last flared. Textures rather than vertex buffers, because a link must read the places of two dots it names,
 * and a texture can be read anywhere. The arrays on this side stay the truth: a lost GPU is given everything again from them.
 */

import { createDirty } from './dirty.ts';

/** Things in one row of the textures. */
export const ROW = 1024;
/** Numbers of one thing in one texture. */
const EACH = 4;

/** One number for all, or one for each. */
export type Values = ArrayLike<number> | number;

export type Pool = {
  readonly capacity: number;
  /** How many of them are drawn, from the first. */
  count: number;
  /** Seconds after which a flare has fallen to a third, or exactly to 1 / e. */
  fade: number;
  /** Four numbers a thing, as the GPU reads them. Whoever writes here says so with `touch`. */
  readonly shape: Float32Array;
  /** Weight, hue, the second of the last flare and its strength. Whoever writes here says so with `touch`. */
  readonly look: Float32Array;
  touch(first: number, count: number): void;
  /** Lights a thing up at a time on the clock of `draw`, which may lie ahead: a whole wave can be written at once. */
  flare(index: number, stamp: number, strength: number): void;
};

type Column = readonly [array: 'shape' | 'look', offset: number, values: Values];

/** The half of a pool that only the stage sees. */
export type Kept = {
  pool: Pool;
  write(first: number, count: number, columns: readonly Column[]): void;
  build(): void;
  send(): void;
  bind(unit: number): void;
  drop(): void;
};

export function createPool(gl: WebGL2RenderingContext, capacity: number, fade: number): Kept {
  const rows = Math.max(1, Math.ceil(capacity / ROW));
  const [shape, look] = [0, 1].map(() => ({
    data: new Float32Array(rows * ROW * EACH),
    dirty: createDirty(capacity, ROW),
    texture: null as WebGLTexture | null,
  }));
  const halves = [shape, look];
  let sending = shape;
  const send = (row: number, count: number) =>
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, ROW, count, gl.RGBA, gl.FLOAT, sending.data, row * ROW * EACH);
  const pool: Pool = {
    capacity,
    count: 0,
    fade,
    shape: shape.data,
    look: look.data,
    touch(first, count) {
      for (const { dirty } of halves) dirty.mark(first, count);
    },
    flare(index, stamp, strength) {
      look.data[index * EACH + 2] = stamp;
      look.data[index * EACH + 3] = strength;
      look.dirty.mark(index, 1);
    },
  };
  return {
    pool,
    write(first, count, columns) {
      if (first < 0 || first + count > capacity) {
        throw new RangeError(`${count} places from ${first} on are more than the ${capacity} there are.`);
      }
      for (const [name, offset, values] of columns) {
        const { data, dirty } = name === 'shape' ? shape : look;
        const each = typeof values === 'number' ? null : values;
        for (let i = 0, at = first * EACH + offset; i < count; i++, at += EACH) data[at] = each ? each[i] : (values as number);
        dirty.mark(first, count);
      }
    },
    build() {
      for (const half of halves) {
        half.texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, half.texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROW, rows);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        half.dirty.mark(0, capacity);
      }
    },
    send() {
      gl.activeTexture(gl.TEXTURE0);
      for (sending of halves) {
        gl.bindTexture(gl.TEXTURE_2D, sending.texture);
        sending.dirty.drain(send);
      }
    },
    bind(unit) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, shape.texture);
      gl.activeTexture(gl.TEXTURE1 + unit);
      gl.bindTexture(gl.TEXTURE_2D, look.texture);
    },
    drop() {
      for (const { texture } of halves) gl.deleteTexture(texture);
    },
  };
}
