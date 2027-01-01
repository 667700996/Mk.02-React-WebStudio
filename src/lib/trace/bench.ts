/**
 * # The bench
 *
 * Runs a visitor's shader on their GPU and shows its picture, or the picture of one of its lines. The shader gives out the bits of its
 * numbers into a texture of whole numbers, which every WebGL2 has, and a second pass turns them into something to look at. So the numbers
 * themselves can be read back, too, and laid beside the ones that the interpreter found for the same pixel.
 *
 * Nobody knows beforehand how much work a shader is. It starts on a picture of few pixels, gets more as long as they come in time, and
 * never a second frame before the first is done.
 */

import type { FieldTheme } from '../field/protocol.ts';
import { invocationFor, type Moment } from '../shader/fragment.ts';
import type { TraceNode } from '../shader/interpret.ts';
import type { Fragment } from '../shader/ir.ts';
import { ASK, NEVER, overhear, type Ask } from './overhear.ts';
import { LEAST as EDGE } from './edges.ts';
import { uniformsOf as loupeFor, type Part } from './loupe.ts';
import type { Literal } from './numbers.ts';
import { link, pause, pretends, TooSlow, uniformsOf } from './screen.ts';

/**
 * Milliseconds from handing over a frame to finding it done: what is too long, and what leaves room for more pixels. The page looks once
 * per frame of the screen, so a quick one takes that long, too.
 */
const TOO_LONG = 40;
const ROOM = 19;
/** Nobody waits for the next frame of a picture that stands still, so its last one may take this many times as long. */
const STILL = 6;
/** Pixels at most. A new shader begins with fewer: with this share of the canvas, and with this many operations. */
const PIXELS = 900_000;
const FIRST = 0.3;
const FIRST_WORK = 4e9;
const LEAST = 0.002;
/** Operations on floats that one on a pair of them takes, roughly. */
const PAIR = 30;
/** Rows read back to see how far the numbers reach, and the share at each end that does not count. */
const ROWS = 24;
const STRAY = 0.01;
const LAST = 2 ** 31 - 1;

const SHOW = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D bits;
uniform vec2 size;      // Of the canvas; the bits may have fewer pixels.
uniform int kind;       // 0: colours. 1: one number. 2 to 4: that many. 5: colours, faint, with an outline where they leap.
uniform vec3 range;     // Lowest, highest, and the chosen pixel's own.
uniform vec3 ink;
uniform vec3 accent;
out vec4 color;

ivec2 place;
bool never;

vec4 at(ivec2 offset) {
  ivec2 last = textureSize(bits, 0) - 1;
  uvec4 found = texelFetch(bits, clamp(place + offset, ivec2(0), last), 0);
  if (found.x == ${NEVER}u) never = true;
  return uintBitsToFloat(found);
}

float leap(vec4 value, vec4 other) {
  vec3 far = abs(clamp(value.rgb, 0.0, 1.0) - clamp(other.rgb, 0.0, 1.0));
  return max(far.r, max(far.g, far.b));
}

void main() {
  place = ivec2(gl_FragCoord.xy / size * vec2(textureSize(bits, 0)));
  never = false;
  vec4 value = at(ivec2(0));
  if (kind == 0) {
    color = vec4(clamp(value.rgb, 0.0, 1.0), 1.0);
    return;
  }
  if (kind == 5) {
    bool edge = max(leap(value, at(ivec2(1, 0))), leap(value, at(ivec2(0, 1)))) >= ${EDGE};
    color = edge ? vec4(ink, 1.0) : vec4(clamp(value.rgb, 0.0, 1.0), 1.0) * 0.22;
    return;
  }
  if (never) {
    // Never computed here: ruled paper.
    float ruled = step(fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0), 0.12) * 0.22;
    color = vec4(ink * ruled, ruled);
    return;
  }
  float span = max(range.y - range.x, 1e-30);
  if (kind > 1) {
    vec3 shown = clamp((value.xyz - range.x) / span, 0.0, 1.0);
    color = vec4(kind == 2 ? vec3(shown.xy, 0.5) : shown, 1.0);
    return;
  }
  float height = clamp((value.x - range.x) / span, 0.0, 1.0);
  // The chosen pixel's own number, wherever between two pixels it is passed.
  float own = value.x - range.z;
  float right = at(ivec2(1, 0)).x - range.z;
  float above = at(ivec2(0, 1)).x - range.z;
  // Neither a leap from one side to the other, nor the noise of a plain on which all is alike.
  float change = max(abs(own - right), abs(own - above)) / span;
  bool passes = !never && (own * right < 0.0 || own * above < 0.0) && change < 0.25 && change > 3e-4;
  float shade = 0.04 + 0.78 * height;
  color = passes ? vec4(accent, 1.0) : vec4(ink * shade, shade);
}
`;

export type View = {
  /** `edges`: the colours, and where they leap. */
  ask: Ask | 'edges';
  /** How often the line may have run before its value is taken. */
  round: number | null;
  size: number;
  /** A part of the picture instead of all of it: up to `split`, a share of the canvas, in 32 bits, and beyond it in 48. */
  loupe?: { part: Part; split: number };
};
/** Four numbers of one pixel, or null if the line never ran there. */
export type Heard = number[] | null;

/**
 * The first complaint of the browser's own compiler, whose lines are the visitor's. It puts the word that it stumbled over in front, and
 * after a directive that word is the end of the line.
 */
export function complaintOf(error: unknown): string {
  const [, line, said] = /ERROR: \d+:(\d+): ([^]+?)(?=(?:ERROR|WARNING): |$)/.exec(String((error as Error)?.message)) ?? [];
  const words = said?.replace(/^'\s*' : /, '').replace(/[\s\0]+/g, ' ').trim();
  return words ? `This GPU’s own compiler refused line ${line}: ${words}.` : 'This GPU’s own compiler refused it.';
}

export type Bench = {
  /** Pixels of the picture, across and up. */
  readonly size: [number, number];
  /**
   * Takes a shader. Rejects with what the driver says if it will not have it. False if another came in between, or it was called off.
   * `again`: it is as much work as the last one.
   */
  take(fragment: Fragment, again?: boolean): Promise<boolean>;
  cancel(): void;
  /** Lets a number of the shader loose, so that `turn` need not wait for a new program. `next`: of this one, which then is in force. */
  loosen(literal: Literal, next?: Fragment): Promise<void>;
  /** Puts in force a text that differs in that number only. */
  turn(fragment: Fragment, literal: Literal): Promise<unknown>;
  /** Listens to one line, or to none. */
  listen(node: TraceNode | null): Promise<void>;
  /** Gets ready to show parts of the picture. */
  magnify(moment: Omit<Moment, 'width' | 'height'>): Promise<void>;
  /** Draws a moment, unless the last frame is still on its way. */
  draw(moment: Omit<Moment, 'width' | 'height'>, view: View): boolean;
  /** Whether the last frame is done. */
  settled(still?: boolean): boolean;
  /** Whether something is still under way: a frame, or the numbers to see how far it reaches. */
  busy(): boolean;
  /** Whether the same moment would now be drawn with more pixels, or fewer. */
  coarse(): boolean;
  /** Shows the last frame again, in other colours. */
  show(): void;
  /** The colours of the last frame, four numbers a pixel, once the GPU has handed them over. */
  whole(): Promise<Float32Array | null>;
  /** What the GPU itself makes of one pixel: its colour, from the shader as it was written, or the line's value. `wide`: under the loupe, in 48 bits. */
  read(moment: Omit<Moment, 'width' | 'height'>, x: number, y: number, view: View, wide?: boolean): Heard;
  /** The number whose line is drawn. */
  mark(value: number | null): void;
  setTheme(theme: FieldTheme): void;
  resize(width: number, height: number, dpr: number): void;
  dispose(): void;
};

/** Whether a view needs the shader as it was written, and not one that listens to a line. */
const coloured = ({ ask }: View) => ask === 'colour' || ask === 'edges';

type Program = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };

/** Null where there is no WebGL2 to draw with. */
export function createBench(canvas: HTMLCanvasElement, onRange: (low: number, high: number) => void, onRestored: () => void = () => {}): Bench | null {
  const found = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });
  if (!found) return null;
  const gl = found; // A name TypeScript can rely on inside the functions below.
  let theme: FieldTheme = { ink: [0, 0, 0], accent: [1, 0.31, 0] };
  let fragment: Fragment | null = null;
  let plain: Program | null = null;
  let listening: Program | null = null;
  /** The program whose number is loose, and that number. */
  let loose: (Program & { held: Literal }) | null = null;
  /** While another number is being let loose: that number, as it is by now. */
  let turned: Literal | null = null;
  let loosening: Promise<unknown> | null = null;
  let node: TraceNode | null = null;
  /** The shader under the loupe, in 32 and in 48 bits. */
  let lenses: [narrow: Program, wide: Program] | null = null;
  let shown: Program | null = null;
  let turn = 0;
  let hearing = 0;
  let scale = FIRST;
  let waiting: { fence: WebGLSync; since: number } | null = null;
  let copy: { buffer: WebGLBuffer; count: number; fence: WebGLSync; scalar: boolean } | null = null;
  let range: [number, number] = [0, 1];
  let own: number | null = null;
  let last: View = { ask: 'colour', round: null, size: 4 };
  let texture: WebGLTexture | null = null;
  let frame: WebGLFramebuffer | null = null;
  const size: [number, number] = [0, 0];

  const program = async (source: string): Promise<Program> => {
    const made = await link(gl, source);
    return { program: made, at: uniformsOf(gl, made) };
  };
  const drop = (made: Program | null) => made && gl.deleteProgram(made.program);

  const wanted = () => [canvas.width, canvas.height].map((length) => Math.max(1, Math.round(length * Math.sqrt(scale))));

  /** Makes the texture as large as the scale says. */
  function fit() {
    const [wide, high] = wanted();
    if (texture && size[0] === wide && size[1] === high) return;
    [size[0], size[1]] = [wide, high];
    gl.deleteTexture(texture);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, wide, high);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.NEAREST);
    frame ??= gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  }

  /** Runs the shader into the texture. */
  function run({ program: which, at, held }: Program & { held?: Literal }, moment: Omit<Moment, 'width' | 'height'>, { ask, round, loupe }: View) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, ...size);
    gl.useProgram(which);
    const scaled = { ...moment, width: size[0], height: size[1], pointer: { x: moment.pointer.x * size[0], y: moment.pointer.y * size[1] } };
    const { uniforms } = invocationFor(fragment!, scaled, 0, 0);
    for (const { name, type } of fragment!.uniforms) {
      gl[`uniform${type.size as 1 | 2 | 3 | 4}${type.scalar === 'f32' ? 'fv' : type.scalar === 'i32' ? 'iv' : 'uiv'}`](at(name), uniforms[name].map((v) => (type.scalar === 'f32' ? v : Math.trunc(v))));
    }
    gl.uniform1i(at('overheard_round'), round ?? LAST);
    if (held) gl[held.whole ? 'uniform1i' : 'uniform1f'](at('overheard_held'), held.value);
    gl.uniform1i(at('overheard_ask'), ASK[ask === 'edges' ? 'colour' : ask]);
    if (loupe) {
      const { middle, step } = loupeFor(loupe.part, ...size);
      gl.uniform4fv(at('loupe_middle'), middle);
      gl.uniform3fv(at('loupe_step'), step);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Asks for a few rows of what was just drawn. They come when they come. */
  function sample(scalar: boolean) {
    if (copy) return;
    const buffer = gl.createBuffer()!;
    const rows = Math.min(ROWS, size[1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, rows * size[0] * 16, gl.STREAM_READ);
    for (let i = 0; i < rows; i++) gl.readPixels(0, Math.floor(((i + 0.5) / rows) * size[1]), size[0], 1, gl.RGBA_INTEGER, gl.UNSIGNED_INT, i * size[0] * 16);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    copy = { buffer, count: rows * size[0], fence: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, scalar };
  }

  /** Whether the GPU has come to a fence. */
  const done = (fence: WebGLSync) => gl.isContextLost() || gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;

  /** The numbers between which most of the picture lies. */
  function collect() {
    if (!copy || !done(copy.fence)) return;
    const { buffer, count, fence, scalar } = copy;
    const bits = new Uint32Array(count * 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bits);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(buffer);
    gl.deleteSync(fence);
    copy = null;
    const values = new Float32Array(bits.buffer);
    const kept: number[] = [];
    for (let i = 0; i < count; i += 3) {
      if (bits[i * 4] === NEVER) continue;
      for (let k = 0; k < (scalar ? 1 : Math.min(3, last.size)); k++) if (Number.isFinite(values[i * 4 + k])) kept.push(values[i * 4 + k]);
    }
    if (!kept.length) return;
    kept.sort((a, b) => a - b);
    const next: [number, number] = [kept[Math.floor(kept.length * STRAY)], kept[Math.ceil(kept.length * (1 - STRAY)) - 1]];
    onRange(...next);
    if (next[0] === range[0] && next[1] === range[1]) return;
    range = next;
    bench.show();
  }

  // A graphics process may restart at any time, and takes everything with it.
  const lost = (event: Event) => {
    event.preventDefault();
    [plain, listening, loose, lenses, shown, texture, frame, waiting, copy] = [null, null, null, null, null, null, null, null, null];
  };
  const restored = () => {
    if (!fragment) return;
    const heard = node; // Taking a shader forgets the line.
    void bench.take(fragment).then((done) => (done ? bench.listen(heard) : undefined)).then(onRestored, () => {});
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);

  const bench: Bench = {
    size,
    async take(next, again = false) {
      const mine = ++turn;
      const [made, second] = await Promise.all([program(overhear(next, null)), shown ?? program(SHOW)]);
      if (mine !== turn) {
        drop(made);
        return false;
      }
      hearing += 1;
      [plain, listening, loose, ...(lenses ?? [])].forEach(drop);
      [fragment, plain, listening, loose, lenses, loosening, node, shown] = [next, made, null, null, null, null, null, second];
      [scale, own] = [again ? scale : Math.min(FIRST, Math.max(LEAST, FIRST_WORK / next.work / (canvas.width * canvas.height))), null];
      return true;
    },
    cancel() {
      turn += 1;
    },
    async loosen(literal, next = fragment!) {
      const [mine, before] = [++hearing, fragment!];
      [fragment, turned] = [next, literal];
      const making = program(overhear(next, null, literal)).catch(() => null);
      loosening = making;
      const made = await making;
      if (mine !== hearing) return void drop(made);
      drop(loose);
      [loose, loosening] = [made && { ...made, held: turned }, null];
      // Where a number has to be known beforehand, each new one takes a new program.
      if (!made && fragment !== before) await bench.take(fragment!, true);
    },
    turn(next, literal) {
      [fragment, turned] = [next, literal];
      if (loosening) return loosening;
      if (!loose) return bench.take(next, true);
      loose.held = literal;
      return Promise.resolve();
    },
    async listen(next) {
      node = next;
      const mine = ++hearing;
      const made = next && fragment ? await program(overhear(fragment, next)) : null;
      if (mine !== hearing) return void drop(made);
      drop(listening);
      listening = made;
    },
    async magnify(moment) {
      if (lenses || !fragment) return;
      if (pretends(gl)) throw new TooSlow();
      const [mine, before] = [turn, fragment];
      const { underLoupe } = await import('./lens.ts');
      const made = await Promise.all([false, true].map((wide) => program(underLoupe(before, { ...moment, width: 1, height: 1 }, wide))));
      if (mine !== turn || lenses) return made.forEach(drop);
      lenses = made as [Program, Program];
      scale = Math.min(scale, Math.max(LEAST, FIRST_WORK / before.work / PAIR / (canvas.width * canvas.height)));
    },
    settled(still = false) {
      collect();
      if (!waiting) return true;
      if (!done(waiting.fence)) return false;
      const took = performance.now() - waiting.since;
      gl.deleteSync(waiting.fence);
      waiting = null;
      const most = Math.min(1, PIXELS / (canvas.width * canvas.height));
      const patience = still ? STILL : 1;
      if (took > TOO_LONG * patience) scale = Math.max(LEAST, scale * 0.6);
      else if (took < ROOM * patience && scale < most) scale = Math.min(most, scale * 1.5);
      return true;
    },
    busy: () => waiting !== null || copy !== null,
    coarse() {
      const [wide, high] = wanted();
      return wide !== size[0] || high !== size[1];
    },
    draw(moment, view) {
      const which = coloured(view) ? (loose ?? plain) : listening;
      if (!which || !fragment || gl.isContextLost() || !bench.settled()) return false;
      fit();
      last = view;
      if (view.loupe && lenses) {
        const seam = Math.round(view.loupe.split * size[0]);
        gl.enable(gl.SCISSOR_TEST);
        ([[0, seam], [seam, size[0] - seam]] as const).forEach(([from, width], i) => {
          gl.scissor(from, 0, width, size[1]);
          if (width) run(lenses![i], moment, view);
        });
        gl.disable(gl.SCISSOR_TEST);
      } else run(which, moment, view);
      if (!coloured(view)) sample(view.ask === 'times' || view.size === 1);
      waiting = { fence: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, since: performance.now() };
      bench.show();
      gl.flush();
      return true;
    },
    show() {
      if (!shown || !texture || gl.isContextLost()) return;
      const { program: which, at } = shown;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(which);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform2f(at('size'), canvas.width, canvas.height);
      gl.uniform1i(at('kind'), last.ask === 'colour' ? 0 : last.ask === 'edges' ? 5 : last.ask === 'times' ? 1 : Math.min(4, last.size));
      gl.uniform3f(at('range'), ...range, own ?? NaN);
      gl.uniform3f(at('ink'), ...theme.ink);
      gl.uniform3f(at('accent'), ...theme.accent);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    async whole() {
      if (!texture || gl.isContextLost()) return null;
      const [wide, high] = size;
      const buffer = gl.createBuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, wide * high * 16, gl.STREAM_READ);
      gl.readPixels(0, 0, wide, high, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
      gl.flush();
      while (!done(fence)) await pause(8);
      const colours = new Float32Array(wide * high * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, colours);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.deleteBuffer(buffer);
      gl.deleteSync(fence);
      return gl.isContextLost() ? null : colours;
    },
    read(moment, x, y, view, wide = false) {
      const which = view.loupe && lenses ? lenses[Number(wide)] : coloured(view) ? (loose ?? plain) : listening;
      if (!which || !fragment || !texture || gl.isContextLost()) return null;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, 1, 1);
      run(which, moment, view);
      const bits = new Uint32Array(4);
      gl.readPixels(x, y, 1, 1, gl.RGBA_INTEGER, gl.UNSIGNED_INT, bits);
      gl.disable(gl.SCISSOR_TEST);
      return bits[0] === NEVER && !coloured(view) ? null : [...new Float32Array(bits.buffer)];
    },
    mark(value) {
      own = value;
    },
    setTheme(next) {
      theme = next;
      bench.show();
    },
    resize(width, height, dpr) {
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
    },
    dispose() {
      turn += 1;
      hearing += 1;
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      [plain, listening, loose, ...(lenses ?? []), shown].forEach(drop);
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(frame);
      if (copy) gl.deleteBuffer(copy.buffer);
    },
  };
  return bench;
}
