export const practice = [
  {
    number: '01',
    title: 'Frame the right problem',
    body: 'Reduce ambiguity before adding interface. The narrative, user model, and success signal are designed together.',
    detail: 'Direction · Product strategy · IA',
  },
  {
    number: '02',
    title: 'Prototype the behavior',
    body: 'Motion, hierarchy, and edge cases become executable early—where a team can feel them, test them, and improve them.',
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
