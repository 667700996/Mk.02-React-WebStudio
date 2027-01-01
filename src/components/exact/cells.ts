/**
 * # What is known of each pixel
 *
 * One byte for each: what was proven of it, whether the usual way is wrong there, and how large the square was that settled it. When the
 * window moves, the old bytes are carried over to where they now belong and stand in for what is not proven yet. So the eye never loses
 * its place, and the picture sharpens under it.
 *
 * Nothing here draws. Whoever does finds in `fresh` what has changed since the last time.
 */

import { placeIn } from '@/exact/plot/frames';
import type { Frame } from '@/exact/plot/machine';
import { ALL, NOTHING, OPEN } from '@/exact/plot/settle';

/** The parts of a byte: two bits for the verdict, two for what the usual way did, and the size as a power of two. */
export const VERDICT = 3;
export const WRONG = 2;
export const SIZE = 4;
/** Not proven for this window, but seen in the one before. */
export const STALE = 128;

/** Nothing is known here yet, not even from the window before. */
export const UNKNOWN = STALE | OPEN;
/** Pixels between two of the slanted lines that say so. */
export const HATCH = 8;

/** Where one window lies in another, in pixels, and how much larger it is. */
export type Shift = readonly [x: number, y: number, scale: number];
export type Cells = ReturnType<typeof createCells>;

export function createCells() {
  let frame: Frame | null = null;
  let [now, before, usual] = [new Uint8Array(0), new Uint8Array(0), new Uint8Array(0)];
  const counts: [nothing: number, part: number, all: number, open: number] = [0, 0, 0, 0];
  /** Rows that have changed, and whether the other two pictures have. */
  const fresh = { from: 0, to: 0, isBefore: false, isUsual: false };
  const renew = () => void Object.assign(fresh, { from: 0, to: frame?.height ?? 0, isBefore: true, isUsual: true });

  return {
    counts,
    fresh,
    renew,
    get frame() { return frame; },
    get now() { return now; },
    get before() { return before; },
    get usual() { return usual; },

    /** Goes to another window. If what was seen can be carried along, answers where the old window lies in it. */
    open(next: Frame, isSame: boolean): Shift | null {
      const old = frame;
      const { width, height } = next;
      frame = next;
      counts.fill(0);
      renew();
      const isAsLarge = old?.width === width && old.height === height;
      if (!isAsLarge) [now, before, usual] = [new Uint8Array(width * height), new Uint8Array(width * height), new Uint8Array(width * height)];
      const place = isAsLarge && isSame ? placeIn(old, next) : null;
      // Of a window that is no larger than a pixel here, nothing is left to be seen.
      if (!place || place.scale < 1 / Math.max(width, height)) {
        now.fill(UNKNOWN);
        before.fill(UNKNOWN);
        return null;
      }
      const { scale, x, y } = place;
      [now, before] = [before, now];
      // Each pixel takes over what stood in its middle.
      const columns = Int32Array.from({ length: width }, (_, u) => Math.floor((u + 0.5 - x) / scale));
      for (let v = 0; v < height; v++) {
        const row = Math.floor((v + 0.5 - y) / scale);
        if (row < 0 || row >= height) now.fill(UNKNOWN, v * width, (v + 1) * width);
        else for (let u = 0; u < width; u++) now[v * width + u] = STALE | (columns[u] >= 0 && columns[u] < width ? before[row * width + columns[u]] & VERDICT : OPEN);
      }
      return [x, y, scale];
    },
    /** Four numbers for each block: left, top, size and verdict. */
    put(blocks: Int32Array) {
      const { width, height } = frame!;
      for (let i = 0; i < blocks.length; i += 4) {
        const [x, y, size, verdict] = [blocks[i], blocks[i + 1], blocks[i + 2], blocks[i + 3]];
        const [right, bottom] = [Math.min(width, x + size), Math.min(height, y + size)];
        const cell = verdict | (Math.log2(size) << SIZE);
        for (let v = y; v < bottom; v++) now.fill(cell, v * width + x, v * width + right);
        counts[verdict] += (right - x) * (bottom - y);
        [fresh.from, fresh.to] = fresh.to > fresh.from ? [Math.min(fresh.from, y), Math.max(fresh.to, bottom)] : [y, bottom];
      }
    },
    verdicts: () => now.map((cell) => cell & VERDICT),
    /** Some rows as the usual way draws them. */
    putUsual(row: number, drawn: Uint8Array) {
      usual.set(drawn, row * frame!.width);
      fresh.isUsual = true;
    },
    mark(wrong: Uint8Array) {
      wrong.forEach((kind, at) => {
        if (kind) now[at] |= kind << WRONG;
      });
      [fresh.from, fresh.to] = [0, frame!.height];
    },
    /** The pixel nearest to a place through which something runs, within so many pixels, or else the one that is there. */
    nearest(x: number, y: number, reach: number): readonly [number, number] {
      const { width, height } = frame!;
      let best: readonly [number, number] = [Math.max(0, Math.min(width - 1, x)), Math.max(0, Math.min(height - 1, y))];
      let least = Infinity;
      for (let v = Math.max(0, y - reach); v <= Math.min(height - 1, y + reach); v++) {
        for (let u = Math.max(0, x - reach); u <= Math.min(width - 1, x + reach); u++) {
          const cell = now[v * width + u];
          const away = (u - x) ** 2 + (v - y) ** 2;
          if (away < least && !(cell & STALE) && (cell & VERDICT) !== NOTHING && (cell & VERDICT) !== ALL) [best, least] = [[u, v], away];
        }
      }
      return best;
    },
  };
}
