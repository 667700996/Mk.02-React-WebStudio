import { useRef, type RefObject } from 'react';
import type { Subject } from '@/components/trace/subjects';
import type { useFolds } from '@/components/trace/useFolds';
import type { Asked } from '@/components/trace/usePixel';
import type { Field } from '@/components/trace/useSession';
import { placeIn } from '@/components/trace/onStage';
import { arrowOf } from '@/lib/keyboard';
import type { Place } from '@/lib/trace/clock';

/** The layers of the picture, from the lowest to the highest. */
export type Layers = {
  stageRef: RefObject<HTMLDivElement | null>;
  mapRef: RefObject<HTMLCanvasElement | null>;
  foldsRef: RefObject<HTMLCanvasElement | null>;
  hostRef: RefObject<HTMLDivElement | null>;
  overlayRef: RefObject<HTMLCanvasElement | null>;
  ringRef: RefObject<SVGPathElement | null>;
};

type StageProps = {
  layers: Layers;
  subject: Subject;
  field: Field;
  asked: Asked;
  folds: ReturnType<typeof useFolds>;
  /** Where a particle was found that gets lost. */
  lostAt: readonly number[] | null;
  describedBy: string | undefined;
};

/** Somebody who comes back to the arrow keys later than this finds the particle elsewhere, ms. */
const PAUSE = 1500;
const DOES: Partial<Record<Subject, string>> = { folds: 'drop a ring further on', pixel: 'move the pixel that is asked about' };

const place = (event: React.PointerEvent<HTMLElement> | React.MouseEvent<HTMLElement>): Place => {
  const [x, y] = placeIn(event.currentTarget, event);
  return { x, y };
};

/** The field, and what a pointer or a key does to it: that depends on what is asked. */
export default function TraceStage({
  layers: { stageRef, mapRef, foldsRef, hostRef, overlayRef, ringRef },
  subject,
  field: { sessionRef },
  asked,
  folds,
  lostAt,
  describedBy,
}: StageProps) {
  /** Where the arrow keys have got to, and when. */
  const cursorRef = useRef({ x: 0.5, y: 0.5, at: -Infinity });

  /** What a click does at a place, by keyboard: the place moves on from the last. */
  const steer = (event: React.KeyboardEvent<HTMLElement>) => {
    const session = sessionRef.current;
    const way = arrowOf(event, subject === 'pixel' ? 10 : 4);
    if (!session || !way) return;
    event.preventDefault();
    const further = ({ x, y }: Place, across: number, up: number) => ({ x: Math.max(0, Math.min(0.9999, x + way[0] * across)), y: Math.max(0, Math.min(0.9999, y + way[1] * up)) });
    if (subject === 'pixel' && asked.pixel) {
      const { x, y, place: from } = asked.pixel.report;
      const { clientWidth, clientHeight } = event.currentTarget;
      const pixels = Math.min(2, window.devicePixelRatio || 1);
      // A pixel without ink answers with the nearest that has some. That may be the last one again: then on.
      for (let far = 1 / pixels; far < 64; far *= 2) {
        const next = asked.inspect(further(from, far / clientWidth, far / clientHeight));
        if (next && (next.x !== x || next.y !== y)) return;
      }
      return;
    }
    const now = performance.now();
    const from = subject === 'folds' || now - cursorRef.current.at < PAUSE ? cursorRef.current : session.place();
    const next = further(from, 0.03, 0.03);
    cursorRef.current = { ...next, at: now };
    if (subject === 'folds') void folds.drop(next);
    else session.pick(next);
  };

  return (
    <div
      ref={stageRef}
      className="trace__stage"
      role="application"
      aria-label={`The field. The arrow keys ${DOES[subject] ?? 'follow a particle further on'}.`}
      aria-describedby={describedBy}
      tabIndex={0}
      data-subject={subject}
      onKeyDown={steer}
      onPointerMove={(event) => {
        const { x, y } = place(event);
        // Under the folds the pointer pulls at nothing: they are a forecast, and it would spoil it.
        if (event.pointerType !== 'touch' && subject !== 'folds') sessionRef.current?.point(x, y, true);
      }}
      onPointerLeave={(event) => {
        const { x, y } = place(event);
        sessionRef.current?.point(x, y, false);
      }}
      onClick={(event) => {
        if (subject === 'pixel') asked.inspect(place(event));
        else if (subject === 'folds') void folds.drop(place(event));
        else sessionRef.current?.pick(place(event));
      }}
    >
      <canvas ref={mapRef} aria-hidden="true" />
      <canvas ref={foldsRef} aria-hidden="true" />
      <div ref={hostRef} className="trace__gpu" aria-hidden="true" />
      <canvas ref={overlayRef} aria-hidden="true" />
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><path ref={ringRef} /></svg>
      {lostAt && <span className="trace__lost t-meta" style={{ left: `${lostAt[0] * 100}%`, top: `${(1 - lostAt[1]) * 100}%` }}>lost here</span>}
    </div>
  );
}
