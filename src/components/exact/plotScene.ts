/**
 * # The picture on the screen
 *
 * What is known of each pixel, and somebody who draws it: with light where the browser has WebGL2, and flat where it has not. The two
 * show the same, for neither knows more than the bytes that it is given.
 */

import { createCells, type Cells, type Shift } from '@/components/exact/cells';
import { createFlatPlot } from '@/components/exact/flatPlot';
import { createLitPlot } from '@/components/exact/litPlot';
import type { Frame } from '@/exact/plot/machine';
import type { Theme } from '@/ground/stage/light';

/** What is proven, or the picture that the usual way comes to. */
export type ViewName = 'proven' | 'usual';

export type Painter = {
  dress(theme: Theme): void;
  look(view: ViewName): void;
  /** Another window is open. If the old one lies in it, it may glide there. */
  open(was: Shift | null, glides: boolean): void;
  /** All squares are there. */
  finish(): void;
  /** One frame, so many seconds after the last. True while something still moves. */
  draw(seconds: number, still: boolean): boolean;
  dispose(): void;
};

export type PlotScene = Omit<Painter, 'open'> & Pick<Cells, 'counts' | 'put' | 'putUsual' | 'mark' | 'nearest'> & {
  /** What was seen is carried along if it is of the same formula. */
  open(next: Frame, isSame: boolean, glides: boolean): void;
  /** What is known of each pixel, and what the usual way drew. */
  both(): { verdicts: Uint8Array; usual: Uint8Array };
};

export function createPlotScene(canvas: HTMLCanvasElement, onRestored: () => void): PlotScene {
  const cells = createCells();
  const painter: Painter = createLitPlot(canvas, cells, onRestored) ?? createFlatPlot(canvas, cells);
  const { counts, put, putUsual, mark, nearest } = cells;
  return {
    ...painter,
    counts, put, putUsual, mark, nearest,
    open(next, isSame, glides) {
      if (canvas.width !== next.width || canvas.height !== next.height) [canvas.width, canvas.height] = [next.width, next.height];
      painter.open(cells.open(next, isSame), glides);
    },
    both: () => ({ verdicts: cells.verdicts(), usual: cells.usual.slice() }),
  };
}
