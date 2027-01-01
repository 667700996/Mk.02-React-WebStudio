/**
 * # The picture without light
 *
 * For a browser that has no WebGL2, or a computer that refuses it. Each byte becomes one colour, which the processor looks up. Nothing
 * glows and nothing glides, and every pixel says the same as it does in the other picture.
 */

import { HATCH, STALE, VERDICT, WRONG, type Cells } from '@/components/exact/cells';
import type { Painter, ViewName } from '@/components/exact/plotScene';
import { ALL, OPEN, PART } from '@/exact/plot/settle';
import type { Theme } from '@/ground/stage/light';

type Color = readonly [number, number, number];

export function createFlatPlot(canvas: HTMLCanvasElement, cells: Cells): Painter {
  const context = canvas.getContext('2d', { alpha: false });
  let theme: Theme | null = null;
  let view: ViewName = 'proven';
  let isNew = true;

  /** So much of one colour over the paper, as four bytes in one number. */
  function tint(color: Color, share: number): number {
    const [r, g, b] = theme!.paper.map((paper, i) => Math.round(255 * (paper + (color[i] - paper) * share)));
    return new Uint32Array(new Uint8Array([r, g, b, 255]).buffer)[0];
  }
  function paint() {
    const { now, usual, frame } = cells;
    const { width, height } = frame!;
    const [nothing, part, all, open, stale] = [0, 1, 0.12, 0.7, 0.5].map((share) => tint(theme!.ink, share));
    const [there, gone] = [1, 0.45].map((share) => tint(theme!.accent, share));
    const asks = view === 'usual';
    const colors = new Uint32Array(width * height);
    for (let at = 0; at < colors.length; at++) {
      const cell = now[at];
      const verdict = cell & VERDICT;
      const wrong = (cell >> WRONG) & 3;
      if (cell >= STALE) colors[at] = verdict === PART ? stale : verdict === ALL || (verdict === OPEN && ((at % width) + Math.floor(at / width)) % HATCH === 0) ? all : nothing;
      else if (wrong) colors[at] = (asks ? usual[at] : wrong === 2) ? there : gone;
      else if (asks) colors[at] = !usual[at] ? nothing : verdict === ALL ? all : part;
      // What is open is neither here nor there: every other pixel.
      else if (verdict === OPEN) colors[at] = ((at % width) + Math.floor(at / width)) % 2 ? open : nothing;
      else colors[at] = verdict === PART ? part : verdict === ALL ? all : nothing;
    }
    context!.putImageData(new ImageData(new Uint8ClampedArray(colors.buffer), width, height), 0, 0);
  }

  return {
    dress(next) {
      [theme, isNew] = [next, true];
    },
    look(next) {
      [view, isNew] = [next, true];
    },
    open: () => {},
    finish: () => {},
    draw() {
      const { fresh, frame } = cells;
      if (!context || !theme || !frame || !(isNew || fresh.to > fresh.from || fresh.isUsual)) return false;
      paint();
      isNew = false;
      Object.assign(fresh, { from: 0, to: 0, isBefore: false, isUsual: false });
      return false;
    },
    dispose: () => {},
  };
}
