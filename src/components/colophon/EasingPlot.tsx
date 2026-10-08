'use client';

import { useState } from 'react';

const curves = [
  { name: 'Expressive', token: '--ease-out', points: [0.16, 1, 0.3, 1], use: 'Entrances, reveals, morphs' },
  { name: 'Productive', token: '--ease-standard', points: [0.2, 0, 0, 1], use: 'Hover, focus, state change' },
  { name: 'Symmetric', token: '--ease-in-out', points: [0.65, 0, 0.35, 1], use: 'Loops and reversible motion' },
] as const;

const SIZE = 120;

/** Each curve plotted from its control points; play it to feel the timing. */
export default function EasingPlot() {
  const [run, setRun] = useState(0);

  return (
    <div className="easing">
      <ul>
        {curves.map((curve) => {
          const [x1, y1, x2, y2] = curve.points;
          const path = `M0 ${SIZE} C ${x1 * SIZE} ${SIZE - y1 * SIZE} ${x2 * SIZE} ${SIZE - y2 * SIZE} ${SIZE} 0`;
          return (
            <li key={curve.token}>
              <svg viewBox={`-8 -8 ${SIZE + 16} ${SIZE + 16}`} aria-hidden="true" className="easing__plot">
                <rect x="0" y="0" width={SIZE} height={SIZE} className="easing__frame" />
                <line x1="0" y1={SIZE} x2={x1 * SIZE} y2={SIZE - y1 * SIZE} className="easing__handle" />
                <line x1={SIZE} y1="0" x2={x2 * SIZE} y2={SIZE - y2 * SIZE} className="easing__handle" />
                <circle cx={x1 * SIZE} cy={SIZE - y1 * SIZE} r="3" className="easing__point" />
                <circle cx={x2 * SIZE} cy={SIZE - y2 * SIZE} r="3" className="easing__point" />
                <path d={path} className="easing__curve" />
              </svg>
              <div className="easing__track" aria-hidden="true">
                <span
                  key={run}
                  className="easing__dot"
                  style={{ animationTimingFunction: `cubic-bezier(${curve.points.join(', ')})` }}
                  data-run={run > 0 || undefined}
                />
              </div>
              <h3 className="t-h3">{curve.name}</h3>
              <p className="t-meta">
                cubic-bezier({curve.points.join(', ')})
                <br />
                {curve.use}
              </p>
            </li>
          );
        })}
      </ul>
      <button type="button" className="button" onClick={() => setRun((value) => value + 1)}>
        Play curves
      </button>
    </div>
  );
}
