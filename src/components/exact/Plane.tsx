import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import Icon from '@/components/Icon';
import { ticksOf } from '@/exact/plot/axes';
import type { Frame } from '@/exact/plot/machine';

const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Pixels of the page that an arrow key moves the window. */
const STEP = 64;
/** Between two lines of the grid lie at least so many, and on a narrow page a share of its width. */
const APART = 120;
const SHARE = 1 / 6;
const CLOSER = 2;
const ZOOM_PER_PIXEL = 0.008;
/** What a label needs at the end of its axis, where it would run into the others. */
const ROOM = [72, 48] as const;
/** A finger that moves less than this has tapped. */
const TAP = 6;

type PlaneProps = {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  frame: Frame | null;
  /** Pixels of the picture for one of the page. */
  ratio: number;
  says: string;
  /** The pixel whose proof is shown. */
  chosen: readonly [x: number, y: number] | null;
  /** Points with a name of their own. */
  marks: readonly (readonly [x: number, y: number])[];
  /** All places are in pixels of the picture. */
  onMove: (across: number, down: number, glides: boolean) => void;
  onZoom: (factor: number, x: number, y: number, glides: boolean) => void;
  onChoose: (x: number, y: number, byHand: boolean) => void;
  children?: ReactNode;
};

/** The window on the plane, to be moved by hand. */
export default function Plane({ canvasRef, frame, ratio, says, chosen, marks, onMove, onZoom, onChoose, children }: PlaneProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const fingersRef = useRef(new Map<number, readonly [number, number]>());
  const downRef = useRef<readonly [number, number]>([0, 0]);
  /** What the hand has done since the last frame. */
  const handRef = useRef({ request: 0, across: 0, down: 0, factor: 1, x: 0, y: 0 });
  const doRef = useRef({ onMove, onZoom });
  useEffect(() => {
    doRef.current = { onMove, onZoom };
  });

  /** A hand reports more often than the screen shows anything, so its movements are gathered for each frame. */
  const gather = useMemo(() => () => {
    const hand = handRef.current;
    hand.request ||= requestAnimationFrame(() => {
      const { across, down, factor, x, y } = hand;
      Object.assign(hand, { request: 0, across: 0, down: 0, factor: 1 });
      if (across || down) doRef.current.onMove(across, down, false);
      if (factor !== 1) doRef.current.onZoom(factor, x, y, false);
    });
  }, []);
  const local = (event: { clientX: number; clientY: number }) => {
    const { left, top } = boxRef.current!.getBoundingClientRect();
    return [(event.clientX - left) * ratio, (event.clientY - top) * ratio] as const;
  };

  useEffect(() => {
    const box = boxRef.current!;
    // Only a pinch zooms. A plain wheel goes on scrolling the page.
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const { left, top } = box.getBoundingClientRect();
      const hand = handRef.current;
      hand.factor *= Math.exp(-event.deltaY * ZOOM_PER_PIXEL);
      [hand.x, hand.y] = [(event.clientX - left) * ratio, (event.clientY - top) * ratio];
      gather();
    };
    box.addEventListener('wheel', wheel, { passive: false });
    return () => box.removeEventListener('wheel', wheel);
  }, [gather, ratio]);
  useEffect(() => {
    const hand = handRef.current;
    return () => cancelAnimationFrame(hand.request);
  }, []);

  const drag = (event: React.PointerEvent) => {
    const fingers = fingersRef.current;
    const hand = handRef.current;
    const before = fingers.get(event.pointerId);
    if (!before) return;
    const [x, y] = local(event);
    fingers.set(event.pointerId, [x, y]);
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const apart = (at: readonly [number, number]) => Math.max(1, Math.hypot(at[0] - other[0], at[1] - other[1]));
      hand.factor *= apart([x, y]) / apart(before);
      [hand.x, hand.y] = [(x + other[0]) / 2, (y + other[1]) / 2];
    } else {
      hand.across += x - before[0];
      hand.down += y - before[1];
    }
    gather();
  };
  const lift = (event: React.PointerEvent) => {
    const [x, y] = local(event);
    if (!fingersRef.current.delete(event.pointerId) || event.type !== 'pointerup') return;
    if (Math.hypot(x - downRef.current[0], y - downRef.current[1]) < TAP * ratio) onChoose(Math.floor(x), Math.floor(y), true);
  };

  const middle = frame ? [frame.width / 2, frame.height / 2] as const : [0, 0] as const;
  const zoom = (factor: number) => (chosen ? onZoom(factor, chosen[0] + 0.5, chosen[1] + 0.5, true) : onZoom(factor, ...middle, true));
  const hasRoom = (at: number, axis: 0 | 1) => !!frame && at / ratio < (axis ? frame.height : frame.width) / ratio - ROOM[axis];
  const [across, down] = useMemo(() => {
    if (!frame) return [[], []];
    const apart = Math.min(APART * ratio, frame.width * SHARE);
    return [ticksOf(frame, 'x', apart), ticksOf(frame, 'y', apart * 0.8)];
  }, [frame, ratio]);
  return (
    <div className="plane" ref={boxRef}>
      <canvas
        ref={canvasRef}
        role="application"
        aria-label={`${says} Arrow keys move the window, plus and minus zoom, and with Shift the arrow keys choose the pixel beside.`}
        tabIndex={0}
        onKeyDown={(event) => {
          // With those the browser does something of its own.
          if (event.ctrlKey || event.metaKey || event.altKey) return;
          const by = ARROWS[event.key];
          if (by && event.shiftKey) onChoose((chosen?.[0] ?? Math.floor(middle[0])) + by[0], (chosen?.[1] ?? Math.floor(middle[1])) + by[1], false);
          else if (by) onMove(-by[0] * STEP * ratio, -by[1] * STEP * ratio, true);
          else if (event.key === '+' || event.key === '=') zoom(CLOSER);
          else if (event.key === '-') zoom(1 / CLOSER);
          else return;
          event.preventDefault();
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          downRef.current = local(event);
          fingersRef.current.set(event.pointerId, downRef.current);
        }}
        onPointerMove={drag}
        onPointerUp={lift}
        onPointerCancel={lift}
        onDoubleClick={(event) => onZoom(CLOSER, ...local(event), true)}
      />
      {/* The lines of the grid are never stronger than those of the picture. */}
      <div className="plane__grid" aria-hidden="true" style={{ '--hair': `${1 / ratio}px` } as CSSProperties}>
        {across.map(({ at, label, isZero }, i) => <span key={i} className="plane__line t-meta" data-zero={isZero || undefined} style={{ left: at / ratio }}>{hasRoom(at, 0) && <span>{label}</span>}</span>)}
        {down.map(({ at, label, isZero }, i) => <span key={i} className="plane__line plane__line--across t-meta" data-zero={isZero || undefined} style={{ top: at / ratio }}>{hasRoom(at, 1) && <span>{label}</span>}</span>)}
      </div>
      {marks.map(([x, y], i) => <span key={i} className="plane__mark" aria-hidden="true" style={{ left: x / ratio, top: y / ratio }} />)}
      {chosen && <span className="plane__chosen" aria-hidden="true" style={{ left: (chosen[0] + 0.5) / ratio, top: (chosen[1] + 0.5) / ratio }} />}
      {children ?? (
        <div className="stage-view__zoom">
          <button type="button" aria-label="Closer" onClick={() => zoom(CLOSER)}><Icon name="plus" /></button>
          <button type="button" aria-label="Farther away" onClick={() => zoom(1 / CLOSER)}><Icon name="minus" /></button>
        </div>
      )}
    </div>
  );
}
