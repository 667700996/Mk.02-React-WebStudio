import type { Grasp } from '@/lib/trace/hand';
import { spell } from '@/lib/trace/numbers';

/** What is held in the picture: a knob with an arrow on either side of the way it can go, and the number that follows. */
export default function Grip({ grasp: { place: [x, y], angle, phase, handles, chosen } }: { grasp: Grasp }) {
  const literal = handles?.find(({ index }) => index === chosen)?.literal;
  return (
    <span className="grip" aria-hidden="true" data-phase={phase} data-idle={!literal || undefined} style={{ left: `${x * 100}%`, top: `${(1 - y) * 100}%` }}>
      <i style={{ rotate: `${angle}deg` }} />
      {literal && <b data-side={x > 0.75 ? 'left' : undefined}>{spell(literal.value, literal)}</b>}
    </span>
  );
}
