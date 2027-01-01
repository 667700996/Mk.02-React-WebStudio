/**
 * # The picture as light
 *
 * It is lit like every picture of this site. A line gives light on a dark page and ink on a light one, and the glow around it is the same
 * sum, spread. While a new window is proven, the old one glides into its place, and the squares that settled it are to be seen until the
 * last of them is there.
 */

import { HATCH, SIZE, STALE, UNKNOWN, VERDICT, WRONG, type Cells, type Shift } from '@/components/exact/cells';
import type { Painter } from '@/components/exact/plotScene';
import type { Frame } from '@/exact/plot/machine';
import { ALL, PART } from '@/exact/plot/settle';
import { createLight, mixColors, type Colors } from '@/ground/stage/light';
import { link, type Program } from '@/ground/stage/program';
import { screenVertex } from '@/ground/stage/shaders';

/** Seconds that the picture takes to slide into place, and that its squares take to fade. */
const GLIDE = 0.28;
const FADE = 0.9;

const float = (n: number) => n.toFixed(1);

const plotFragment = `#version 300 es
precision highp float;
precision highp int;
uniform highp usampler2D u_cells;
uniform highp usampler2D u_before;
uniform highp usampler2D u_usual;
uniform vec2 u_size;
uniform vec3 u_glide;   // Where the picture stands for now: a shift, and how large it is.
uniform vec3 u_was;     // Where the one before lies in it.
uniform vec3 u_ink;
uniform vec3 u_accent;
uniform float u_squares;
uniform bool u_shines;
uniform bool u_asks;    // Whether the usual way is to be seen.
layout(location = 0) out vec4 color;

uint cellAt(highp usampler2D cells, vec2 at) {
  return any(lessThan(at, vec2(0.0))) || any(greaterThanEqual(at, u_size)) ? ${UNKNOWN}u : texelFetch(cells, ivec2(at), 0).r;
}

void main() {
  vec2 screen = vec2(gl_FragCoord.x, u_size.y - gl_FragCoord.y);
  vec2 at = (screen - u_glide.xy) / u_glide.z;
  uint cell = cellAt(u_cells, at);
  if (cell == ${STALE}u) cell = cellAt(u_before, (at - u_was.xy) / u_was.z) | ${STALE}u;
  uint verdict = cell & ${VERDICT}u;
  uint wrong = (cell >> ${WRONG}) & 3u;
  bool isStale = cell >= ${STALE}u;
  if (u_asks && !isStale) {
    bool isDrawn = cellAt(u_usual, at) == 1u;
    verdict = !isDrawn ? 0u : verdict == ${ALL}u ? ${ALL}u : ${PART}u;
  }
  float ink = verdict == ${PART}u ? 1.5 : verdict == ${ALL}u ? (u_shines ? 0.07 : 0.08) : 0.0;
  float accent = 0.0;
  // What is open is neither here nor there: every other pixel.
  if (verdict == 3u) ink = mod(floor(at.x) + floor(at.y), 2.0) * 0.7;
  // Nobody has looked there yet.
  if (isStale && verdict == 3u) ink = mod(floor(screen.x) + floor(screen.y), ${float(HATCH)}) < 1.0 ? 0.14 : 0.0;
  if (wrong != 0u && !isStale) {
    bool isThere = u_asks ? verdict != 0u : wrong == 2u;
    ink = 0.0;
    accent = isThere ? 2.2 : 0.8;
  }
  if (isStale) ink *= 0.7;
  else if (u_squares > 0.0) {
    float size = float(1u << ((cell >> ${SIZE}) & 7u));
    vec2 edge = mod(at, size);
    if (size > 1.0 && min(edge.x, edge.y) < 1.0) ink += 0.16 * u_squares;
  }
  float flare = accent * 0.35;
  vec3 sum = u_ink * ink + u_accent * accent;
  color = vec4(sum, u_shines ? 0.0 : flare);
}
`;

const STILL: Shift = [0, 0, 1];

/** Whether this browser gives a picture whose light can be summed. Asked elsewhere, for a canvas keeps the first way it is drawn on. */
function canShine(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  const can = !!gl && !!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return can;
}

export function createLitPlot(canvas: HTMLCanvasElement, cells: Cells, onRestored: () => void): Painter | null {
  const context = canShine() ? canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false }) : null;
  return context && paintOn(context, canvas, cells, onRestored);
}

function paintOn(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, cells: Cells, onRestored: () => void): Painter {
  const deep = () => gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
  deep();
  const light = createLight(gl);
  const colors: Colors = { paper: new Float32Array(3), ink: new Float32Array(3), accent: new Float32Array(3), shines: true };
  let program: Program;
  let bare: WebGLVertexArrayObject;
  let textures: WebGLTexture[] = [];
  let isLost = false;

  /** What the textures have room for. */
  let size = '';
  let was: Shift = STILL;
  let from: Shift = STILL;
  /** From 0 to 1 while it glides, and from 1 to 0 while the squares fade. */
  let way = 1;
  let squares = 0;
  let isDrawing = false;
  let asks = false;

  function build() {
    program = link(gl, screenVertex, plotFragment);
    bare = gl.createVertexArray();
    light.build();
    textures = [0, 1, 2].map(() => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.NEAREST);
      return texture;
    });
    size = '';
  }
  function allocate({ width, height }: Frame) {
    if (size === `${width},${height}`) return;
    size = `${width},${height}`;
    light.resize(width, height);
    for (const texture of textures) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, width, height, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, null);
    }
    cells.renew();
  }
  function send(unit: number, data: Uint8Array, first: number, last: number) {
    const { width } = cells.frame!;
    gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, width, last - first, gl.RED_INTEGER, gl.UNSIGNED_BYTE, data.subarray(first * width, last * width));
  }

  const lose = (event: Event) => {
    event.preventDefault(); // Without this the browser would never give it back.
    isLost = true;
    // What is left of it is white, and white would say something.
    canvas.style.opacity = '0';
  };
  const restore = () => {
    deep();
    build();
    isLost = false;
    canvas.style.opacity = '';
    onRestored();
  };
  canvas.addEventListener('webglcontextlost', lose);
  canvas.addEventListener('webglcontextrestored', restore);
  build();

  return {
    dress: (theme) => void mixColors(theme, colors),
    look: (view) => void (asks = view === 'usual'),
    open(old, glides) {
      isDrawing = true;
      squares = 1;
      was = old ?? STILL;
      [from, way] = old && glides ? [[-old[0] / old[2], -old[1] / old[2], 1 / old[2]], 0] : [STILL, 1];
    },
    finish: () => void (isDrawing = false),
    draw(seconds, still) {
      const { frame, fresh } = cells;
      if (isLost || !frame) return false;
      allocate(frame);
      way = still ? 1 : Math.min(1, way + seconds / GLIDE);
      if (!isDrawing) squares = still ? 0 : Math.max(0, squares - seconds / FADE);
      if (fresh.to > fresh.from) send(0, cells.now, fresh.from, fresh.to);
      if (fresh.isBefore) send(1, cells.before, 0, frame.height);
      if (fresh.isUsual) send(2, cells.usual, 0, frame.height);
      Object.assign(fresh, { from: 0, to: 0, isBefore: false, isUsual: false });
      // The scale goes its way evenly, and the one point that stands still in this movement keeps standing.
      const left = (1 - way) ** 3;
      const scale = from[2] ** left;
      const share = from[2] === 1 ? left : (1 - scale) / (1 - from[2]);
      gl.bindVertexArray(bare);
      light.open();
      gl.useProgram(program.handle);
      textures.forEach((texture, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
      gl.uniform1i(program.at.u_before, 1);
      gl.uniform1i(program.at.u_usual, 2);
      gl.uniform2f(program.at.u_size, frame.width, frame.height);
      gl.uniform3f(program.at.u_glide, from[0] * share, from[1] * share, scale);
      gl.uniform3f(program.at.u_was, ...was);
      gl.uniform3fv(program.at.u_ink, colors.ink);
      gl.uniform3fv(program.at.u_accent, colors.accent);
      gl.uniform1f(program.at.u_squares, squares);
      gl.uniform1i(program.at.u_shines, colors.shines ? 1 : 0);
      gl.uniform1i(program.at.u_asks, asks ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      light.close(colors);
      return way < 1 || (!isDrawing && squares > 0);
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lose);
      canvas.removeEventListener('webglcontextrestored', restore);
      for (const texture of textures) gl.deleteTexture(texture);
      gl.deleteProgram(program.handle);
      gl.deleteVertexArray(bare);
      light.drop();
    },
  };
}
