export type PortfolioProject = {
  slug: string;
  index: string;
  title: string;
  type: string;
  year: string;
  context: string;
  role: string;
  tags: string[];
  accent: 'acid' | 'violet' | 'blue';
  description: string;
  challenge: string;
  idea: string;
  /** What exists: the interactive study at the top of the case page, and no more than that. */
  study: string;
  principles: Array<{ number: string; title: string; body: string }>;
  /** What the concept proposes beyond that study. */
  system: string[];
};

export const portfolioProjects: PortfolioProject[] = [
  {
    slug: 'halo',
    index: '01',
    title: 'HALO',
    type: 'Spatial Mission Interface',
    year: '2026',
    context: 'Independent concept',
    role: 'Direction · Product · Engineering',
    tags: ['Art direction', 'Motion', 'Product'],
    accent: 'acid',
    description: 'A spatial interface that turns orbital infrastructure into a calm, explorable universe.',
    challenge:
      'Mission tools are dense by necessity, but density should not create hesitation. The challenge is to help an operator understand state, urgency, and spatial relationships without flattening a complex system into another dashboard.',
    idea:
      'Treat orbit as the primary navigation model. Every object, alert, and forecast is placed inside one continuous spatial language, so orientation becomes instinctive and detail remains one gesture away.',
    study:
      'HALO is a concept. What exists is the study at the top of this page: three satellites on tilted orbits, the outer ones slower, with the inclination and the time scale left open. Its altitude and velocity are sample figures.',
    principles: [
      { number: '01', title: 'Orientation before information', body: 'The scene establishes position and priority before exposing controls.' },
      { number: '02', title: 'Motion carries meaning', body: 'Velocity, pulse, and depth communicate state without decorative animation.' },
      { number: '03', title: 'Complexity on demand', body: 'Progressive disclosure keeps expert detail present but never competing.' },
    ],
    system: ['Orbital camera grammar', 'Detail that adapts to the device', 'Mission-state tokens', 'Keyboard command layer'],
  },
  {
    slug: 'flux',
    index: '02',
    title: 'FLUX',
    type: 'Generative Identity Engine',
    year: '2026',
    context: 'Independent concept',
    role: 'Brand · Motion · Creative code',
    tags: ['Brand system', 'Motion', 'Realtime'],
    accent: 'violet',
    description: 'A living identity that continuously recomposes itself from sound, movement, and audience.',
    challenge:
      'Generative brands often produce novelty without recognition. The task is to create a system that could change continuously and still feel authored, coherent, and unmistakably itself.',
    idea:
      'Build identity from constraints, not fixed assets. Type, colour, tempo, and spatial behaviour live inside a controlled grammar whose parameters react to sound and context in real time.',
    study:
      'FLUX is a concept. What exists is the wordmark at the top of this page: four letters on one variable weight axis, moved by a travelling wave or by the pointer, with tempo, amplitude, and phase left open. It does not listen to sound.',
    principles: [
      { number: '01', title: 'Recognition through behaviour', body: 'A consistent rhythm can be more ownable than a fixed arrangement.' },
      { number: '02', title: 'Designed unpredictability', body: 'Every parameter has boundaries that protect the identity under stress.' },
      { number: '03', title: 'One engine, many surfaces', body: 'The same logic is meant to scale from a favicon pulse to a room-sized canvas.' },
    ],
    system: ['Audio-reactive motion', 'Variable typography', 'Seeded composition engine', 'Export-ready capture mode'],
  },
  {
    slug: 'axiom',
    index: '03',
    title: 'AXIOM',
    type: 'Explainable Intelligence Lab',
    year: '2026',
    context: 'Independent concept',
    role: 'Strategy · UX · Frontend architecture',
    tags: ['Experience', 'Strategy', 'Development'],
    accent: 'blue',
    description: 'Complex machine intelligence translated into a tactile, legible, and deeply human experience.',
    challenge:
      'AI interfaces often hide complexity behind a chat box. That simplicity is useful until the user needs to understand sources, compare alternatives, or challenge the system’s reasoning.',
    idea:
      'Make intelligence navigable. Responses unfold as a visible reasoning landscape with sources, confidence, and alternatives organised into clear layers rather than buried behind modal UI.',
    study:
      'AXIOM is a concept. What exists is the map at the top of this page: six sources, four reasoning steps, and one answer, with one path lit at a time. No model stands behind it, and its confidence values are sample figures.',
    principles: [
      { number: '01', title: 'Calm at the surface', body: 'The answer remains readable even when the underlying system is complex.' },
      { number: '02', title: 'Provenance is interaction', body: 'Sources are not footnotes; they are part of how a conclusion is explored.' },
      { number: '03', title: 'Trust through reversibility', body: 'Every transformation can be inspected, compared, and rolled back.' },
    ],
    system: ['Reasoning map', 'Source provenance layer', 'Command-first workflow', 'Progressive disclosure model'],
  },
];

export function getPortfolioProject(slug: string) {
  return portfolioProjects.find((project) => project.slug === slug);
}
