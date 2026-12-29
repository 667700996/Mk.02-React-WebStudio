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
  /** What the page runs: the module's shaders for one particle, or a shader that its readers may break. */
  live?: 'glsl' | 'wgsl' | 'faults';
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
    live: 'wgsl',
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
    live: 'glsl',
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
    slug: 'shader-lexer',
    path: 'src/lib/shader/lexer.ts',
    title: 'Shader lexer',
    summary: 'One tokeniser for GLSL and WGSL that never loses its place: every token keeps its offsets into the source.',
    topics: ['Compilers', 'Parsing'],
  },
  {
    slug: 'shader-ir',
    path: 'src/lib/shader/ir.ts',
    title: 'Shader IR',
    summary: 'The typed tree both shader languages reduce to, and both execution engines run.',
    topics: ['Compilers', 'Types'],
  },
  {
    slug: 'shader-expressions',
    path: 'src/lib/shader/expressions.ts',
    title: 'Shader expressions',
    summary: 'Precedence climbing with types: parsing and checking in one pass, with WGSL’s abstract literals folded exactly.',
    topics: ['Compilers', 'Type systems'],
  },
  {
    slug: 'shader-interpret',
    path: 'src/lib/shader/interpret.ts',
    title: 'Shader interpreter',
    summary: 'Runs one shader invocation in the GPU’s own 32-bit arithmetic and records every value with what it came from.',
    topics: ['Interpreters', 'Numerical methods', 'Debugging'],
  },
  {
    slug: 'shader-slice',
    path: 'src/lib/shader/slice.ts',
    title: 'Why is it that?',
    summary: 'Dynamic slicing, component by component: everything that had a part in one value, and nothing that did not.',
    topics: ['Program analysis', 'Debugging'],
  },
  {
    slug: 'shader-wasm',
    path: 'src/lib/shader/wasm.ts',
    title: 'Shader to WebAssembly',
    summary: 'A code generator from the shader tree to WebAssembly bytes: four invocations in lockstep, one to a SIMD lane, with masks for branches.',
    topics: ['Compilers', 'WebAssembly', 'SIMD'],
  },
  {
    slug: 'trace-twin',
    path: 'src/lib/trace/twin.ts',
    title: 'Twin',
    summary: 'The particle field a second time, on the CPU, from the same shader source: readable at any moment, and able to run ahead.',
    topics: ['Simulation', 'Verification'],
  },
  {
    slug: 'trace-session',
    path: 'src/lib/trace/session.ts',
    title: 'Trace session',
    summary: 'GPU and twin side by side in fixed steps, with the GPU’s memory read back twice a second to keep score.',
    topics: ['Scheduling', 'Measurement'],
  },
  {
    slug: 'trace-picture',
    path: 'src/lib/trace/picture.ts',
    title: 'Picture',
    summary: 'Why a pixel is the colour it is: the drawing shaders run again, with the rasteriser, the blending and the bytes between them written out.',
    topics: ['Rasterisation', 'Verification'],
  },
  {
    slug: 'trace-faults',
    path: 'src/lib/trace/faults.ts',
    title: 'Break the shader',
    summary: 'How good is the test that holds two shaders together? Break one here, and see how soon a random particle gives it away.',
    topics: ['Testing', 'Verification'],
    live: 'faults',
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
    path: 'src/lib/property.ts',
    title: 'Property testing',
    summary: 'A dependency-free property-based testing harness: seeded cases, and failures shrunk by replaying fewer and smaller random numbers.',
    topics: ['Testing'],
  },
];

export const findSourceModule = (slug: string) => sourceModules.find((entry) => entry.slug === slug);
