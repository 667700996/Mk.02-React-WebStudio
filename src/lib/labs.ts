/** The six rooms in which this site's own engines can be tried, in the order in which they are shown. */
export const labs = [
  {
    href: '/exact',
    name: 'Where is it true?',
    about: 'Write a formula. The page draws it with a proof for every pixel, and marks the places where the usual way of drawing is wrong.',
    keywords: 'plot graph formula equation interval arithmetic math function curve exact zoom',
  },
  {
    href: '/decide',
    name: 'Is it possible?',
    about: 'Ask for a party, a covered board, the factors of a number. You get an example, or a proof that there is none.',
    keywords: 'sat solver proof logic prime factor ramsey puzzle decide',
  },
  {
    href: '/silicon',
    name: 'Can it fail?',
    about: 'Describe a chip and say what it must never do. The page finds the shortest way to break it, or proves that nothing can.',
    keywords: 'hardware circuit gates verilog hdl chip model checking induction waveform silicon',
  },
  {
    href: '/compile',
    name: 'Is it still the same?',
    about: 'Write a function and watch an optimiser at work. Each step is proven for every input, and so is a rule of your own, or refuted.',
    keywords: 'compiler optimiser optimizer ssa loop induction equivalence rewrite rule peephole division proof function',
  },
  {
    href: '/shader',
    name: 'Debug a shader',
    about: 'Paste a fragment shader and choose a pixel. Every line shows the number it had there. Pull at the picture, and the code follows.',
    keywords: 'glsl shadertoy fragment debugger pixel loop webgl paste own code bring',
  },
  {
    href: '/trace',
    name: 'Trace a particle',
    about: 'Follow one particle of the field above through the code that moves it, value by value, while the GPU goes on drawing.',
    keywords: 'gpu webgpu webgl wgsl glsl debugger particle field wasm shader',
  },
] as const;

export type LabAddress = (typeof labs)[number]['href'];
export const isLab = (path: string) => labs.some(({ href }) => href === path);
