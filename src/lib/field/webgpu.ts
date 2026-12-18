/// <reference types="@webgpu/types" />

/**
 * # Field renderer, WebGPU
 *
 * The preferred backend. One command buffer per frame, three steps:
 *
 * 1. **Simulate** — a compute pass updates every particle in place, 256 per workgroup.
 * 2. **Persist and deposit** — one render pass: a fullscreen triangle dims last frame's trail
 *    into the other trail texture, then instanced quads draw the particles on top.
 * 3. **Present** — the trail texture is copied straight into the canvas's swap-chain texture.
 *
 * GPU time comes from `timestamp-query`, written at the start of the compute pass and the end
 * of the render pass. If the device is lost — a driver reset, a GPU process crash — a new one
 * is requested and every resource rebuilt; the page never notices beyond a blink.
 */

import { look, pointSize, type FieldColors, type FieldRenderer, type FrameInput } from './backend.ts';
import { fade, LOOK_UNIFORM_SIZE, points, simulate, SIMULATION_UNIFORM_SIZE } from './wgsl.ts';

type Canvas = HTMLCanvasElement | OffscreenCanvas;

const WORKGROUP = 256;

type Resources = {
  device: GPUDevice;
  context: GPUCanvasContext;
  format: GPUTextureFormat;
  particles: GPUBuffer;
  simulation: GPUBuffer;
  look: GPUBuffer;
  decay: GPUBuffer;
  compute: GPUComputePipeline;
  computeGroup: GPUBindGroup;
  draw: GPURenderPipeline;
  drawGroup: GPUBindGroup;
  fade: GPURenderPipeline;
  trails: GPUTexture[];
  fadeGroups: GPUBindGroup[];
  timing: { set: GPUQuerySet; resolve: GPUBuffer; read: GPUBuffer } | null;
};

function seed(capacity: number) {
  const data = new Float32Array(capacity * 4);
  for (let i = 0; i < data.length; i++) data[i] = Math.random();
  return data;
}

/**
 * Resolves to a renderer, or to null when WebGPU is absent or declines — in which case the
 * canvas is untouched (no context was taken) and WebGL2 can still have it.
 */
export async function createWebGPURenderer(canvas: Canvas, capacity: number): Promise<FieldRenderer | null> {
  const gpu = (globalThis.navigator as Navigator | undefined)?.gpu;
  if (!gpu) return null;

  const acquire = async () => {
    const adapter = await gpu.requestAdapter({ powerPreference: 'low-power' });
    if (!adapter) return null;
    const timestamps = adapter.features.has('timestamp-query');
    const device = await adapter.requestDevice({ requiredFeatures: timestamps ? ['timestamp-query'] : [] });
    return { device, timestamps };
  };

  const first = await acquire().catch(() => null);
  if (!first) return null;
  // Only now take the context: once a canvas has a WebGPU context it can never have a WebGL one.
  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!context) {
    first.device.destroy();
    return null;
  }

  const format = gpu.getPreferredCanvasFormat();
  let width = 1;
  let height = 1;
  let count = Math.min(capacity, 16_384);
  let colors: FieldColors = { ink: [0.07, 0.07, 0.07], accent: [1, 0.31, 0] };
  let opacity = 0.1;
  let frameIndex = 0;
  let read = 0;
  let lost = false;
  let disposed = false;
  let gpuMs: number | null = null;
  let timingPending = false;
  let r: Resources;

  const simulationData = new ArrayBuffer(SIMULATION_UNIFORM_SIZE);
  const simulationF32 = new Float32Array(simulationData);
  const simulationU32 = new Uint32Array(simulationData);
  const lookData = new Float32Array(LOOK_UNIFORM_SIZE / 4);
  const decayData = new Float32Array(4);

  function allocateTrails(device: GPUDevice) {
    const trails = [0, 1].map(() =>
      device.createTexture({
        size: [width, height],
        format,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
      }),
    );
    return trails;
  }

  function fadeGroupsFor(device: GPUDevice, pipeline: GPURenderPipeline, trails: GPUTexture[], decay: GPUBuffer) {
    return trails.map((texture) =>
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: texture.createView() },
          { binding: 1, resource: { buffer: decay } },
        ],
      }),
    );
  }

  function build(device: GPUDevice, timestamps: boolean): Resources {
    context!.configure({
      device,
      format,
      alphaMode: 'premultiplied',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST,
    });

    const particles = device.createBuffer({ size: capacity * 16, usage: GPUBufferUsage.STORAGE, mappedAtCreation: true });
    new Float32Array(particles.getMappedRange()).set(seed(capacity));
    particles.unmap();

    const uniform = (size: number) => device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const simulation = uniform(SIMULATION_UNIFORM_SIZE);
    const lookBuffer = uniform(LOOK_UNIFORM_SIZE);
    const decay = uniform(16);

    const compute = device.createComputePipeline({
      layout: 'auto',
      compute: { module: device.createShaderModule({ code: simulate }), entryPoint: 'main' },
    });
    const computeGroup = device.createBindGroup({
      layout: compute.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: simulation } },
        { binding: 1, resource: { buffer: particles } },
      ],
    });

    const pointsModule = device.createShaderModule({ code: points });
    const draw = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: pointsModule, entryPoint: 'vertexMain' },
      fragment: {
        module: pointsModule,
        entryPoint: 'fragmentMain',
        targets: [
          {
            format,
            // Premultiplied "over".
            blend: {
              color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
              alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
            },
          },
        ],
      },
      primitive: { topology: 'triangle-strip' },
    });
    const drawGroup = device.createBindGroup({
      layout: draw.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: particles } },
        { binding: 1, resource: { buffer: lookBuffer } },
      ],
    });

    const fadeModule = device.createShaderModule({ code: fade });
    const fadePipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: fadeModule, entryPoint: 'vertexMain' },
      fragment: { module: fadeModule, entryPoint: 'fragmentMain', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });

    const trails = allocateTrails(device);
    const timing = timestamps
      ? {
          set: device.createQuerySet({ type: 'timestamp', count: 2 }),
          resolve: device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
          read: device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }),
        }
      : null;

    return {
      device,
      context: context!,
      format,
      particles,
      simulation,
      look: lookBuffer,
      decay,
      compute,
      computeGroup,
      draw,
      drawGroup,
      fade: fadePipeline,
      trails,
      fadeGroups: fadeGroupsFor(device, fadePipeline, trails, decay),
      timing,
    };
  }

  /** On loss, start over with a fresh device — unless the loss was ours. */
  function watch(device: GPUDevice) {
    void device.lost.then(async (info) => {
      if (disposed || info.reason === 'destroyed') return;
      lost = true;
      const next = await acquire().catch(() => null);
      if (!next || disposed) return;
      r = build(next.device, next.timestamps);
      timingPending = false;
      watch(next.device);
      lost = false;
    });
  }

  r = build(first.device, first.timestamps);
  watch(first.device);

  return {
    api: 'webgpu',
    capacity,
    get gpuTimer() {
      return r.timing !== null;
    },
    get lost() {
      return lost;
    },
    get count() {
      return count;
    },
    get resolution() {
      return [width, height] as const;
    },

    setCount(next) {
      count = Math.max(1, Math.min(capacity, next));
    },
    setColors(next) {
      colors = next;
    },
    setOpacity(next) {
      opacity = Math.max(0, Math.min(1, next));
    },

    resize(nextWidth, nextHeight) {
      const w = Math.max(1, Math.round(nextWidth));
      const h = Math.max(1, Math.round(nextHeight));
      if (w === width && h === height) return;
      width = w;
      height = h;
      canvas.width = w;
      canvas.height = h;
      if (lost) return;
      r.trails.forEach((texture) => texture.destroy());
      r.trails = allocateTrails(r.device);
      r.fadeGroups = fadeGroupsFor(r.device, r.fade, r.trails, r.decay);
    },

    frame({ time, dt, pointer }: FrameInput) {
      if (lost || disposed) return null;
      const { device } = r;
      const write = 1 - read;
      frameIndex = (frameIndex + 1) >>> 0;

      simulationF32[0] = time;
      simulationF32[1] = dt;
      simulationF32[2] = width / height;
      simulationU32[3] = count;
      simulationF32.set([pointer.x, pointer.y, pointer.strength, 0, pointer.vx, pointer.vy, 0, 0], 4);
      simulationU32[12] = frameIndex;
      device.queue.writeBuffer(r.simulation, 0, simulationData);

      lookData.set([...colors.ink, 1, ...colors.accent, 1, width, height, opacity, pointSize(height), look.accentRatio]);
      device.queue.writeBuffer(r.look, 0, lookData);
      decayData[0] = Math.pow(look.persistence, dt);
      decayData[1] = look.floor;
      device.queue.writeBuffer(r.decay, 0, decayData);

      const timed = r.timing !== null && !timingPending;
      const encoder = device.createCommandEncoder();

      const compute = encoder.beginComputePass(
        timed ? { timestampWrites: { querySet: r.timing!.set, beginningOfPassWriteIndex: 0 } } : undefined,
      );
      compute.setPipeline(r.compute);
      compute.setBindGroup(0, r.computeGroup);
      compute.dispatchWorkgroups(Math.ceil(count / WORKGROUP));
      compute.end();

      const pass = encoder.beginRenderPass({
        colorAttachments: [
          { view: r.trails[write].createView(), loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store' },
        ],
        ...(timed && { timestampWrites: { querySet: r.timing!.set, endOfPassWriteIndex: 1 } }),
      });
      pass.setPipeline(r.fade);
      pass.setBindGroup(0, r.fadeGroups[read]);
      pass.draw(3);
      pass.setPipeline(r.draw);
      pass.setBindGroup(0, r.drawGroup);
      pass.draw(4, count);
      pass.end();

      encoder.copyTextureToTexture({ texture: r.trails[write] }, { texture: r.context.getCurrentTexture() }, [width, height]);

      if (timed) {
        const timing = r.timing!;
        encoder.resolveQuerySet(timing.set, 0, 2, timing.resolve, 0);
        encoder.copyBufferToBuffer(timing.resolve, 0, timing.read, 0, 16);
      }

      device.queue.submit([encoder.finish()]);
      read = write;

      if (timed) {
        const timing = r.timing!;
        timingPending = true;
        timing.read
          .mapAsync(GPUMapMode.READ)
          .then(() => {
            const [start, end] = new BigUint64Array(timing.read.getMappedRange());
            // Timestamps may be quantised or, rarely, out of order; keep only sane intervals.
            if (end > start) gpuMs = Number(end - start) / 1e6;
            timing.read.unmap();
          })
          .catch(() => {})
          .finally(() => {
            timingPending = false;
          });
      }

      return gpuMs;
    },

    dispose() {
      disposed = true;
      r.context.unconfigure();
      r.device.destroy();
    },
  };
}
