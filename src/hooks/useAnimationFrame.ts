import { useEffect, useRef } from 'react';

/**
 * Drives `callback(timeSeconds, deltaSeconds)` on every frame while `active` is true.
 * Elapsed time is preserved across pauses so motion resumes where it left off.
 */
export function useAnimationFrame(callback: (time: number, delta: number) => void, active: boolean) {
  const callbackRef = useRef(callback);
  const elapsed = useRef(0);

  useEffect(() => {
    callbackRef.current = callback;
  });

  useEffect(() => {
    if (!active) return;

    let frame = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const delta = Math.min((now - last) / 1000, 0.1);
      last = now;
      elapsed.current += delta;
      callbackRef.current(elapsed.current, delta);
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);
}
