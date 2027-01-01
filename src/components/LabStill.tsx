import { HEIGHT, WIDTH, type Still } from '@/lib/labStills';

/** What an engine of this site found while the site was built. */
export default function LabStill({ still: { says, marks, words } }: { still: Still }) {
  return (
    <svg className="lab-still" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={says}>
      {marks.map((mark, i) => (mark.as === 'own'
        ? <path key={i} d={mark.path} fill={mark.colour} shapeRendering="crispEdges" />
        : <path key={i} d={mark.path} data-as={mark.as} data-filled={mark.isFilled} />))}
      {words?.map(({ x, y, text }, i) => <text key={i} x={x} y={y} dy="0.36em">{text}</text>)}
    </svg>
  );
}
