'use client';

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import Icon from '@/components/Icon';
import type { Scene } from '@/components/stage/turntable';
import { useAnimationFrame } from '@/hooks/useAnimationFrame';
import { useInView } from '@/hooks/useInView';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { parseColor } from '@/lib/color';
import { followTheme } from '@/lib/fieldTheme';

/** Reaches into the scene, and draws it anew where no loop does. */
export type StageHandle<S extends Scene> = { tell(by: (scene: S, still: boolean) => void): void };

const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-48, 0], ArrowRight: [48, 0], ArrowUp: [0, -48], ArrowDown: [0, 48] };
/** Pixels of a wheel that one press of a button counts for. */
const CLOSER = 220;
/** A finger that moves less than this has tapped. */
const TAP = 6;

type StageViewProps<S extends Scene> = {
  ref: Ref<StageHandle<S>>;
  /** Sets the scene up, once. Null where the browser cannot draw it. */
  assemble: (canvas: HTMLCanvasElement, onRestored: () => void) => S | null;
  /** What the picture shows and what the keys do, for those who do not see it. */
  says: string;
  /** What a dot is called. Nothing is said of a dot without a name. */
  nameOf: (dot: number) => string | undefined;
  /** Where Enter goes from a dot, or from none if that is -1: to the next one, or with Shift to the one before. */
  walk: (scene: S, dot: number, by: 1 | -1) => number;
  /** A dot was tapped, or none where there is none. */
  onTap?: (dot: number) => void;
  /** What is shown instead if there is nothing to draw, and if the browser cannot. */
  empty: ReactNode;
  failing: ReactNode;
};

/** A picture in space that is turned by hand. */
export default function StageView<S extends Scene>({ ref, assemble, says, nameOf, walk, onTap, empty, failing }: StageViewProps<S>) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const sceneRef = useRef<S | null>(null);
  /** The fingers on the picture, by their number, and where the first one went down. */
  const fingersRef = useRef(new Map<number, readonly [number, number]>());
  const downRef = useRef<readonly [number, number]>([0, 0]);
  const [failed, setFailed] = useState(false);
  const [dot, setDot] = useState(-1);
  const still = useReducedMotion();
  const inView = useInView(boxRef);
  const dotRef = useRef(-1);

  const draw = useCallback((seconds: number) => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.draw(seconds, still);
    const place = scene.placeOf(dotRef.current);
    const label = labelRef.current;
    if (!label || !place) return;
    // It stands above its dot, but never leaves the picture.
    const half = label.offsetWidth / 2;
    label.style.translate = `${Math.max(half, Math.min(boxRef.current!.clientWidth - half, place[0]))}px ${place[1]}px`;
  }, [still]);
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
    dotRef.current = dot;
    if (still) draw(0);
  }, [draw, dot, still]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const scene = (sceneRef.current = assemble(canvas, () => drawRef.current(0)));
    if (!scene) return setFailed(true);
    const measure = new ResizeObserver((entries) => {
      const { width, height } = entries.at(-1)!.contentRect;
      scene.resize(width, height);
      drawRef.current(0);
    });
    measure.observe(canvas);
    const forget = followTheme(({ ink, accent }) => {
      const paper = parseColor(getComputedStyle(document.documentElement).getPropertyValue('--bg')) ?? [1, 1, 1];
      scene.dress({ ink, accent, paper });
      drawRef.current(0);
    });
    return () => {
      measure.disconnect();
      forget();
      scene.dispose();
      sceneRef.current = null;
    };
  }, [assemble]);

  useAnimationFrame((_, delta) => draw(delta), inView && !still);

  useImperativeHandle(ref, () => ({
    tell(by) {
      if (sceneRef.current) by(sceneRef.current, still);
      if (still) draw(0);
    },
  }), [still, draw]);

  const local = (event: React.PointerEvent | WheelEvent) => {
    const { left, top } = boxRef.current!.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top] as const;
  };
  const now = () => performance.now() / 1000;
  /** Moves the camera, and draws it where no loop does. */
  const move = (by: (scene: S) => void) => {
    if (sceneRef.current) by(sceneRef.current);
    if (still) draw(0);
  };

  useEffect(() => {
    const box = boxRef.current!;
    // Only a pinch zooms. A plain wheel goes on scrolling the page.
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      sceneRef.current?.view.wheel(event.deltaY * 4, ...local(event));
      if (still) draw(0);
    };
    box.addEventListener('wheel', wheel, { passive: false });
    return () => box.removeEventListener('wheel', wheel);
  }, [still, draw]);

  const zoom = (by: number) => move(({ view }) => view.wheel(-by, 0, 0));
  const drag = (event: React.PointerEvent) => {
    const fingers = fingersRef.current;
    const [x, y] = local(event);
    const before = fingers.get(event.pointerId);
    if (!before) return event.pointerType === 'mouse' && setDot(sceneRef.current?.dotAt(x, y) ?? -1);
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
    fingers.set(event.pointerId, [x, y]);
    if (!other) return move(({ view }) => view.move(now(), x, y));
    const apart = (at: readonly [number, number]) => Math.max(1, Math.hypot(at[0] - other[0], at[1] - other[1]));
    move(({ view }) => view.pinch(apart([x, y]) / apart(before), x, y));
  };
  const lift = (event: React.PointerEvent) => {
    const [x, y] = local(event);
    const fingers = fingersRef.current;
    if (!fingers.delete(event.pointerId)) return;
    const [left] = fingers.values();
    // The finger that stays takes over where it is.
    move(({ view }) => (left ? view.grab(now(), ...left) : view.release(now())));
    if (event.type !== 'pointerup' || Math.hypot(x - downRef.current[0], y - downRef.current[1]) >= TAP) return;
    const tapped = sceneRef.current?.dotAt(x, y) ?? -1;
    setDot(tapped);
    onTap?.(tapped);
  };

  const name = dot >= 0 ? nameOf(dot) : undefined;
  return (
    <div className="stage-view" ref={boxRef}>
      <canvas
        ref={canvasRef}
        role="application"
        aria-label={`${says} Arrow keys turn it, and plus and minus zoom.`}
        tabIndex={0}
        onKeyDown={(event) => {
          // With those the browser does something of its own.
          if (event.ctrlKey || event.metaKey || event.altKey) return;
          const by = ARROWS[event.key];
          if (by) move((scene) => scene.turn(...by));
          else if (event.key === '+' || event.key === '-') zoom(event.key === '+' ? CLOSER : -CLOSER);
          else if (event.key === 'Enter' && sceneRef.current) {
            const next = walk(sceneRef.current, dot, event.shiftKey ? -1 : 1);
            if (next < 0) return;
            setDot(next);
            onTap?.(next);
          }
          else if (event.key === 'Escape') setDot(-1);
          else return;
          event.preventDefault();
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          const at = local(event);
          fingersRef.current.set(event.pointerId, at);
          downRef.current = at;
          sceneRef.current?.view.grab(now(), ...at);
          setDot(-1);
        }}
        onPointerMove={drag}
        onPointerUp={lift}
        onPointerCancel={lift}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setDot(-1)}
      />
      {name && <span className="stage-view__name t-meta" ref={labelRef}><span role="status">{name}</span></span>}
      {(failed || empty) && <div className="stage-view__none">{failed ? failing : empty}</div>}
      {!failed && !empty && (
        <div className="stage-view__zoom">
          <button type="button" aria-label="Closer" onClick={() => zoom(CLOSER)}><Icon name="plus" /></button>
          <button type="button" aria-label="Farther away" onClick={() => zoom(-CLOSER)}><Icon name="minus" /></button>
        </div>
      )}
    </div>
  );
}
