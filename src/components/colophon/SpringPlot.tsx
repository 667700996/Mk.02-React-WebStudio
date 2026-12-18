'use client';

import { useState } from 'react';
import type { DescribedSpring } from '@/lib/motionTokens';

const W = 240;
const H = 120;
const Y_MIN = -0.05;
const Y_MAX = 1.35;

const px = (x: number) => x * W;
const py = (y: number) => H - ((y - Y_MIN) / (Y_MAX - Y_MIN)) * H;
const line = (points: ReadonlyArray<readonly [number, number]>) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(2)} ${py(y).toFixed(2)}`).join('');

const blurb: Record<string, string> = {
  snappy: 'Buttons, toggles, icons',
  gentle: 'Dialogs, shared-element morphs',
  bouncy: 'Toasts, arrivals that should be noticed',
};

/**
 * Each spring drawn twice: the exact analytic motion (hairline) and the `linear()` stops it
 * was compiled to (accent). Where they coincide, the compression is invisible — which is the point.
 */
export default function SpringPlot({ springs }: { springs: DescribedSpring[] }) {
  const [run, setRun] = useState(0);

  return (
    <div className="springs">
      <ul>
        {springs.map((spring) => (
          <li key={spring.name}>
            <svg viewBox={`-6 -6 ${W + 12} ${H + 12}`} className="springs__plot" aria-hidden="true">
              <line x1="0" x2={W} y1={py(1)} y2={py(1)} className="springs__target" />
              <line x1="0" x2={W} y1={py(0)} y2={py(0)} className="springs__axis" />
              <path d={line(spring.truth)} className="springs__truth" />
              <path d={line(spring.points)} className="springs__compiled" />
              {spring.points.map(([x, y], i) => (
                <circle key={i} cx={px(x)} cy={py(y)} r="1.6" className="springs__stop" />
              ))}
            </svg>
            <div className="springs__track" aria-hidden="true">
              <span
                key={run}
                className="springs__dot"
                data-run={run > 0 || undefined}
                style={{
                  animationDuration: `var(--spring-${spring.name}-duration)`,
                  animationTimingFunction: `var(--spring-${spring.name})`,
                }}
              />
            </div>
            <h3 className="t-h3">{spring.name[0].toUpperCase() + spring.name.slice(1)}</h3>
            <dl className="springs__facts t-meta">
              <div><dt>k · c · m</dt><dd>{spring.config.stiffness} · {spring.config.damping} · {spring.config.mass}</dd></div>
              <div><dt>ζ</dt><dd>{spring.dampingRatio.toFixed(3)}</dd></div>
              <div><dt>Settles</dt><dd>{spring.duration} ms</dd></div>
              <div><dt>Overshoot</dt><dd>{Math.max(0, (spring.peak - 1) * 100).toFixed(1)}%</dd></div>
              <div><dt>Stops</dt><dd>{spring.stops} <span>/ {spring.duration} samples</span></dd></div>
            </dl>
            <p className="t-meta">{blurb[spring.name]}</p>
            <code className="springs__code">--spring-{spring.name}: {spring.easing.slice(0, 64)}…</code>
          </li>
        ))}
      </ul>
      <button type="button" className="button" onClick={() => setRun((value) => value + 1)}>
        Release springs
      </button>
    </div>
  );
}
