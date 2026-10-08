'use client';

import { useEffect, useState } from 'react';
import { hasModifier, isTypingContext } from '@/lib/keyboard';
import { toggleOverlay, useOverlays } from '@/lib/overlays';
import { formatBytes, formatMs, rate, useVitals } from '@/lib/vitals';

const SAMPLES = 48;

function useFrameRate(active: boolean) {
  const [samples, setSamples] = useState<number[]>([]);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let frames = 0;
    let windowStart = performance.now();

    const tick = (now: number) => {
      frames += 1;
      if (now - windowStart >= 250) {
        const fps = (frames * 1000) / (now - windowStart);
        setSamples((current) => [...current.slice(-(SAMPLES - 1)), fps]);
        frames = 0;
        windowStart = now;
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);

  return samples;
}

function Sparkline({ samples }: { samples: number[] }) {
  const max = 70;
  const points = samples
    .map((value, index) => `${(index / (SAMPLES - 1)) * 120},${24 - (Math.min(value, max) / max) * 24}`)
    .join(' ');
  return (
    <svg className="hud__spark" viewBox="0 0 120 24" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2="120" y1={24 - (60 / max) * 24} y2={24 - (60 / max) * 24} />
      {samples.length > 1 && <polyline points={points} />}
    </svg>
  );
}

function PerformanceHud() {
  const vitals = useVitals();
  const samples = useFrameRate(true);
  const [nodes, setNodes] = useState(0);
  const fps = samples.length ? samples[samples.length - 1] : null;

  useEffect(() => {
    const count = () => setNodes(document.getElementsByTagName('*').length);
    count();
    const interval = window.setInterval(count, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const rows: Array<[string, string, string | undefined]> = [
    ['LCP', formatMs(vitals.lcp), vitals.lcp === null ? undefined : rate('lcp', vitals.lcp)],
    ['CLS', vitals.cls === null ? '—' : vitals.cls.toFixed(3), vitals.cls === null ? undefined : rate('cls', vitals.cls)],
    ['INP', vitals.inp === null ? 'interact…' : formatMs(vitals.inp), vitals.inp === null ? undefined : rate('inp', vitals.inp)],
    ['TTFB', formatMs(vitals.ttfb), vitals.ttfb === null ? undefined : rate('ttfb', vitals.ttfb)],
    ['JS', formatBytes(vitals.jsBytes), undefined],
    ['DOM', `${nodes} nodes`, undefined],
  ];

  return (
    <aside className="hud" aria-label="Performance monitor">
      <div className="hud__head">
        <span>Performance</span>
        <button type="button" onClick={() => toggleOverlay('hud', false)} aria-label="Close performance monitor">
          P
        </button>
      </div>
      <div className="hud__fps">
        <strong>{fps === null ? '—' : Math.round(fps)}</strong>
        <span>fps</span>
        <Sparkline samples={samples} />
      </div>
      <dl>
        {rows.map(([label, value, rating]) => (
          <div key={label} data-rating={rating}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

function GridOverlay() {
  return (
    <div className="grid-overlay" aria-hidden="true">
      <div className="container grid">
        {Array.from({ length: 12 }, (_, index) => (
          <span key={index}>
            <i>{index + 1}</i>
          </span>
        ))}
      </div>
      <p className="grid-overlay__legend">12 col · fluid gutter · 8pt rhythm — press G to hide</p>
    </div>
  );
}

/** Opt-in instruments: G toggles the layout grid, P the live performance monitor. */
export default function DevOverlays() {
  const overlays = useOverlays();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (hasModifier(event) || isTypingContext(event)) return;
      const key = event.key.toLowerCase();
      if (key === 'g') toggleOverlay('grid');
      else if (key === 'p') toggleOverlay('hud');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      {overlays.grid && <GridOverlay />}
      {overlays.hud && <PerformanceHud />}
      <p className="visually-hidden" role="status">
        {overlays.grid ? 'Grid overlay on. ' : ''}
        {overlays.hud ? 'Performance monitor on.' : ''}
      </p>
    </>
  );
}
