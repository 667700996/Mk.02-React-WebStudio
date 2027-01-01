import { useEffect, useMemo, useRef, useState } from 'react';
import type { Question } from '@/components/trace/useQuestion';
import type { Run } from '@/components/trace/useRun';
import type { StudioState } from '@/components/trace/useStudio';
import type { TraceNode } from '@/lib/shader/interpret';
import type { Fragment } from '@/lib/shader/ir';
import { typeOf } from '@/lib/trace/annotate';
import { canOverhear } from '@/lib/trace/overhear';
import { COLOURS, EDGES, type Look } from '@/lib/trace/studio';

/** Puts what is asked for on the picture, wherever the pixel goes, and says whether it is the picture of a line. */
export function useLine(
  { studioRef, answered }: StudioState,
  fragment: Fragment | null,
  { picture, asked }: Question,
  { trace, answer, round }: Run,
) {
  /** The line asked about, also at a pixel whose run never comes to it. */
  const askedRef = useRef<TraceNode | null>(null);
  const [undrawn, setUndrawn] = useState(false);
  const at = asked?.at ?? null;
  const node = useMemo(() => {
    if (!trace || at === null) return null;
    const step = trace.steps.find((each) => trace.nodes[each].start === at);
    return step === undefined ? (askedRef.current?.start === at ? askedRef.current : null) : (askedRef.current = trace.nodes[step]);
  }, [trace, at]);
  const drawable = !!fragment && !!node && canOverhear(fragment, node);
  const size = answer && trace ? Math.min(4, trace.values[answer.event].length) : node ? Math.min(4, typeOf(node).size) : 1;
  const ask = picture === 'value' || picture === 'times' ? picture : null;
  const look = useMemo<Look>(
    () => (picture === 'edges' ? EDGES : !ask || !drawable ? COLOURS : { ask, round, size, node }),
    [picture, ask, drawable, node, round, size],
  );
  useEffect(() => {
    let overtaken = false;
    setUndrawn(false);
    studioRef.current?.look(look).catch(() => !overtaken && setUndrawn(true));
    return () => void (overtaken = true);
  }, [look, studioRef]);
  return {
    node, size,
    /** What the picture says of the line, or null if it is of something else. */
    shown: drawable && !undrawn ? ask : null,
    /** A line was asked for that has no picture. */
    missing: ask !== null && at !== null && trace !== null && (!drawable || undrawn),
    /** Of another line, or another round, the GPU’s last word says nothing about this one. */
    heard: answered?.look === look ? answered.said : undefined,
  };
}

export type Line = ReturnType<typeof useLine>;
