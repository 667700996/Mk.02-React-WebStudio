'use client';

import { PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useInView } from '@/hooks/useInView';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const W = 800;
const H = 520;

const sources = [0, 1, 2, 3, 4, 5].map((i) => ({ id: `s${i}`, x: 168, y: 120 + i * 56, label: `src.0${i + 1}` }));
const steps = [0, 1, 2, 3].map((i) => ({ id: `r${i}`, x: 420, y: 176 + i * 56 }));
const answer = { id: 'a', x: 640, y: 260 };

// Which reasoning step each source feeds, and the provenance chain it forms.
const links: Array<[number, number]> = [
  [0, 0], [1, 0], [1, 1], [2, 1], [3, 2], [4, 2], [4, 3], [5, 3],
];
// One provenance chain per source: source → reasoning step → answer.
export const chains = [
  { source: 0, step: 0, confidence: 0.92 },
  { source: 2, step: 1, confidence: 0.87 },
  { source: 3, step: 2, confidence: 0.74 },
  { source: 5, step: 3, confidence: 0.81 },
  { source: 1, step: 1, confidence: 0.89 },
  { source: 4, step: 3, confidence: 0.68 },
];

export const sourceCount = 6;

const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const mid = (x1 + x2) / 2;
  return `M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
};

type AxiomArtworkProps = {
  /** Controlled source index; omit to let the artwork manage itself. */
  source?: number;
  onSourceChange?: (source: number) => void;
  autoplay?: boolean;
};

/** A reasoning landscape: hover a source to trace how it reaches the answer. */
export default function AxiomArtwork({ source, onSourceChange, autoplay = true }: AxiomArtworkProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [internalSource, setInternalSource] = useState(2);
  const [hovering, setHovering] = useState(false);
  const inView = useInView(rootRef);
  const reducedMotion = useReducedMotion();

  const activeSource = source ?? internalSource;
  const sourceRef = useRef(activeSource);
  const setSource = useCallback(
    (next: number) => {
      setInternalSource(next);
      onSourceChange?.(next);
    },
    [onSourceChange],
  );

  useEffect(() => {
    sourceRef.current = activeSource;
  }, [activeSource]);

  useEffect(() => {
    if (!inView || hovering || reducedMotion || !autoplay) return;
    const interval = window.setInterval(() => {
      const position = chains.findIndex((item) => item.source === sourceRef.current);
      setSource(chains[(position + 1) % chains.length].source);
    }, 2600);
    return () => window.clearInterval(interval);
  }, [inView, hovering, reducedMotion, autoplay, setSource]);

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const svg = event.currentTarget;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()?.inverse());
    let nearest = -1;
    let best = 44;
    sources.forEach((item, index) => {
      const distance = Math.hypot(point.x - item.x, point.y - item.y);
      if (distance < best) {
        best = distance;
        nearest = index;
      }
    });
    if (nearest !== -1 && nearest !== activeSource) setSource(nearest);
  };

  const chain = chains.find((item) => item.source === activeSource) ?? chains[0];

  return (
    <div ref={rootRef} className="art art--axiom" aria-hidden="true">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        focusable="false"
        onPointerEnter={(event) => event.pointerType !== 'touch' && setHovering(true)}
        onPointerLeave={() => setHovering(false)}
        onPointerMove={onPointerMove}
      >
        <text x={sources[0].x} y="72" className="art__column">SOURCES · 06</text>
        <text x={steps[0].x} y="72" className="art__column" textAnchor="middle">REASONING · 04</text>
        <text x={answer.x} y="72" className="art__column" textAnchor="middle">ANSWER</text>

        {links.map(([s, r]) => {
          const on = chain.source === s && chain.step === r;
          return (
            <path
              key={`${s}-${r}`}
              d={curve(sources[s].x, sources[s].y, steps[r].x, steps[r].y)}
              className={`art__edge${on ? ' is-on' : ''}`}
              pathLength={1}
            />
          );
        })}
        {steps.map((step, r) => (
          <path
            key={step.id}
            d={curve(step.x, step.y, answer.x, answer.y)}
            className={`art__edge${chain.step === r ? ' is-on is-late' : ''}`}
            pathLength={1}
          />
        ))}

        {sources.map((source, index) => (
          <g key={source.id} className={`art__node${chain.source === index ? ' is-on' : ''}`}>
            <text x={source.x - 20} y={source.y + 4} textAnchor="end" className="art__node-label">
              {source.label}
            </text>
            <circle cx={source.x} cy={source.y} r="5.5" />
          </g>
        ))}
        {steps.map((step, index) => (
          <g key={step.id} className={`art__node art__node--step${chain.step === index ? ' is-on' : ''}`}>
            <rect x={step.x - 7} y={step.y - 7} width="14" height="14" />
          </g>
        ))}
        <g className="art__node art__node--answer is-on">
          <circle cx={answer.x} cy={answer.y} r="22" className="art__answer-ring" />
          <circle cx={answer.x} cy={answer.y} r="9" />
        </g>

        <g className="art__confidence" transform={`translate(${answer.x - 60} ${answer.y + 56})`}>
          <rect width="120" height="2" className="art__track" />
          <rect width="120" height="2" className="art__fill" style={{ transform: `scaleX(${chain.confidence})` }} />
          <text x="0" y="22" className="art__node-label">
            confidence {chain.confidence.toFixed(2)}
          </text>
        </g>
      </svg>

      <span className="art__label art__label--bl">SYNTHETIC MIND</span>
      <span className="art__label art__label--br">MODEL 4.02</span>
    </div>
  );
}
