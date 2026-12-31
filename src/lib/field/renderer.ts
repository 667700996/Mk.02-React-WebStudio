/**
 * # Field renderer
 *
 * Raw WebGL2 — no engine. The same code runs inside a worker on an `OffscreenCanvas` or,
 * where that is unavailable, on the main thread with an ordinary canvas.
 *
 * Per frame, four GPU passes and zero per-particle CPU work:
 *
 * 1. **Simulate** — a vertex shader advances every particle; transform feedback writes the
 *    results into the other half of a ping-pong buffer pair. Rasterisation is discarded.
 * 2. **Persist** — last frame's trail texture is drawn, dimmed, into the other trail target.
 * 3. **Deposit** — the particles are drawn on top as single-pixel points.
 * 4. **Present** — the trail target is blitted to the canvas.
 *
 * Buffers are allocated once at full capacity. Changing the particle count is therefore
 * free — it only changes how many vertices are drawn — so the quality governor can move
 * between tiers mid-flight without a stutter or a visible reset.
 */

import { fitWithin, look, pointSize, type FieldColors, type FieldRenderer, type FieldRendererEvent, type FrameInput } from './backend.ts';
import {
  fadeFragment,
  fullscreenVertex,
  pointsFragment,
  pointsVertex,
  updateFragment,
  updateVertex,
} from './shaders.ts';

type Canvas = HTMLCanvasElement | OffscreenCanvas;
type GL = WebGL2RenderingContext;

const FLOATS_PER_PARTICLE = 4;
/** How long a lost context may stay away, in ms, before it is given up. */
const RESTORE_LIMIT = 5000;

function compile(gl: GL, type: GLenum, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

/**
 * Links a program. Compile status is only queried after linking, so with
 * `KHR_parallel_shader_compile` the driver is free to compile the stages concurrently.
 */
function link(gl: GL, vertex: string, fragment: string, feedback?: string[]) {
  const program = gl.createProgram()!;
  const vs = compile(gl, gl.VERTEX_SHADER, vertex);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  if (feedback) gl.transformFeedbackVaryings(program, feedback, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = [gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs), gl.getProgramInfoLog(program)].filter(Boolean).join('\n');
    throw new Error(`Field shader failed to link:\n${log}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return program;
}

function uniforms<const K extends string>(gl: GL, program: WebGLProgram, names: readonly K[]) {
  return Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<K, WebGLUniformLocation | null>;
}

/** Seeds the state buffer: evenly scattered, ages staggered so births and deaths never synchronise. */
function seed(capacity: number) {
  const data = new Float32Array(capacity * FLOATS_PER_PARTICLE);
  for (let i = 0; i < capacity; i++) {
    data.set([Math.random(), Math.random(), Math.random(), Math.random()], i * FLOATS_PER_PARTICLE);
  }
  return data;
}

/**
 * GPU timing via `EXT_disjoint_timer_query_webgl2`. Queries resolve a few frames late, so a
 * small pool is kept in flight; results from a "disjoint" interval (the GPU was preempted,
 * the clock jumped) are discarded rather than reported.
 */
function createGpuTimer(gl: GL) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as {
    TIME_ELAPSED_EXT: GLenum;
    GPU_DISJOINT_EXT: GLenum;
  } | null;
  if (!ext) return null;

  const pending: WebGLQuery[] = [];
  const pool: WebGLQuery[] = [];
  let active: WebGLQuery | null = null;
  let last: number | null = null;

  return {
    begin() {
      if (pending.length >= 4) return; // The GPU is far behind; don't pile on.
      active = pool.pop() ?? gl.createQuery();
      if (active) gl.beginQuery(ext.TIME_ELAPSED_EXT, active);
    },
    end() {
      if (!active) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push(active);
      active = null;
    },
    /** Latest completed GPU time in ms, or null before the first result. */
    poll() {
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
        const query = pending.shift()!;
        if (!disjoint) last = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        pool.push(query);
      }
      return last;
    },
    dispose() {
      [...pending, ...pool].forEach((query) => gl.deleteQuery(query));
    },
  };
}

export function createWebGLRenderer(canvas: Canvas, capacity: number): FieldRenderer | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false, // Required to blit into the default framebuffer — and points are 1px anyway.
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    // An ambient effect should never wake a discrete GPU.
    powerPreference: 'low-power',
  }) as GL | null;

  if (!gl) return null;

  let count = Math.min(capacity, 16_384);
  let width = 1;
  let height = 1;
  let colors: FieldColors = { ink: [0.07, 0.07, 0.07], accent: [1, 0.31, 0] };
  let lost = false;
  let failed = false;
  let notify: (event: FieldRendererEvent) => void = () => {};
  let opacity = 0.1;
  let frameIndex = 0;
  let simulated = updateVertex;

  // ── GPU resources. Built once, and rebuilt after a context loss. ──
  let update: WebGLProgram;
  let points: WebGLProgram;
  let fade: WebGLProgram;
  let u: ReturnType<typeof locate>;
  let buffers: WebGLBuffer[] = [];
  let arrays: WebGLVertexArrayObject[] = [];
  let feedbacks: WebGLTransformFeedback[] = [];
  let trails: Array<{ texture: WebGLTexture; framebuffer: WebGLFramebuffer }> = [];
  let emptyArray: WebGLVertexArrayObject;
  let timer: ReturnType<typeof createGpuTimer> = null;
  let read = 0; // Which half of each ping-pong pair holds the current state.

  function locate() {
    return {
      update: uniforms(gl!, update, ['u_time', 'u_dt', 'u_aspect', 'u_pointer', 'u_pointerVelocity', 'u_frame']),
      points: uniforms(gl!, points, ['u_pointSize', 'u_accentRatio', 'u_ink', 'u_accent', 'u_opacity']),
      fade: uniforms(gl!, fade, ['u_previous', 'u_decay']),
    };
  }

  function build() {
    const g = gl!;
    update = link(g, simulated, updateFragment, ['v_state']);
    points = link(g, pointsVertex, pointsFragment);
    fade = link(g, fullscreenVertex, fadeFragment);
    u = locate();

    const initial = seed(capacity);
    buffers = [0, 1].map(() => {
      const buffer = g.createBuffer()!;
      g.bindBuffer(g.ARRAY_BUFFER, buffer);
      g.bufferData(g.ARRAY_BUFFER, initial, g.DYNAMIC_COPY);
      return buffer;
    });

    // One vertex array per buffer: the state layout is a single vec4 at location 0.
    arrays = buffers.map((buffer) => {
      const vao = g.createVertexArray()!;
      g.bindVertexArray(vao);
      g.bindBuffer(g.ARRAY_BUFFER, buffer);
      g.enableVertexAttribArray(0);
      g.vertexAttribPointer(0, 4, g.FLOAT, false, FLOATS_PER_PARTICLE * 4, 0);
      return vao;
    });
    g.bindVertexArray(null);
    g.bindBuffer(g.ARRAY_BUFFER, null);

    // One feedback object per buffer, so binding never aliases a buffer that is also a vertex input.
    feedbacks = buffers.map((buffer) => {
      const feedback = g.createTransformFeedback()!;
      g.bindTransformFeedback(g.TRANSFORM_FEEDBACK, feedback);
      g.bindBufferBase(g.TRANSFORM_FEEDBACK_BUFFER, 0, buffer);
      // bindBufferBase also sets the generic binding; clear it so no buffer stays aliased.
      g.bindBuffer(g.TRANSFORM_FEEDBACK_BUFFER, null);
      return feedback;
    });
    g.bindTransformFeedback(g.TRANSFORM_FEEDBACK, null);

    emptyArray = g.createVertexArray()!;
    timer = createGpuTimer(g);
    read = 0;
    allocateTrails();
  }

  function allocateTrails() {
    const g = gl!;
    trails.forEach(({ texture, framebuffer }) => {
      g.deleteTexture(texture);
      g.deleteFramebuffer(framebuffer);
    });
    trails = [0, 1].map(() => {
      const texture = g.createTexture()!;
      g.bindTexture(g.TEXTURE_2D, texture);
      // Immutable storage: one allocation, validated once.
      g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, width, height);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      const framebuffer = g.createFramebuffer()!;
      g.bindFramebuffer(g.FRAMEBUFFER, framebuffer);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, texture, 0);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      return { texture, framebuffer };
    });
    g.bindFramebuffer(g.FRAMEBUFFER, null);
  }

  function present({ framebuffer }: (typeof trails)[number]) {
    const g = gl!;
    g.bindFramebuffer(g.READ_FRAMEBUFFER, framebuffer);
    g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null);
    g.blitFramebuffer(0, 0, width, height, 0, 0, width, height, g.COLOR_BUFFER_BIT, g.NEAREST);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
  }

  function destroy() {
    const g = gl!;
    [update, points, fade].forEach((program) => g.deleteProgram(program));
    buffers.forEach((buffer) => g.deleteBuffer(buffer));
    arrays.forEach((vao) => g.deleteVertexArray(vao));
    feedbacks.forEach((feedback) => g.deleteTransformFeedback(feedback));
    trails.forEach(({ texture, framebuffer }) => {
      g.deleteTexture(texture);
      g.deleteFramebuffer(framebuffer);
    });
    g.deleteVertexArray(emptyArray);
    timer?.dispose();
    trails = [];
  }

  // ── Context loss: the GPU process crashed, or the browser reclaimed memory. ──
  let patience: ReturnType<typeof setTimeout> | undefined;
  const onLost = (event: Event) => {
    event.preventDefault(); // Ask for a restore.
    lost = true;
    // A browser that has seen too many crashes grants none, and says nothing.
    clearTimeout(patience);
    patience = setTimeout(() => {
      failed = true;
      notify('failed');
    }, RESTORE_LIMIT);
  };
  const onRestored = () => {
    if (failed) return;
    clearTimeout(patience);
    // Everything from the lost context is already gone; forget it rather than delete it.
    trails = [];
    try {
      build();
    } catch {
      failed = true;
      notify('failed');
      return;
    }
    lost = false;
    notify('restored');
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  build();
  const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  const maxDimension = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, viewport[0], viewport[1]);

  return {
    api: 'webgl2',
    maxDimension,
    capacity,
    gpuTimer: timer !== null,
    get lost() {
      return lost;
    },
    watch(listener: (event: FieldRendererEvent) => void) {
      notify = listener;
      if (failed) listener('failed');
    },
    get count() {
      return count;
    },
    get resolution() {
      return [width, height] as const;
    },

    setCount(next: number) {
      count = Math.max(1, Math.min(capacity, next));
    },

    setColors(next: FieldColors) {
      colors = next;
    },

    setOpacity(next: number) {
      opacity = Math.max(0, Math.min(1, next));
    },

    // Trails restart on resize; the particles do not.
    resize(nextWidth: number, nextHeight: number) {
      const [w, h] = fitWithin(nextWidth, nextHeight, maxDimension);
      if (w === width && h === height) return;
      width = w;
      height = h;
      canvas.width = w;
      canvas.height = h;
      if (!lost) allocateTrails();
    },

    frame({ time, dt, pointer }: FrameInput): number | null {
      if (lost) return null;
      const g = gl!;
      const write = 1 - read;
      frameIndex = (frameIndex + 1) >>> 0;

      timer?.begin();

      // 1 · Simulate
      g.useProgram(update);
      g.uniform1f(u.update.u_time, time);
      g.uniform1f(u.update.u_dt, dt);
      g.uniform1f(u.update.u_aspect, width / height);
      g.uniform3f(u.update.u_pointer, pointer.x, pointer.y, pointer.strength);
      g.uniform2f(u.update.u_pointerVelocity, pointer.vx, pointer.vy);
      g.uniform1ui(u.update.u_frame, frameIndex);

      g.bindVertexArray(arrays[read]);
      g.bindTransformFeedback(g.TRANSFORM_FEEDBACK, feedbacks[write]);
      g.enable(g.RASTERIZER_DISCARD);
      g.beginTransformFeedback(g.POINTS);
      g.drawArrays(g.POINTS, 0, count);
      g.endTransformFeedback();
      g.disable(g.RASTERIZER_DISCARD);
      g.bindTransformFeedback(g.TRANSFORM_FEEDBACK, null);

      const [previous, target] = [trails[read], trails[write]];
      g.viewport(0, 0, width, height);

      // 2 · Persist — decay is per second, not per frame, so trails look the same at 60 and 120 Hz.
      g.bindFramebuffer(g.FRAMEBUFFER, target.framebuffer);
      g.disable(g.BLEND);
      g.useProgram(fade);
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, previous.texture);
      g.uniform1i(u.fade.u_previous, 0);
      g.uniform1f(u.fade.u_decay, Math.pow(look.persistence, dt));
      g.bindVertexArray(emptyArray);
      g.drawArrays(g.TRIANGLES, 0, 3);

      // 3 · Deposit
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
      g.useProgram(points);
      g.uniform1f(u.points.u_pointSize, pointSize(height));
      g.uniform1f(u.points.u_accentRatio, look.accentRatio);
      g.uniform3f(u.points.u_ink, ...colors.ink);
      g.uniform3f(u.points.u_accent, ...colors.accent);
      g.uniform1f(u.points.u_opacity, opacity);
      g.bindVertexArray(arrays[write]);
      g.drawArrays(g.POINTS, 0, count);

      present(target); // 4

      g.bindVertexArray(null);
      timer?.end();
      read = write;
      return timer?.poll() ?? null;
    },

    setPicture(pixels) {
      if (lost) return;
      gl.bindTexture(gl.TEXTURE_2D, trails[read].texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); // OpenGL counts rows from the bottom.
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      present(trails[read]);
    },

    async prepare({ glsl }) {
      const next = link(gl, glsl, updateFragment, ['v_state']);
      return () => {
        simulated = glsl;
        if (lost) return; // The next context is built with it.
        gl.deleteProgram(update);
        update = gl.isProgram(next) ? next : link(gl, glsl, updateFragment, ['v_state']); // Restored meanwhile.
        u = locate();
      };
    },

    contents: () => (lost ? null : { gl, buffer: buffers[read], trail: trails[read].framebuffer, frame: frameIndex }),

    dispose() {
      clearTimeout(patience);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (!lost) destroy();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
