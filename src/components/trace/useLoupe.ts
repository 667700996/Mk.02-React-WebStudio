import { useEffect, useRef, type RefObject } from 'react';
import { closer, pictured, type Part } from '@/lib/trace/loupe';

/** Pixels that a press may move and still be a click. */
const SLACK = 4;

/**
 * Moves the loupe by hand: a drag moves the picture, two fingers or the wheel with Ctrl bring it
 * closer. That is also how a browser reports two fingers on a trackpad. True in the ref that comes
 * back: the last press was a drag, so the click after it is none.
 */
export function useLoupe(stageRef: RefObject<HTMLElement | null>, partRef: RefObject<Part | null>, show: (part: Part) => void) {
  const dragged = useRef(false);
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(() => {
    const stage = stageRef.current!;
    const at = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
      const box = stage.getBoundingClientRect();
      return { x: (clientX - box.left) / box.width, y: 1 - (clientY - box.top) / box.height };
    };
    /** The point that is held, and how far apart the fingers were. */
    let held: { point: { x: number; y: number }; scale: number; apart: number } | null = null;
    /** Shows it at another place, as much larger as the fingers have moved apart. */
    const carry = (to: { x: number; y: number }, apart: number) => {
      const scale = held!.scale * (held!.apart / apart);
      showRef.current({ x: held!.point.x - (to.x - 0.5) * scale, y: held!.point.y - (to.y - 0.5) * scale, scale });
    };
    const take = (place: { x: number; y: number }, apart: number) => (held = partRef.current && { point: pictured(partRef.current, place.x, place.y), scale: partRef.current.scale, apart });

    let pressed: PointerEvent | null = null;
    const down = (event: PointerEvent) => {
      dragged.current = false;
      if (event.pointerType === 'touch' || event.button || !partRef.current || partRef.current.scale === 1) return;
      pressed = event;
      take(at(event), 1);
    };
    const move = (event: PointerEvent) => {
      if (!pressed || !held) return;
      if (!dragged.current && Math.hypot(event.clientX - pressed.clientX, event.clientY - pressed.clientY) < SLACK) return;
      if (!dragged.current) stage.setPointerCapture(event.pointerId);
      dragged.current = true;
      carry(at(event), 1);
    };
    const up = () => (pressed = null);

    const middle = ([a, b]: Touch[]) => ({ place: at({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }), apart: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) });
    const touch = (event: TouchEvent) => {
      if (event.touches.length !== 2 || !partRef.current) return;
      event.preventDefault(); // Or the whole page would grow.
      const { place, apart } = middle([...event.touches]);
      if (event.type === 'touchstart') take(place, apart);
      else if (held) carry(place, apart);
    };
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey || !partRef.current) return;
      event.preventDefault();
      const { x, y } = at(event);
      showRef.current(closer(partRef.current, Math.exp(-0.01 * event.deltaY), x, y));
    };

    const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, touchstart: touch, touchmove: touch, wheel } as Record<string, (event: never) => void>;
    for (const [name, listener] of Object.entries(events)) stage.addEventListener(name, listener as EventListener, { passive: false });
    return () => {
      for (const [name, listener] of Object.entries(events)) stage.removeEventListener(name, listener as EventListener);
    };
  }, [stageRef, partRef]);
  return dragged;
}
