import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { ShaderText } from '@/components/trace/useShaderText';
import { placeIn } from '@/components/trace/onStage';
import type { StudioState } from '@/components/trace/useStudio';
import { useLatest } from '@/components/trace/useLatest';
import { writeAddress } from '@/lib/linkedFlow';
import { createHand, type Grasp, type Hand } from '@/lib/trace/hand';
import { numbersIn } from '@/lib/trace/numbers';
import { toShaderHash } from '@/lib/trace/shaderLink';

/** How far from what is held a press may be, to take hold of it again, in pixels of the page. */
const KNOB = 24;

/** The hand that pulls at the picture, what it holds, and the number that gives way. `on`: whether the picture can be pulled at. */
export function useHand(studio: StudioState, written: ShaderText, on: boolean, stageRef: RefObject<HTMLElement | null>) {
  const { studioRef, playing, move, halt } = studio;
  const { source } = written;
  const handRef = useRef<Hand | null>(null);
  const make = useLatest(written.make);
  const [grasp, setGrasp] = useState<Grasp | null>(null);
  /** What the hand has made of the text, once it has let go. */
  const [left, setLeft] = useState<{ first: string; text: string } | null>(null);
  const touchRef = useRef(false);

  useEffect(() => {
    if (!studioRef.current) return;
    const hand = createHand({
      studio: studioRef.current,
      onChange: setGrasp,
      onText: (next) => make.current(next),
      onRest: (made) => writeAddress(toShaderHash(made)),
      onLeft: (first, text) => setLeft((last) => ({ first: last?.text === first ? last.first : first, text })),
    });
    handRef.current = hand;
    return () => hand.dispose();
  }, [studioRef, make]);
  // What is held is held in one moment of one picture.
  useEffect(() => {
    if (playing || !on) handRef.current?.letGo();
  }, [playing, on]);

  const turned = grasp?.chosen ?? null;
  const origin = grasp?.first;
  const first = useMemo(() => (origin !== undefined && turned !== null ? numbersIn(origin)[turned] : null), [origin, turned]);
  const numbers = useMemo(() => numbersIn(source), [source]);
  const pulledAway = !!grasp && grasp.text !== grasp.first;

  /** Takes hold of what is at a place, and follows that pixel. */
  const take = (x: number, y: number, reach?: number) => {
    halt();
    move(x, y);
    void handRef.current?.take(source, x, y, stageRef.current!.clientWidth, reach);
  };
  const onKnob = ([x, y]: readonly [number, number]) => {
    if (grasp?.phase !== 'held') return false;
    const { clientWidth, clientHeight } = stageRef.current!;
    return Math.hypot((x - grasp.place[0]) * clientWidth, (y - grasp.place[1]) * clientHeight) < KNOB;
  };

  return {
    handRef, grasp,
    /** How many numbers there are, the one that is turned, and what it was. */
    numbers: numbers.length,
    held: turned === null ? undefined : numbers[turned],
    mover: grasp?.handles?.find(({ index }) => index === turned)?.literal,
    first,
    /** Whether there is a text to go back to. */
    back: pulledAway || left?.text === source,
    putBack: () => handRef.current?.putBack(pulledAway ? undefined : left!.first),
    /** Takes hold by keyboard. Keys aim less well. */
    takeAt: (x: number, y: number) => take(x, y, 3 * KNOB),
    press(event: React.PointerEvent<HTMLElement>) {
      touchRef.current = event.pointerType === 'touch';
      if (!on || event.button) return;
      const place = placeIn(event.currentTarget, event);
      const again = onKnob(place);
      if (touchRef.current && !again) return; // A finger beside the knob may want to scroll. If it only taps, that is a click.
      event.currentTarget.setPointerCapture(event.pointerId);
      if (again) handRef.current?.grab(...place);
      else take(...place);
    },
    tap(place: readonly [number, number]) {
      if (touchRef.current && !onKnob(place)) take(...place);
    },
  };
}

export type Pulling = ReturnType<typeof useHand>;
