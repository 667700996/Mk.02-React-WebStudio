'use client';

import { useEffect, useRef, useState } from 'react';

const scale = [
  { className: 't-display', name: 'Display', sample: 'Inevitable.' },
  { className: 't-h1', name: 'Heading 1', sample: 'Clarity is craft.' },
  { className: 't-h2', name: 'Heading 2', sample: 'Beauty should survive production.' },
  { className: 't-h3', name: 'Heading 3', sample: 'Frame the right problem' },
  { className: 't-lead', name: 'Lead', sample: 'Strategy, interface, motion, and code resolved as one system.' },
  { className: 't-body', name: 'Body', sample: 'Every experience is designed against a delivery contract.' },
  { className: 't-meta', name: 'Meta', sample: 'Independent R&D · 2026' },
] as const;

/** Fluid type, shown as the sizes it actually resolves to at this viewport. */
export default function TypeSpecimen() {
  const refs = useRef<Array<HTMLParagraphElement | null>>([]);
  const [metrics, setMetrics] = useState<string[]>([]);

  useEffect(() => {
    const measure = () =>
      setMetrics(
        refs.current.map((element) => {
          if (!element) return '';
          const style = getComputedStyle(element);
          const size = parseFloat(style.fontSize);
          const lineHeight = parseFloat(style.lineHeight) / size;
          const tracking = parseFloat(style.letterSpacing) / size;
          return `${Math.round(size)}px / ${Number.isFinite(lineHeight) ? lineHeight.toFixed(2) : 'normal'} / ${
            Number.isFinite(tracking) ? `${(tracking * 1000).toFixed(0)}‰` : '0'
          }`;
        }),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);

  return (
    <ol className="specimen">
      {scale.map((step, index) => (
        <li key={step.className}>
          <div className="specimen__meta t-meta">
            <span>{step.name}</span>
            <code>.{step.className}</code>
            <span className="specimen__size">{metrics[index] || '…'}</span>
          </div>
          <p
            ref={(node) => {
              refs.current[index] = node;
            }}
            className={step.className}
          >
            {step.sample}
          </p>
        </li>
      ))}
    </ol>
  );
}
