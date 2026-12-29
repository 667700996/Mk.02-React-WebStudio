'use client';

import { useEffect, useState } from 'react';
import { hasModifier, isLetterKey, isTypingContext } from '@/lib/keyboard';
import { useFieldStats } from '@/lib/field/stats';
import { toggleOverlay, useOverlays } from '@/lib/overlays';
import { singleKeysOff } from '@/lib/shortcuts';
import { formatBytes, formatMs, rate, useVitals } from '@/lib/vitals';

const SAMPLES = 48;
/** Frame-interval buckets, ms. Edges sit just past the budgets of 120, 60, 40 and 30 Hz, so vsync jitter lands inside. */
const BUCKETS = [9, 12.5, 18.5, 25.5, 35, 50, Infinity] as const;
const PANEL_RATES = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240];
/** Measured cadence → the panel rate it almost certainly is. */
const panelRate = (interval: number) =>
  PANEL_RATES.reduce((best, rate) => (Math.abs(1000 / rate - interval) < Math.abs(1000 / best - interval) ? rate : best));
const BUCKET_LABELS = ['≤8', '12', '17', '25', '33', '50', '50+'];

type FrameStats = { fps: number[]; p50: number | null; p99: number | null; histogram: number[] };

/**
 * Every frame interval, not just a frame count: averages hide the stutter people feel, so the
 * monitor keeps a rolling distribution and reports its median and 99th percentile.
 */
function useFrameStats(active: boolean): FrameStats {
  const [stats, setStats] = useState<FrameStats>({ fps: [], p50: null, p99: null, histogram: BUCKETS.map(() => 0) });

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let last = performance.now();
    let windowStart = last;
    let frames = 0;
    const intervals: number[] = [];

    const tick = (now: number) => {
      const interval = now - last;
      last = now;
      frames += 1;
      if (interval < 250) {
        intervals.push(interval);
        if (intervals.length > 600) intervals.shift();
      }

      if (now - windowStart >= 250) {
        const fps = (frames * 1000) / (now - windowStart);
        const sorted = [...intervals].sort((a, b) => a - b);
        const at = (p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null);
        const histogram = BUCKETS.map(() => 0);
        intervals.forEach((value) => histogram[BUCKETS.findIndex((edge) => value <= edge)]++);
        setStats((current) => ({ fps: [...current.fps.slice(-(SAMPLES - 1)), fps], p50: at(0.5), p99: at(0.99), histogram }));
        frames = 0;
        windowStart = now;
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);

  return stats;
}

function Sparkline({ samples }: { samples: number[] }) {
  const max = 130;
  const y = (value: number) => 24 - (Math.min(value, max) / max) * 24;
  const points = samples.map((value, index) => `${(index / (SAMPLES - 1)) * 120},${y(value)}`).join(' ');
  return (
    <svg className="hud__spark" viewBox="0 0 120 24" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2="120" y1={y(60)} y2={y(60)} />
      <line x1="0" x2="120" y1={y(120)} y2={y(120)} />
      {samples.length > 1 && <polyline points={points} />}
    </svg>
  );
}

function Histogram({ counts }: { counts: number[] }) {
  const total = Math.max(1, counts.reduce((sum, count) => sum + count, 0));
  return (
    <div className="hud__histogram" aria-hidden="true">
      {counts.map((count, index) => (
        <span key={BUCKET_LABELS[index]} data-over={index >= 3 || undefined}>
          <i style={{ '--h': Math.sqrt(count / total) } as React.CSSProperties} />
          <b>{BUCKET_LABELS[index]}</b>
        </span>
      ))}
    </div>
  );
}

function TierMeter({ tier, count }: { tier: number; count: number }) {
  return (
    <span className="hud__tiers" role="img" aria-label={`Quality tier ${tier + 1} of ${count}`}>
      {Array.from({ length: count }, (_, index) => (
        <i key={index} data-on={index <= tier || undefined} />
      ))}
    </span>
  );
}

const ms = (value: number | null, digits = 1) => (value === null ? '—' : `${value.toFixed(digits)} ms`);

function PerformanceHud() {
  const vitals = useVitals();
  const frames = useFrameStats(true);
  const field = useFieldStats();
  const [nodes, setNodes] = useState(0);
  const fps = frames.fps.length ? frames.fps[frames.fps.length - 1] : null;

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
    ['Long frames', vitals.longFrames ? `${vitals.longFrames} · ${formatMs(vitals.worstFrame)}` : '0', vitals.longFrames ? 'needs-improvement' : 'good'],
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
        <Sparkline samples={frames.fps} />
      </div>
      <div className="hud__frames">
        <span>p50 {ms(frames.p50)}</span>
        <span>p99 {ms(frames.p99)}</span>
      </div>
      <Histogram counts={frames.histogram} />
      <dl>
        {rows.map(([label, value, rating]) => (
          <div key={label} data-rating={rating}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {vitals.worstScript && <p className="hud__note">worst: {vitals.worstScript}</p>}
      {field && (
        <section className="hud__field" aria-label="Particle field">
          <div className="hud__head">
            <span>Field · {field.api === 'webgpu' ? 'WebGPU' : 'WebGL2'} · {field.thread === 'worker' ? 'worker' : 'main'}</span>
            <TierMeter tier={field.tier} count={field.tierCount} />
          </div>
          <dl>
            <div><dt>Particles</dt><dd>{field.particles.toLocaleString('en-US')}</dd></div>
            <div><dt>Buffer</dt><dd>{field.resolution[0]}×{field.resolution[1]}</dd></div>
            <div><dt>GPU</dt><dd>{field.gpuMs === null ? 'n/a' : ms(field.gpuMs, 2)}</dd></div>
            <div><dt>Frame p95</dt><dd>{field.running ? ms(field.frameP95) : 'paused'}</dd></div>
            <div><dt>Display</dt><dd>{panelRate(field.refresh)} Hz</dd></div>
          </dl>
        </section>
      )}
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
      <p className="grid-overlay__legend">12 col · fluid gutter · 8pt rhythm — G or Search to hide</p>
    </div>
  );
}

/** Opt-in instruments: G toggles the layout grid, P the live performance monitor. */
export default function DevOverlays() {
  const overlays = useOverlays();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (singleKeysOff.get() || hasModifier(event) || isTypingContext(event)) return;
      if (isLetterKey(event, 'g')) toggleOverlay('grid');
      else if (isLetterKey(event, 'p')) toggleOverlay('hud');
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
