/**
 * # The stage
 *
 * Every system of this site shows itself as dots and the links between them: clauses and conflicts, gates and wires, states and steps.
 * The stage holds hundreds of thousands of both and draws them anew each frame. It is told only what has changed. Movement of the camera,
 * fading of flares and pulses that travel along links cost nothing on this side, because the shaders work them out from the clock. Sums
 * do not depend on their order, so nothing is sorted, and each pool of things takes one draw call however many it holds.
 */

import { lensOf, type Matrix } from './camera.ts';
import { createLight, mixColors, type Colors, type Theme } from './light.ts';
import { createPool, type Kept, type Pool, type Values } from './pool.ts';
import { link, type Program } from './program.ts';
import { dotFragment, dotVertex, linkFragment, linkVertex, PIECES } from './shaders.ts';

export type Dots = Pool & {
  /** Puts dots, from the first of the range, at places of the world. */
  move(first: number, count: number, x: Values, y: Values, z: Values): void;
  /** Radius in units of the world, weight from faint to full ink, and hue from ink to accent. */
  style(first: number, count: number, radius: Values, weight: Values, hue: Values): void;
};

export type Links = Pool & {
  /** Seconds that a flare takes from the first dot of a link to the second, or back if its strength is negative. */
  travel: number;
  /** Ties pairs of dots, each named by its number. */
  join(first: number, count: number, from: Values, to: Values): void;
  /** Weight, hue, width in CSS pixels, and bow: how far the link bends aside, as a share of its length. */
  style(first: number, count: number, weight: Values, hue: Values, width: Values, bow: Values): void;
};

/** What distance does. Without it, everything is equally near. */
export type Depth = {
  /** The distance from the camera that is drawn as it is. */
  focus: number;
  /** How much the air takes: at twice the distance, exp(-haze) is left. */
  haze: number;
  /** The widest that a far point spreads, in CSS pixels. */
  blur: number;
};

export type Stage = {
  /** Room for this many dots, or more of them beside the ones there are. */
  dots(capacity: number): Dots;
  links(capacity: number, dots: Dots): Links;
  /** The size in CSS pixels, and how many pixels of the canvas make one of them. */
  resize(width: number, height: number, dpr: number): void;
  /**
   * Draws one frame, and answers in how many draw calls: none while the context is lost. The time is in seconds and should count from the
   * start of the page, for the GPU keeps only seven digits of it.
   */
  draw(time: number, camera: Matrix, theme: Theme, depth?: Depth): number;
  /** Takes everything off the stage. What was handed out before is of no use any more. */
  clear(): void;
  dispose(): void;
};

type StageOptions = {
  /** The GPU is gone, and nothing is drawn until it comes back. */
  onLost?: () => void;
  /** It is back with everything as it was. The next `draw` shows it. */
  onRestored?: () => void;
};

/** Seconds that a flare lasts unless told otherwise. */
const FADE = 0.6;
const TRAVEL = 0.5;

/** A stage on this canvas, or null where the browser cannot draw one. */
export function createStage(canvas: HTMLCanvasElement | OffscreenCanvas, { onLost, onRestored }: StageOptions = {}): Stage | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false }) as WebGL2RenderingContext | null;
  // Asked for again on every context: what may be drawn into is part of its state.
  const deep = () => gl!.getExtension('EXT_color_buffer_float') ?? gl!.getExtension('EXT_color_buffer_half_float');
  if (!gl || gl.isContextLost() || !deep()) return null;
  const light = createLight(gl);
  const dotPools: Kept[] = [];
  const linkPools: Array<{ pool: Links; kept: Kept; ends: Kept }> = [];
  const colors: Colors = { paper: new Float32Array(3), ink: new Float32Array(3), accent: new Float32Array(3), shines: true };
  const limit = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, ...(gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array));
  let ratio = 1;
  let lost = false;
  let dotProgram: Program;
  let linkProgram: Program;
  let bare: WebGLVertexArrayObject;

  function build() {
    dotProgram = link(gl!, dotVertex, dotFragment);
    linkProgram = link(gl!, linkVertex, linkFragment);
    bare = gl!.createVertexArray();
    light.build();
    light.resize(canvas.width, canvas.height);
    for (const kept of dotPools) kept.build();
    for (const { kept } of linkPools) kept.build();
  }

  const lose = (event: Event) => {
    event.preventDefault(); // Without this the browser would never give it back.
    lost = true;
    onLost?.();
  };
  const restore = () => {
    deep();
    build();
    lost = false;
    onRestored?.();
  };

  /** What dots and links are told alike. */
  function prepare({ handle, at }: Program, time: number, camera: Matrix, depth?: Depth) {
    gl!.useProgram(handle);
    gl!.uniform1i(at.u_look, 1);
    gl!.uniformMatrix4fv(at.u_camera, false, camera);
    gl!.uniform2f(at.u_half, canvas.width / 2, canvas.height / 2);
    gl!.uniform1f(at.u_ratio, ratio);
    gl!.uniform1f(at.u_lens, lensOf(camera, canvas.height));
    gl!.uniform3f(at.u_depth, depth?.focus ?? 0, depth?.haze ?? 0, (depth?.blur ?? 0) * ratio);
    gl!.uniform3fv(at.u_ink, colors.ink);
    gl!.uniform3fv(at.u_accent, colors.accent);
    gl!.uniform1i(at.u_shines, colors.shines ? 1 : 0);
    gl!.uniform1f(at.u_now, time);
  }

  function clear() {
    for (const kept of dotPools) kept.drop();
    for (const { kept } of linkPools) kept.drop();
    dotPools.length = linkPools.length = 0;
  }

  canvas.addEventListener('webglcontextlost', lose);
  canvas.addEventListener('webglcontextrestored', restore);
  build();
  return {
    dots(capacity) {
      const kept = createPool(gl, capacity, FADE);
      const dots: Dots = Object.assign(kept.pool, {
        move: (first: number, count: number, x: Values, y: Values, z: Values) =>
          kept.write(first, count, [['shape', 0, x], ['shape', 1, y], ['shape', 2, z]]),
        style: (first: number, count: number, radius: Values, weight: Values, hue: Values) =>
          kept.write(first, count, [['shape', 3, radius], ['look', 0, weight], ['look', 1, hue]]),
      });
      dotPools.push(kept);
      if (!lost) kept.build();
      return dots;
    },
    links(capacity, dots) {
      const ends = dotPools.find(({ pool }) => pool === dots);
      if (!ends) throw new Error('These dots stand on another stage.');
      const kept = createPool(gl, capacity, FADE);
      const pool: Links = Object.assign(kept.pool, {
        travel: TRAVEL,
        join: (first: number, count: number, from: Values, to: Values) => kept.write(first, count, [['shape', 0, from], ['shape', 1, to]]),
        style: (first: number, count: number, weight: Values, hue: Values, width: Values, bow: Values) =>
          kept.write(first, count, [['look', 0, weight], ['look', 1, hue], ['shape', 2, width], ['shape', 3, bow]]),
      });
      linkPools.push({ pool, kept, ends });
      if (!lost) kept.build();
      return pool;
    },
    resize(width, height, dpr) {
      ratio = Math.min(dpr, limit / Math.max(width, height, 1));
      const [across, down] = [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))];
      if (canvas.width === across && canvas.height === down) return;
      canvas.width = across;
      canvas.height = down;
      if (!lost) light.resize(canvas.width, canvas.height);
    },
    draw(time, camera, theme, depth) {
      if (lost) return 0;
      mixColors(theme, colors);
      for (const kept of dotPools) kept.send();
      for (const { kept } of linkPools) kept.send();
      gl.bindVertexArray(bare);
      light.open();
      let calls = 0;
      prepare(linkProgram, time, camera, depth);
      gl.uniform1i(linkProgram.at.u_dots, 2);
      for (const { pool, kept, ends } of linkPools) {
        if (!pool.count) continue;
        ends.bind(2);
        kept.bind(0);
        gl.uniform1f(linkProgram.at.u_fade, pool.fade);
        gl.uniform1f(linkProgram.at.u_travel, pool.travel);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * PIECES + 2, pool.count);
        calls += 1;
      }
      prepare(dotProgram, time, camera, depth);
      for (const kept of dotPools) {
        if (!kept.pool.count) continue;
        kept.bind(0);
        gl.uniform1f(dotProgram.at.u_fade, kept.pool.fade);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, kept.pool.count);
        calls += 1;
      }
      return calls + light.close(colors);
    },
    clear,
    dispose() {
      canvas.removeEventListener('webglcontextlost', lose);
      canvas.removeEventListener('webglcontextrestored', restore);
      clear();
      light.drop();
      gl.deleteProgram(dotProgram.handle);
      gl.deleteProgram(linkProgram.handle);
      gl.deleteVertexArray(bare);
      lost = true;
    },
  };
}
