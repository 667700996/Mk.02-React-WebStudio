'use client';

import { PointerEvent, useEffect, useRef } from 'react';
import { useAnimationFrame } from '@/hooks/useAnimationFrame';
import { useInView } from '@/hooks/useInView';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const LETTERS = ['F', 'L', 'U', 'X'];
const MIN = 100;
const MAX = 900;
// A frozen frame of the wave, used for SSR and reduced motion.
const STATIC_WEIGHTS = [820, 540, 240, 380];

/**
 * A generative wordmark: one grammar (weight), many states.
 * Idle it breathes as a travelling wave; under the pointer, weight follows proximity.
 */
export type FluxParams = { tempo: number; amplitude: number; phase: number };
export const fluxDefaults: FluxParams = { tempo: 1.15, amplitude: 1, phase: 0.85 };

export default function FluxArtwork({ params = fluxDefaults }: { params?: FluxParams }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const letterRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const readoutRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const pointer = useRef<number | null>(null);
  const state = useRef({ influence: 0, weights: [...STATIC_WEIGHTS], shown: [0, 0, 0, 0], clock: 0 });
  const paramsRef = useRef(params);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  const inView = useInView(rootRef);
  const reducedMotion = useReducedMotion();

  useAnimationFrame((_, delta) => {
    const s = state.current;
    const { tempo, amplitude, phase } = paramsRef.current;
    s.clock += delta * tempo;
    const root = rootRef.current;
    const targetInfluence = pointer.current === null ? 0 : 1;
    s.influence += (targetInfluence - s.influence) * (1 - Math.exp(-delta * 5));

    // Layout is only read while a pointer is present; idle frames are write-only.
    const rootRect = pointer.current !== null ? root?.getBoundingClientRect() : undefined;
    let heaviest = 0;

    LETTERS.forEach((_, index) => {
      const wave = 0.5 + 0.5 * amplitude * Math.sin(s.clock - index * phase);
      let proximity = 0;

      const letter = letterRefs.current[index];
      if (pointer.current !== null && letter && rootRect) {
        const rect = letter.getBoundingClientRect();
        const center = (rect.left + rect.width / 2 - rootRect.left) / rootRect.width;
        proximity = Math.max(0, 1 - Math.abs(pointer.current - center) / 0.32);
        proximity = proximity * proximity * (3 - 2 * proximity);
      }

      const mix = wave * (1 - s.influence) + proximity * s.influence;
      const target = MIN + (MAX - MIN) * mix;
      s.weights[index] += (target - s.weights[index]) * (1 - Math.exp(-delta * 10));
      if (s.weights[index] > s.weights[heaviest]) heaviest = index;
    });

    s.weights.forEach((weight, index) => {
      const letter = letterRefs.current[index];
      if (letter) letter.style.fontVariationSettings = `'wght' ${weight.toFixed(1)}`;

      const rounded = Math.round(weight);
      const readout = readoutRefs.current[index];
      if (readout && rounded !== s.shown[index]) {
        s.shown[index] = rounded;
        readout.textContent = `wght ${String(rounded).padStart(3, '0')}`;
      }
      readout?.toggleAttribute('data-peak', index === heaviest);
    });
  }, inView && !reducedMotion);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    pointer.current = (event.clientX - rect.left) / rect.width;
  };

  return (
    <div
      ref={rootRef}
      className="art art--flux"
      onPointerMove={onPointerMove}
      onPointerLeave={() => (pointer.current = null)}
      aria-hidden="true"
    >
      <div className="flux">
        <span className="flux__guide flux__guide--cap" />
        <span className="flux__guide flux__guide--base" />
        <div className="flux__word">
          {LETTERS.map((letter, index) => (
            <span key={letter} className="flux__cell">
              <span
                ref={(node) => {
                  letterRefs.current[index] = node;
                }}
                className="flux__letter"
                style={{ fontVariationSettings: `'wght' ${STATIC_WEIGHTS[index]}` }}
              >
                {letter}
              </span>
              <span
                ref={(node) => {
                  readoutRefs.current[index] = node;
                }}
                className="flux__readout"
                data-peak={index === 0 ? '' : undefined}
              >
                wght {STATIC_WEIGHTS[index]}
              </span>
            </span>
          ))}
        </div>
      </div>

      <span className="art__label art__label--tl">FORM 08—26</span>
      <span className="art__label art__label--bl">LIVE IDENTITY</span>
      <span className="art__label art__label--br">AXIS wght 100—900</span>
    </div>
  );
}
