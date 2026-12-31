export const practice = [
  {
    number: '01',
    title: 'Frame the right problem',
    body: 'Reduce ambiguity before adding interface. The narrative, user model, and success signal are designed together.',
    detail: 'Direction · Product strategy · IA',
  },
  {
    number: '02',
    title: 'Prototype the behaviour',
    body: 'Motion, hierarchy, and edge cases become executable early—where they can be felt, tested, and improved.',
    detail: 'Interaction · Motion · Prototyping',
  },
  {
    number: '03',
    title: 'Build the system beneath it',
    body: 'Tokens, components, content models, and performance budgets keep the experience coherent after launch.',
    detail: 'Frontend architecture · Design systems',
  },
] as const;

export const deliveryContract = [
  { label: 'Rendering', value: 'Progressive by default', detail: 'Useful without WebGL or motion' },
  { label: 'Interaction', value: 'Input-agnostic', detail: 'Keyboard, touch, pointer' },
  { label: 'Motion', value: 'Frame-budgeted', detail: 'Transform-led, reduced-motion safe' },
  { label: 'Accessibility', value: 'Structural', detail: 'Semantic HTML, visible focus' },
  { label: 'Content', value: 'Composable', detail: 'Typed models, durable narratives' },
  { label: 'Quality', value: 'Measured', detail: 'Build, lint, responsive review' },
] as const;

export const stack = [
  'Product thinking',
  'Interaction systems',
  'Creative engineering',
  'Frontend architecture',
  'Motion direction',
  'Performance design',
] as const;

export const practiceAreas = ['Direction', 'Experience', 'Engineering', 'Systems'] as const;

/** Claims on the home page that link to what makes them true. */
export const proofs = [
  {
    figure: '65,536',
    unit: 'particles',
    title: 'A GPU field, off the main thread',
    body: 'Curl-noise advection in a WebGPU compute shader — or WebGL2 transform feedback — rendered from a worker on an OffscreenCanvas.',
    href: '/source/field-webgpu',
    link: 'Read the source',
  },
  {
    figure: '1',
    unit: 'pixel, every value',
    title: 'A debugger for shaders',
    body: 'Choose a pixel and read what every line of its shader computed there. The compiler behind it was written for this site’s own field, and takes a shader of yours as well.',
    href: '/shader',
    link: 'Debug a shader',
  },
  {
    figure: '0',
    unit: 'JS per frame',
    title: 'Springs compiled to CSS',
    body: 'Damped oscillators solved in closed form at build time and reduced to the fewest linear() stops within 0.2%.',
    href: '/source/spring',
    link: 'Read the source',
  },
  {
    figure: '5',
    unit: 'quality tiers',
    title: 'A governor, not a guess',
    body: 'Learns the panel’s refresh rate and converges on the richest tier the device sustains, with exponential backoff.',
    href: '/source/field-governor',
    link: 'Read the source',
  },
] as const;
