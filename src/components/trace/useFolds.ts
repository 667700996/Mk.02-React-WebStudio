import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { FieldTheme } from '@/lib/field/protocol';
import type { Folds, FoldsReading } from '@/lib/trace/folds';
import type { Shader } from '@/lib/shader/ir';
import type { Moment } from '@/lib/trace/map';
import type { Ring } from '@/lib/trace/ring';
import type { Language } from '@/lib/trace/twin';

export const HORIZON = { min: 2, max: 12, start: 8 };

/** What became of the ring, in words that change a few times a second at most. */
export type RingReading = Pick<Ring, 'stretched' | 'foretold' | 'seconds' | 'age'>;

const REPORT_EVERY = 100;

/** The folds under the particles, and the ring that puts them to the test. */
export function useFolds(canvas: RefObject<HTMLCanvasElement | null>, outline: RefObject<SVGPathElement | null>) {
  const foldsRef = useRef<Folds | null>(null);
  /** The one being made, so that a second visit in the meantime does not make another. */
  const comingRef = useRef<Promise<Folds | null> | null>(null);
  const momentRef = useRef<Moment | null>(null);
  const ringRef = useRef<Ring | null>(null);
  const openRef = useRef(false);
  const horizonRef = useRef(HORIZON.start);
  const flowRef = useRef<Shader | undefined>(undefined);
  const reportedRef = useRef(0);
  const dropsRef = useRef(0);
  const tornRef = useRef<{ x: number; y: number } | null>(null);
  const [horizon, setHorizonState] = useState(HORIZON.start);
  const [reading, setReading] = useState<FoldsReading | null>(null);
  const [ring, setRing] = useState<RingReading | null>(null);
  const [failed, setFailed] = useState(false);
  const looksRef = useRef<{ theme?: FieldTheme; size?: [number, number, number] }>({});

  useEffect(() => () => {
    openRef.current = false;
    ringRef.current?.forget();
    void comingRef.current?.then((folds) => folds?.dispose(), () => {});
    comingRef.current = foldsRef.current = null;
  }, []);

  const trace = useCallback(() => {
    const [path, points] = [outline.current, ringRef.current?.points];
    if (!path) return;
    let line = '';
    if (points) for (let i = 0; i < points.length; i += 2) line += `${i ? 'L' : 'M'}${(points[i] * 1000).toFixed(1)} ${((1 - points[i + 1]) * 1000).toFixed(1)}`;
    path.setAttribute('d', line && `${line}Z`);
  }, [outline]);

  const tell = useCallback((now = performance.now()) => {
    if (now - reportedRef.current < REPORT_EVERY) return;
    reportedRef.current = now;
    const { stretched, foretold, seconds, age } = ringRef.current!;
    setRing({ stretched, foretold, seconds, age });
  }, []);

  /** Each step of the field moves the ring as well. A repeated moment is only drawn again. */
  const show = useCallback((moment: Moment) => {
    const moved = momentRef.current?.input.time !== moment.input.time;
    momentRef.current = moment;
    if (!openRef.current) return;
    foldsRef.current?.show(moment.input);
    const ring = ringRef.current;
    if (!ring || !moved) return;
    if (ring.age < ring.seconds) ring.advance(moment.input);
    trace();
    tell();
  }, [trace, tell]);

  /** Drops a ring: where it is told, or on a line where the flow tears. */
  const drop = useCallback(async (at?: { x: number; y: number }) => {
    const [moment, place] = [momentRef.current, at ?? tornRef.current];
    if (!moment || !place) return;
    ringRef.current?.forget();
    const drop = ++dropsRef.current;
    const { dropRing } = await import('@/lib/trace/ring');
    const ring = await dropRing(moment.input, place.x, place.y, horizonRef.current, flowRef.current);
    if (!openRef.current || drop !== dropsRef.current) return;
    ringRef.current = ring;
    trace();
    const report = () => {
      if (ringRef.current !== ring) return;
      reportedRef.current = 0;
      tell();
    };
    report();
    void ring.forecast.then(report); // Also when the field stands still.
  }, [trace, tell]);

  const close = useCallback(() => {
    openRef.current = false;
    foldsRef.current?.clear();
    ringRef.current?.forget();
    ringRef.current = null;
    trace();
    setRing(null);
    setReading(null);
  }, [trace]);

  const open = useCallback(async () => {
    openRef.current = true;
    comingRef.current ??= import('@/lib/trace/folds').then(({ createFolds }) => canvas.current && createFolds(canvas.current, (next) => {
      tornRef.current = next.torn;
      setReading(next);
    }));
    const folds = await comingRef.current.catch(() => null); // The driver may refuse. The panel says so.
    if (!openRef.current) return;
    if (!folds) return setFailed(true);
    foldsRef.current = folds;
    const { theme, size } = looksRef.current;
    if (theme) folds.setTheme(theme);
    if (flowRef.current) await folds.setFlow(flowRef.current);
    if (!openRef.current) return;
    if (size) folds.resize(...size);
    if (momentRef.current) folds.show(momentRef.current.input);
  }, [canvas]);

  const setTheme = useCallback((theme: FieldTheme) => {
    looksRef.current.theme = theme;
    if (openRef.current) foldsRef.current?.setTheme(theme);
  }, []);
  const resize = useCallback((...size: [number, number, number]) => {
    looksRef.current.size = size;
    // A field that stands still sends no new moment, and yet its shape has changed.
    if (momentRef.current) momentRef.current = { ...momentRef.current, input: { ...momentRef.current.input, aspect: size[0] / Math.max(1, size[1]) } };
    if (openRef.current) foldsRef.current?.resize(...size);
  }, []);
  /** Another flow: another picture, and what the ring was told no longer holds. */
  const setFlow = useCallback((shader: Shader) => {
    flowRef.current = shader;
    dropsRef.current += 1;
    ringRef.current?.forget();
    ringRef.current = null;
    trace();
    setRing(null);
    if (openRef.current) void foldsRef.current?.setFlow(shader);
  }, [trace]);
  const setHorizon = useCallback((seconds: number) => {
    horizonRef.current = seconds;
    setHorizonState(seconds);
    foldsRef.current?.setHorizon(seconds);
  }, []);

  return { horizon, reading, ring, failed, open, close, show, drop, setTheme, resize, setHorizon, setFlow };
}

/** The derivative that draws the folds, as text, while it is wanted. */
export function useDerivative(wanted: boolean, language: Language, shader: Shader | undefined): string | null {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let stale = false;
    import('@/lib/trace/folds').then(({ writtenDerivative }) => !stale && setText(writtenDerivative(language, shader)), () => {});
    return () => {
      stale = true;
      setText(null);
    };
  }, [wanted, language, shader]);
  return text;
}
