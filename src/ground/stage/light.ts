/**
 * # The light
 *
 * Everything is drawn into a target that holds more than a screen can show. Its glow is found by halving the picture again and again and
 * adding the halves back up, each a little blurred on the way. This dual filter reaches hundreds of pixels far for less than the cost of
 * two passes over the whole picture. Every step keeps the total light, so a glow is light that went elsewhere and never light from
 * nowhere.
 */

import { downFragment, presentFragment, screenVertex, upFragment } from './shaders.ts';
import { link, type Program } from './program.ts';

export type Rgb = readonly [red: number, green: number, blue: number];
/** Colours as the style sheet has them, from 0 to 1. A page darker than its ink is lit, any other is inked. */
export type Theme = { paper: Rgb; ink: Rgb; accent: Rgb };

type Target = { texture: WebGLTexture; frame: WebGLFramebuffer; width: number; height: number };
export type Colors = { paper: Float32Array; ink: Float32Array; accent: Float32Array; shines: boolean };

const LEVELS = 7;
/** How much of each level comes from the coarser one below it. */
const SPREAD = 0.62;
/** No pigment is perfectly dark in any colour. */
const FAINTEST = 0.02;

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const bright = ([red, green, blue]: Rgb) => 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);

/** What one full measure of ink and of accent adds to the sum: its light, or on a light page its density. */
export function mixColors({ paper, ink, accent }: Theme, into: Colors): Colors {
  into.shines = bright(ink) > bright(paper);
  for (let i = 0; i < 3; i++) {
    const page = (into.paper[i] = linear(paper[i]));
    into.ink[i] = into.shines ? linear(ink[i]) : Math.log(page / Math.min(page, Math.max(linear(ink[i]), page * FAINTEST * 0.25)));
    into.accent[i] = into.shines ? linear(accent[i]) : Math.log(page / Math.min(page, Math.max(linear(accent[i]), page * FAINTEST)));
  }
  return into;
}

export type Light = {
  /** Makes the programs. The targets follow with `resize`. */
  build(): void;
  resize(width: number, height: number): void;
  /** Empties the sum and directs all drawing into it. */
  open(): void;
  /** Spreads the glow and draws the page. Answers in how many calls. */
  close(colors: Colors): number;
  drop(): void;
};

export function createLight(gl: WebGL2RenderingContext): Light {
  let down: Program;
  let up: Program;
  let present: Program;
  /** The sum itself, then its halves. */
  let targets: Target[] = [];

  function makeTarget(width: number, height: number): Target {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame, width, height };
  }

  function dropTargets() {
    for (const { texture, frame } of targets) {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(frame);
    }
    targets = [];
  }

  /** One whole-screen pass from one target into another. What else the program needs is set already. */
  function pass({ at }: Program, from: Target, to: Target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.viewport(0, 0, to.width, to.height);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.uniform2f(at.u_texel, 1 / from.width, 1 / from.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    build() {
      down = link(gl, screenVertex, downFragment);
      up = link(gl, screenVertex, upFragment);
      present = link(gl, screenVertex, presentFragment);
      targets = [];
    },
    resize(width, height) {
      dropTargets();
      for (let level = 0; level <= LEVELS; level++) {
        targets.push(makeTarget(Math.max(1, Math.ceil(width / 2 ** level)), Math.max(1, Math.ceil(height / 2 ** level))));
      }
    },
    open() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0].frame);
      gl.viewport(0, 0, targets[0].width, targets[0].height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
    },
    close({ paper, ink, accent, shines }) {
      gl.activeTexture(gl.TEXTURE0);
      gl.disable(gl.BLEND);
      gl.useProgram(down.handle);
      // All light is scattered by a lens, but on paper only what is wet runs.
      gl.uniform4f(down.at.u_take, shines ? 0 : accent[0], shines ? 0 : accent[1], shines ? 0 : accent[2], shines ? 1 : 0);
      for (let level = 1; level <= LEVELS; level++) {
        if (level === 2) gl.uniform4f(down.at.u_take, 0, 0, 0, 1);
        pass(down, targets[level - 1], targets[level]);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(up.handle);
      gl.uniform1f(up.at.u_share, SPREAD);
      for (let level = LEVELS; level > 1; level--) pass(up, targets[level], targets[level - 1]);
      gl.disable(gl.BLEND);
      const { texture, width, height } = targets[0];
      gl.useProgram(present.handle);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.uniform1i(present.at.u_glow, 1);
      gl.uniform1i(present.at.u_shines, shines ? 1 : 0);
      gl.uniform3fv(present.at.u_paper, paper);
      gl.uniform3fv(present.at.u_ink, ink);
      gl.uniform3fv(present.at.u_accent, accent);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, targets[1].texture);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return 2 * LEVELS;
    },
    drop() {
      dropTargets();
      for (const { handle } of [down, up, present]) gl.deleteProgram(handle);
    },
  };
}
