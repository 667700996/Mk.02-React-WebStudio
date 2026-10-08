'use client';

import { formatBytes, formatMs, rate, useVitals, type Rating } from '@/lib/vitals';

const ratingLabel: Record<Rating, string> = {
  good: 'Good',
  'needs-improvement': 'Fair',
  poor: 'Poor',
};

/** The delivery contract, verified: field metrics from the visitor's own session. */
export default function LiveVitals() {
  const vitals = useVitals();

  const cells = [
    {
      label: 'Largest paint',
      metric: 'LCP',
      value: formatMs(vitals.lcp),
      rating: vitals.lcp === null ? null : rate('lcp', vitals.lcp),
    },
    {
      label: 'Layout shift',
      metric: 'CLS',
      value: vitals.cls === null ? '—' : vitals.cls.toFixed(3),
      rating: vitals.cls === null ? null : rate('cls', vitals.cls),
    },
    {
      label: 'Interaction',
      metric: 'INP',
      value: formatMs(vitals.inp),
      pending: vitals.inp === null ? 'Awaiting input' : null,
      rating: vitals.inp === null ? null : rate('inp', vitals.inp),
    },
    {
      label: 'JavaScript',
      metric: 'Compressed',
      value: formatBytes(vitals.jsBytes),
      rating: null,
    },
  ];

  return (
    <section className="vitals" aria-labelledby="vitals-title">
      <div className="vitals__head t-meta">
        <h3 id="vitals-title">Measured on your visit — not a claim</h3>
        <span className="kbd-hint">
          Press <kbd>P</kbd> for the live monitor
        </span>
      </div>
      <dl className="vitals__grid">
        {cells.map((cell) => (
          <div key={cell.metric} data-rating={cell.rating ?? undefined}>
            <dt className="t-meta">
              {cell.label} <span>{cell.metric}</span>
            </dt>
            <dd>
              <span className="vitals__value">{cell.value}</span>
              {cell.rating && <span className="vitals__rating t-meta">{ratingLabel[cell.rating]}</span>}
              {'pending' in cell && cell.pending && <span className="t-meta">{cell.pending}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
