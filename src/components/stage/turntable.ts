import { orbit, project, type Matrix, type Point } from '@/ground/stage/camera';
import type { Theme } from '@/ground/stage/light';
import { nearest } from '@/ground/stage/pick';
import { createStage, type Dots } from '@/ground/stage/stage';
import { createView } from '@/ground/stage/view';

const FOV = 0.7;

type Setting = {
  /** The way the thing stands before anybody turns it, in radians, at a second of the clock. */
  turned: (clock: number) => number;
  tilted?: number;
  haze: number;
  blur: number;
};

/** What every scene on a turntable can do. The rest is up to what stands on it. */
export type Scene = Omit<Turntable, 'stage' | 'clock' | 'dotAt' | 'placeOf' | 'draw'> & {
  draw(seconds: number, still: boolean): void;
  /** The number of the dot at a place of the picture, or -1. */
  dotAt(x: number, y: number): number;
  placeOf(dot: number): Point | null;
};
export type Turntable = NonNullable<ReturnType<typeof createTurntable>>;

/** A stage and a camera that goes round what stands on it. Null where the browser cannot draw it. */
export function createTurntable(canvas: HTMLCanvasElement, onRestored: () => void, { turned, tilted = 0, haze, blur }: Setting) {
  const stage = createStage(canvas, { onRestored });
  if (!stage) return null;
  const view = createView({ kind: 'orbit', fov: FOV, limits: [0.4, 5] });
  const matrix: Matrix = new Float32Array(16);
  let theme: Theme = { paper: [1, 1, 1], ink: [0, 0, 0], accent: [1, 0.31, 0] };
  let clock = 0;
  let [width, height] = [1, 1];

  function camera() {
    const { x, y, z, distance, yaw, pitch } = view.pose;
    return orbit({ target: [x, y, z], distance, yaw: yaw + turned(clock), pitch: pitch + tilted, fov: FOV }, width, height, matrix);
  }

  return {
    stage,
    view,
    dispose: stage.dispose,
    clock: () => clock,
    dress: (next: Theme) => void (theme = next),
    resize(nextWidth: number, nextHeight: number) {
      [width, height] = [Math.max(1, nextWidth), Math.max(1, nextHeight)];
      view.resize(width, height);
      stage.resize(width, height, Math.min(2, window.devicePixelRatio));
    },
    turn(across: number, down: number) {
      view.grab(0, 0, 0);
      view.move(1, across, down);
    },
    draw(seconds: number, still: boolean, step: (seconds: number) => void) {
      clock += seconds;
      view.step(seconds);
      if (still) view.settle();
      step(seconds);
      stage.draw(clock, camera(), theme, { focus: view.pose.distance, haze, blur });
    },
    dotAt: ({ shape, count }: Dots, x: number, y: number) => nearest(shape, count, camera(), width, height, x, y),
    placeOf: ({ shape }: Dots, dot: number) => project(camera(), width, height, [shape[4 * dot], shape[4 * dot + 1], shape[4 * dot + 2]]),
  };
}
