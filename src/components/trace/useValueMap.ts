import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { FieldTheme } from '@/lib/field/protocol';
import type { Trace } from '@/lib/shader/interpret';
import type { Target } from '@/lib/shader/probe';
import { callChain } from '@/lib/trace/annotate';
import type { Moment, Reading, ValueMap } from '@/lib/trace/map';

export type Mapped = {
  target: Target;
  component: number;
  /** Components of the value, of which one is shown. */
  size: number;
  /** The statement as it is written, the calls that led to it, and its line. */
  text: string;
  chain: string;
  line: number;
};

/** Readings change every frame and are read by people: a few a second will do. */
const REPORT_EVERY = 100;

/** The map under the particles: what it shows, and what it says about it. */
export function useValueMap(canvas: RefObject<HTMLCanvasElement | null>) {
  const mapRef = useRef<ValueMap | null>(null);
  const momentRef = useRef<Moment | null>(null);
  const reportedRef = useRef(0);
  /** Goes up with every value asked for: what draws maps is fetched with the first, and another may be wanted by then. */
  const askedRef = useRef(0);
  const [mapped, setMapped] = useState<Mapped | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  /** The first reading of each map, which is the one worth saying aloud. */
  const [first, setFirst] = useState<Reading | null>(null);
  const [failed, setFailed] = useState<'unsupported' | 'broken' | null>(null);

  useEffect(() => () => {
    askedRef.current = Infinity;
    mapRef.current?.dispose();
    mapRef.current = null;
  }, []);

  const show = useCallback((moment: Moment | null, now = performance.now()) => {
    if (!moment) return;
    momentRef.current = moment;
    const seen = mapRef.current?.show(moment);
    if (!seen || now - reportedRef.current < REPORT_EVERY) return;
    reportedRef.current = now;
    setReading(seen);
    setFirst((known) => known ?? seen);
  }, []);

  /** Theme and size, kept for a map that is made only once it is asked for. */
  const looksRef = useRef<{ theme?: FieldTheme; size?: [number, number, number] }>({});
  const setTheme = useCallback((theme: FieldTheme) => {
    looksRef.current.theme = theme;
    mapRef.current?.setTheme(theme);
    show(momentRef.current);
  }, [show]);
  const resize = useCallback((...size: [number, number, number]) => {
    looksRef.current.size = size;
    mapRef.current?.resize(...size);
    show(momentRef.current);
  }, [show]);

  const forget = useCallback(() => {
    setReading(null);
    setFirst(null);
  }, []);

  const draw = useCallback(async (trace: Trace, next: Mapped, asked = ++askedRef.current) => {
    const { createMap } = await import('@/lib/trace/map');
    if (asked !== askedRef.current) return;
    const map = (mapRef.current ??= canvas.current && createMap(canvas.current));
    if (!map) return setFailed('unsupported');
    const { theme, size } = looksRef.current;
    if (theme) map.setTheme(theme);
    if (size) map.resize(...size);
    setMapped(next);
    forget(); // The last numbers are of another value.
    await map.aim(trace.shader, next.target, next.component);
    setFailed(null);
    reportedRef.current = 0;
    show(momentRef.current);
  }, [canvas, show, forget]);

  /** Maps what a statement of a trace gives, beginning with its first component. */
  const aim = useCallback(async (trace: Trace, event: number, line: number) => {
    const asked = ++askedRef.current;
    const { targetOf } = await import('@/lib/shader/probe');
    const target = targetOf(trace, event);
    await draw(trace, { target, component: 0, size: trace.values[event].length, text: trace.shader.source.slice(target.statement.start, target.statement.end), chain: callChain(trace, event), line }, asked);
  }, [draw]);

  const close = useCallback(() => {
    askedRef.current += 1;
    mapRef.current?.clear();
    setMapped(null);
    forget();
  }, [forget]);

  /** The driver may refuse a map, and the network the code for it. */
  const attempt = useCallback((made: Promise<void>) => void made.catch(() => setFailed('broken')), []);

  return {
    mapped, reading, first, failed, close,
    aim: useCallback((...asked: Parameters<typeof aim>) => attempt(aim(...asked)), [aim, attempt]),
    draw: useCallback((trace: Trace, next: Mapped) => attempt(draw(trace, next)), [draw, attempt]),
    show, setTheme, resize,
  };
}
