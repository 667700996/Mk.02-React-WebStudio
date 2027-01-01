import { INSIDE, type Account } from '@/exact/plot/account';
import { PARTS } from '@/exact/plot/machine';
import { ALL, NOTHING, OPEN, PART } from '@/exact/plot/settle';

/** The small pixels of one kind, as one shape: a rectangle for each run in a row. */
function shapeOf(inside: Uint8Array, verdict: number): string {
  let shape = '';
  for (let y = 0; y < INSIDE; y++) {
    for (let x = 0; x < INSIDE; x++) {
      if (inside[y * INSIDE + x] !== verdict) continue;
      const from = x;
      while (x < INSIDE && inside[y * INSIDE + x] === verdict) x += 1;
      shape += `M${from} ${y}h${x - from}v1h${from - x}z`;
    }
  }
  return shape;
}

/** One pixel, sixty-four times as large, with everything that its proof rests on. */
export default function Loupe({ account: { inside, boxes, points, verdict } }: { account: Account }) {
  const place = (part: number) => (part / PARTS) * INSIDE;
  return (
    <svg className="loupe" viewBox={`0 0 ${INSIDE} ${INSIDE}`} role="img" aria-label="The pixel from close by, with the places that its proof speaks of.">
      <rect className="loupe__pixel" width={INSIDE} height={INSIDE} />
      {inside && (
        <>
          <path className="loupe__all" d={shapeOf(inside, ALL)} />
          <path className="loupe__open" d={shapeOf(inside, OPEN)} />
          <path className="loupe__part" d={shapeOf(inside, PART)} />
        </>
      )}
      {boxes.map(([left, top, right, bottom], i) => (
        <rect key={i} className="loupe__box" data-verdict={verdict === NOTHING ? 'nothing' : undefined} x={place(left)} y={place(top)} width={place(right - left)} height={place(bottom - top)} />
      ))}
      {points.map(({ at: [x, y], sign }, i) => (
        <g key={i} className="loupe__point" transform={`translate(${place(x)} ${place(y)})`}>
          <circle r="3.6" />
          <text textAnchor="middle" dominantBaseline="central">{sign}</text>
        </g>
      ))}
    </svg>
  );
}
