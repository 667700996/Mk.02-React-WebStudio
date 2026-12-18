/**
 * The modules worth reading, in reading order. Each is rendered at /source/[slug] straight
 * from the file on disk at build time — the page cannot drift from the code it describes.
 */
export type SourceModule = {
  slug: string;
  path: string;
  title: string;
  summary: string;
  topics: string[];
};

export const sourceModules: SourceModule[] = [
  {
    slug: 'spring',
    path: 'src/lib/spring.ts',
    title: 'Spring',
    summary: 'A damped harmonic oscillator solved in closed form, then compiled into the fewest CSS linear() stops within tolerance.',
    topics: ['Physics', 'Numerical methods', 'CSS'],
  },
  {
    slug: 'field-backend',
    path: 'src/lib/field/backend.ts',
    title: 'Field backend',
    summary: 'The contract both GPU backends meet, so the loop and governor never know which API is drawing.',
    topics: ['Architecture', 'Interfaces'],
  },
  {
    slug: 'field-webgpu',
    path: 'src/lib/field/webgpu.ts',
    title: 'WebGPU renderer',
    summary: 'In-place compute simulation, a single render pass, timestamp queries, and recovery from device loss.',
    topics: ['WebGPU', 'Compute', 'Resilience'],
  },
  {
    slug: 'field-wgsl',
    path: 'src/lib/field/wgsl.ts',
    title: 'WGSL shaders',
    summary: 'The simulation restated for WebGPU: curl noise in a compute shader, instanced quads instead of points.',
    topics: ['WGSL', 'GPU'],
  },
  {
    slug: 'field-select',
    path: 'src/lib/field/select.ts',
    title: 'Backend selection',
    summary: 'WebGPU first, WebGL2 second — without ever locking a canvas to the API that then declines.',
    topics: ['Progressive enhancement'],
  },
  {
    slug: 'field-shaders',
    path: 'src/lib/field/shaders.ts',
    title: 'GLSL shaders',
    summary: 'The WebGL2 fallback in GLSL ES 3.00: curl-noise advection by transform feedback, PCG hashing, persistence without 8-bit ghosting.',
    topics: ['GPU', 'GLSL', 'Fluid'],
  },
  {
    slug: 'field-renderer',
    path: 'src/lib/field/renderer.ts',
    title: 'WebGL2 renderer',
    summary: 'The fallback in raw WebGL2: ping-pong buffers, four passes, GPU timer queries, and recovery from context loss.',
    topics: ['WebGL2', 'GPU timing', 'Resilience'],
  },
  {
    slug: 'field-governor',
    path: 'src/lib/field/governor.ts',
    title: 'Quality governor',
    summary: 'Learns the display’s refresh rate and converges on the richest sustainable tier, with exponential backoff.',
    topics: ['Control systems', 'Performance'],
  },
  {
    slug: 'field-loop',
    path: 'src/lib/field/loop.ts',
    title: 'Field loop',
    summary: 'Thread-agnostic frame loop: the same code drives the worker and the main-thread fallback.',
    topics: ['Scheduling', 'Architecture'],
  },
  {
    slug: 'field-protocol',
    path: 'src/lib/field/protocol.ts',
    title: 'Field protocol',
    summary: 'Discriminated unions for every message across the worker boundary, checked for exhaustiveness.',
    topics: ['Types', 'Concurrency'],
  },
  {
    slug: 'view-transitions',
    path: 'src/components/ViewTransitions.tsx',
    title: 'View transitions',
    summary: 'Holds the View Transitions API open across an App Router navigation, so shared elements morph.',
    topics: ['React', 'Navigation'],
  },
  {
    slug: 'vitals',
    path: 'src/lib/vitals.ts',
    title: 'Web vitals',
    summary: 'LCP, CLS session windows, INP and Long Animation Frames from raw PerformanceObservers, in one store.',
    topics: ['Measurement', 'Browser APIs'],
  },
  {
    slug: 'fuzzy',
    path: 'src/lib/fuzzy.ts',
    title: 'Fuzzy match',
    summary: 'The command menu’s ranking: subsequence matching that rewards word starts and runs.',
    topics: ['Search', 'Algorithms'],
  },
  {
    slug: 'literate',
    path: 'src/lib/literate.ts',
    title: 'Literate',
    summary: 'The renderer of these pages, rendered by itself: comment-to-prose parsing and a template-literal lexer.',
    topics: ['Parsing', 'Meta'],
  },
  {
    slug: 'property',
    path: 'tests/support/property.ts',
    title: 'Property testing',
    summary: 'A dependency-free property-based testing harness with seeded, replayable failures.',
    topics: ['Testing'],
  },
];

export const findSourceModule = (slug: string) => sourceModules.find((entry) => entry.slug === slug);
