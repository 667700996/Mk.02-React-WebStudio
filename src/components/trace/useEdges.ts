import { useEffect, useMemo, useState, type RefObject } from 'react';
import { linesOf } from '@/components/trace/Edges';
import type { Question } from '@/components/trace/useQuestion';
import type { StudioState } from '@/components/trace/useStudio';
import type { Fragment } from '@/lib/shader/ir';
import { eventOf, runAt, type Edge } from '@/lib/trace/edges';

/** How far beside an edge a click may be, in pixels of the page. */
const NEAR = 16;

/** The edge that is looked at, and the line whose edges count. The run is then the one on this side of the edge, up to the decision. */
export function useEdges(
  { studioRef, inquiry, pictures, setPlace }: StudioState,
  fragment: Fragment | null,
  { seek }: Question,
  lineOf: (at: number) => number,
  stageRef: RefObject<HTMLElement | null>,
  onCause: (at: number) => void,
) {
  const [chosen, setChosen] = useState<Edge | null>(null);
  const [only, setOnly] = useState<number | null>(null);
  /** Whether nothing was found where somebody pointed last. */
  const [isMissed, setMissed] = useState(false);
  // Another picture has other edges.
  useEffect(() => {
    [setChosen, setOnly].forEach((set) => set(null));
    setMissed(false);
  }, [pictures]);
  // Between two pixels, on this side of the edge: there the run is another one than at the pixel.
  const beside = useMemo(
    () => (fragment && inquiry && chosen ? runAt(fragment, inquiry.moment, chosen.place).trace : null),
    [fragment, inquiry, chosen],
  );

  const lookAt = (edge: Edge, { width, height }: { width: number; height: number }) => {
    setChosen(edge);
    setMissed(false);
    setPlace({ x: (edge.place[0] + 0.5) / width, y: (edge.place[1] + 0.5) / height });
    const [cause] = edge.causes;
    const run = cause && fragment && inquiry && runAt(fragment, inquiry.moment, edge.place).trace;
    const event = run ? eventOf(run, cause) : -1;
    seek(run && event >= 0 ? run.steps.findIndex((step) => step >= event) + 1 || null : null);
    if (cause) onCause(cause.start);
  };
  /** Goes on to another edge, of the chosen line if there is one. */
  const turnTo = (by: number, line = only) => {
    const all = inquiry?.edges.filter((edge) => line === null || linesOf(edge, lineOf).includes(line)) ?? [];
    if (inquiry && all.length) lookAt(all[(all.indexOf(chosen!) + (by < 0 && !all.includes(chosen!) ? 0 : by) + all.length) % all.length], inquiry.moment);
  };
  return {
    inquiry, chosen, only, isMissed, beside, turnTo,
    leave: () => setChosen(null),
    setOnly(line: number | null) {
      setOnly(line);
      if (line !== null) turnTo(1, line);
    },
    /** The edge at a place of the picture, or the one that is found there now. */
    async pick(x: number, y: number) {
      if (!inquiry) return;
      const { width, height } = inquiry.moment;
      const { clientWidth, clientHeight } = stageRef.current!;
      const far = ({ place: [a, b] }: Edge) => Math.hypot(((a + 0.5) / width - x) * clientWidth, ((b + 0.5) / height - y) * clientHeight);
      const nearest = inquiry.edges.reduce<Edge | null>((best, edge) => (far(edge) < Math.min(NEAR, best ? far(best) : NEAR) ? edge : best), null);
      const edge = nearest ?? (await studioRef.current?.probe(x, y));
      setMissed(!edge);
      if (!edge) return setChosen(null); // The whole picture again.
      if (only !== null && !linesOf(edge, lineOf).includes(only)) setOnly(null);
      lookAt(edge, inquiry.moment);
    },
    /** The lines that make the edge that is looked at, or else the chosen one, or all of them. */
    makers: chosen ? linesOf(chosen, lineOf) : only !== null ? [only] : [...new Set(inquiry?.edges.flatMap((edge) => linesOf(edge, lineOf)))],
  };
}

export type Edging = ReturnType<typeof useEdges>;
