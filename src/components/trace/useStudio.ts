import { useEffect, useRef, useState, type RefObject } from 'react';
import { REDUCED } from '@/components/trace/onStage';
import { useLatest } from '@/components/trace/useLatest';
import { followTheme } from '@/lib/fieldTheme';
import { motionPaused } from '@/lib/motion';
import type { Heard } from '@/lib/trace/bench';
import type { Inquiry } from '@/lib/trace/inquiry';
import type { Part } from '@/lib/trace/loupe';
import { createStudio, type Finding, type Look, type Studio } from '@/lib/trace/studio';

/**
 * The picture's machine and its clock: whether it runs, which pixel is followed, and all that it has said last. `onFinding`: told before
 * the page is, as what was found may belong to a newer text.
 */
export function useStudio(
  stageRef: RefObject<HTMLElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  onFinding: (found: Finding) => void,
) {
  const studioRef = useRef<Studio | null>(null);
  const tell = useLatest(onFinding);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [finding, setFinding] = useState<Finding | null>(null);
  /** What the GPU said last, and of what. */
  const [answered, setAnswered] = useState<{ said: Heard; look: Look } | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const [place, setPlace] = useState({ x: 0.5, y: 0.5 });
  /** The edges of a picture that stands still, and how often there was another picture. */
  const [inquiry, setInquiry] = useState<Inquiry | null>(null);
  const [pictures, setPictures] = useState(0);
  /** The part of the picture that is seen. */
  const [part, setPart] = useState<Part | null>(null);
  const partRef = useRef<Part | null>(null);

  useEffect(() => {
    const studio = createStudio(canvasRef.current!, {
      onFinding(found) {
        setFinding(found);
        tell.current(found);
      },
      onHeard: (said, look) => setAnswered({ said, look }),
      onInquiry(next) {
        setInquiry(next);
        if (!next) setPictures((now) => now + 1);
      },
      onPart(next, where) {
        partRef.current = next;
        setPart(next);
        setPlace(where);
      },
      onRange: (low, high) => setRange((now) => (now?.[0] === low && now[1] === high ? now : [low, high])),
    });
    if (!studio) return setFailed(true);
    studioRef.current = studio;

    const stage = stageRef.current!;
    const resizer = new ResizeObserver(() => studio.resize(stage.clientWidth, stage.clientHeight, Math.min(2, window.devicePixelRatio || 1)));
    resizer.observe(stage);
    const seen = new IntersectionObserver((entries) => studio.setVisible(entries.at(-1)!.isIntersecting)); // Several may come at once.
    seen.observe(stage);
    const unfollow = followTheme((theme) => studio.setTheme(theme));
    // Under reduced motion the page opens on one frame; playing it is the visitor's call.
    setPlaying(!matchMedia(REDUCED).matches && !motionPaused.get());
    const unsubscribe = motionPaused.subscribe(() => setPlaying(!motionPaused.get()));
    return () => {
      unsubscribe();
      unfollow();
      seen.disconnect();
      resizer.disconnect();
      studio.dispose();
      studioRef.current = null;
    };
  }, [stageRef, canvasRef, tell]);

  useEffect(() => studioRef.current?.setPlaying(playing), [playing]);

  return {
    studioRef, partRef, failed, playing, setPlaying, finding, setFinding, answered, range, place, setPlace, inquiry, pictures, part,
    /** Stops now, and not with the next drawing of the page. */
    halt() {
      studioRef.current?.setPlaying(false);
      setPlaying(false);
    },
    /** Follows another pixel. */
    move(x: number, y: number) {
      const next = { x: Math.max(0, Math.min(0.9999, x)), y: Math.max(0, Math.min(0.9999, y)) };
      setPlace(next);
      studioRef.current?.pick(next.x, next.y);
    },
  };
}

export type StudioState = ReturnType<typeof useStudio>;
