import { useCallback, useRef, useState } from 'react';
import type { FieldTheme } from '@/lib/field/protocol';
import type { Moment } from '@/lib/trace/map';

/** Why there is nothing to see: its code could not be fetched, the browser cannot draw it, or the driver refused. */
export type Trouble = 'offline' | 'unsupported' | 'broken';

/** Figures change every frame and are read by people: a few a second will do. */
const REPORT_EVERY = 100;

/**
 * What the map and the folds have in common. Each is fetched and made only when it is first asked for, and until then somebody has to
 * remember the moment, the theme and the size.
 */
export function useLayer() {
  const momentRef = useRef<Moment | null>(null);
  const looksRef = useRef<{ theme?: FieldTheme; size?: [number, number, number] }>({});
  const reportedRef = useRef(0);
  const [trouble, setTrouble] = useState<Trouble | null>(null);

  /** Whether it is time for new figures. After `soon` it always is. */
  const due = useCallback((now = performance.now()) => {
    if (now - reportedRef.current < REPORT_EVERY) return false;
    reportedRef.current = now;
    return true;
  }, []);
  const soon = useCallback(() => void (reportedRef.current = -Infinity), []);

  return { momentRef, looksRef, trouble, setTrouble, due, soon };
}
