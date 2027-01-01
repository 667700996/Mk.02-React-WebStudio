import type { Field } from '@/components/trace/useSession';
import { count, formatPixels } from '@/lib/trace/annotate';

/** How well the twin and the GPU agree, and how well the twin foretells. */
export default function TraceFigures({ field: { landing, agreement } }: { field: Field }) {
  const figures = [
    ['Forecast missed by', landing && formatPixels(landing.distance)],
    ['Half of the particles within', agreement && formatPixels(agreement.score.median)],
    ['99% of particles within', agreement && formatPixels(agreement.score.p99)],
    ['Frames since the same start', agreement && count(agreement.steps)],
  ];
  return (
    <dl className="trace__proof">
      {figures.map(([label, value]) => (
        <div key={label}>
          <dt className="t-meta">{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
