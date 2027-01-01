import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { ShaderText } from '@/components/trace/useShaderText';
import { REDUCED } from '@/components/trace/onStage';
import type { StudioState } from '@/components/trace/useStudio';
import { useLoupe } from '@/components/trace/useLoupe';
import { outputEvent } from '@/lib/trace/annotate';
import { digitsOf, lossesOf } from '@/lib/trace/digits';
import { WHOLE, type Part } from '@/lib/trace/loupe';
import { TooSlow } from '@/lib/trace/screen';
import { SEAM } from '@/lib/trace/studio';

/** How much closer a click goes, and in how many milliseconds. */
const CLOSER = 8;
const JOURNEY = 900;
const journey = () => (matchMedia(REDUCED).matches ? 0 : JOURNEY);

/** Why there is no closer look at this shader. */
const reasonOf = (error: Error) =>
  error instanceof TooSlow ? 'Your browser draws without a GPU, and with two floats for one it would take minutes.'
    : error.message.startsWith('The shader') ? 'Your GPU’s compiler refused the shader with two floats for one.'
    : `${error.message.replace(/^\d+:\d+ /, '')}, and that has no longer form here.`;

/** The loupe over the picture: how close it is, how much of it is in 32 bits, and which digits were lost. `on`: whether it is taken up. */
export function useZoom(
  { studioRef, partRef, part, finding }: StudioState,
  { fragment, turn }: ShaderText,
  on: boolean,
  stageRef: RefObject<HTMLElement | null>,
  lineOf: (at: number) => number,
) {
  const [split, setSplit] = useState(SEAM);
  /** Nothing is left to go closer to, in this part. */
  const [smooth, setSmooth] = useState<Part | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  /** The part to go on with when a changed text comes into force. */
  const keptRef = useRef<Part | null>(null);

  useEffect(() => {
    let overtaken = false;
    setRefused(null);
    if (on) {
      studioRef.current?.magnify(keptRef.current ?? WHOLE).catch((error: Error) => !overtaken && setRefused(reasonOf(error)));
    } else {
      setSplit(SEAM);
      void studioRef.current?.magnify(null);
    }
    keptRef.current = null;
    return () => void (overtaken = true);
  }, [on, turn, studioRef]);
  const dragged = useLoupe(stageRef, partRef, (next) => studioRef.current?.show(next));

  const exact = on && finding?.trace.shader === fragment ? finding.exact : undefined;
  const last = exact && finding ? outputEvent(finding.trace) : -1;
  const losses = useMemo(
    () => (exact && finding && last >= 0 ? lossesOf(finding.trace, exact.trace, last, (at) => lineOf(at) - 1) : null),
    [exact, finding, last, lineOf],
  );
  const ideal = exact ? outputEvent(exact.trace) : -1;
  const full = exact && ideal >= 0 ? [...exact.trace.values[ideal]] : null;
  return {
    part, split, refused, losses, full,
    wide: exact?.wide,
    smooth: smooth !== null && smooth === part,
    /** The last press was a drag, so the click after it is none. */
    dragged,
    /** How many digits of a colour are right. */
    right: (found: number[] | null | undefined) => (found && full ? digitsOf(found.slice(0, full.length), full) : null),
    keep: (seen: Part | null) => void (keptRef.current = seen),
    show: (next: Part) => studioRef.current?.show(next),
    setSplit(share: number) {
      setSplit(share);
      studioRef.current?.split(share);
    },
    closer: (x: number, y: number) => studioRef.current?.approach(CLOSER, journey(), { x, y }),
    back: () => studioRef.current?.approach(1 / CLOSER, journey()),
    dive: () => void studioRef.current?.dive(CLOSER, journey()).then((found) => setSmooth(found ? null : partRef.current)),
  };
}

export type Zooming = ReturnType<typeof useZoom>;
