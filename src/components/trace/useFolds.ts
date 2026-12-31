import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useLayer } from '@/components/trace/useLayer';
import type { FieldTheme } from '@/lib/field/protocol';
import type { Shader } from '@/lib/shader/ir';
import type { Folds, FoldsReading } from '@/lib/trace/folds';
import type { Moment } from '@/lib/trace/map';
import type { Ring } from '@/lib/trace/ring';
import type { Language } from '@/lib/trace/twin';

export const HORIZON = { min: 2, max: 12, start: 8 };

/** What became of the ring, in words that change a few times a second at most. */
export type RingReading = Pick<Ring, 'stretched' | 'foretold' | 'seconds' | 'age'>;

/** The folds under the particles, and the ring that puts them to the test. */
export function useFolds(canvas: RefObject<HTMLCanvasElement | null>, outline: RefObject<SVGPathElement | null>) {
  const foldsRef = useRef<Folds | null>(null);
  /** The one being made, so that a second visit in the meantime does not make another. */
  const comingRef = useRef<Promise<Folds | null> | null>(null);
  const ringRef = useRef<Ring | null>(null);
  const dropsRef = useRef(0);
  const openRef = useRef(false);
  const horizonRef = useRef(HORIZON.start);
  const flowRef = useRef<Shader | undefined>(undefined);
  const tornRef = useRef<{ x: number; y: number } | null>(null);
  /** A ring was asked for before anybody knew where the flow tears. */
  const waitingRef = useRef(false);
  const { momentRef, looksRef, trouble, setTrouble, due, soon } = useLayer();
  const [horizon, setHorizonState] = useState(HORIZON.start);
  const [reading, setReading] = useState<FoldsReading | null>(null);
  const [ring, setRing] = useState<RingReading | null>(null);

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

  const tell = useCallback(() => {
    if (!due()) return;
    const { stretched, foretold, seconds, age } = ringRef.current!;
    setRing({ stretched, foretold, seconds, age });
  }, [due]);

  /** Takes the ring out, and with it whatever was asked about it. */
  const forget = useCallback(() => {
    dropsRef.current += 1;
    waitingRef.current = false;
    ringRef.current?.forget();
    ringRef.current = null;
    trace();
    setRing(null);
  }, [trace]);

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
  }, [momentRef, trace, tell]);

  /** Drops a ring: where it is told, or on a line where the flow tears. */
  const drop = useCallback(async (at?: { x: number; y: number }) => {
    const place = at ?? tornRef.current;
    forget();
    if (!place) return void (waitingRef.current = true);
    const mine = dropsRef.current;
    const code = await import('@/lib/trace/ring').catch(() => null);
    if (!code) return setTrouble('offline');
    if (!momentRef.current || mine !== dropsRef.current) return;
    const ring = await code.dropRing(momentRef.current.input, place.x, place.y, horizonRef.current, flowRef.current);
    if (!openRef.current || mine !== dropsRef.current) return ring.forget();
    ringRef.current = ring;
    trace();
    const report = () => {
      if (ringRef.current !== ring) return;
      soon();
      tell();
    };
    report();
    void ring.forecast.then(report); // Also when the field stands still.
  }, [forget, momentRef, setTrouble, soon, trace, tell]);

  const close = useCallback(() => {
    openRef.current = false;
    foldsRef.current?.clear();
    tornRef.current = null;
    forget();
    setReading(null);
    setTrouble(null);
  }, [forget, setTrouble]);

  const open = useCallback(async () => {
    openRef.current = true;
    const code = await import('@/lib/trace/folds').catch(() => null);
    if (!openRef.current) return;
    if (!code || !canvas.current) return setTrouble('offline');
    comingRef.current ??= code.createFolds(canvas.current, (next) => {
      tornRef.current = next.torn;
      setReading(next);
      if (waitingRef.current) void drop();
    }).catch(() => null);
    const folds = await comingRef.current;
    if (!openRef.current) return;
    if (!folds) return setTrouble('unsupported');
    foldsRef.current = folds;
    const { theme, size } = looksRef.current;
    if (theme) folds.setTheme(theme);
    if (flowRef.current) await folds.setFlow(flowRef.current);
    if (!openRef.current) return;
    if (size) folds.resize(...size);
    if (momentRef.current) folds.show(momentRef.current.input);
  }, [canvas, drop, looksRef, momentRef, setTrouble]);

  const setTheme = useCallback((theme: FieldTheme) => {
    looksRef.current.theme = theme;
    if (openRef.current) foldsRef.current?.setTheme(theme);
  }, [looksRef]);
  const resize = useCallback((...size: [number, number, number]) => {
    looksRef.current.size = size;
    // A field that stands still sends no new moment, and yet its shape has changed.
    if (momentRef.current) momentRef.current = { ...momentRef.current, input: { ...momentRef.current.input, aspect: size[0] / Math.max(1, size[1]) } };
    if (openRef.current) foldsRef.current?.resize(...size);
  }, [looksRef, momentRef]);
  /** Another flow: another picture, and what the ring was told no longer holds. */
  const setFlow = useCallback((shader: Shader) => {
    flowRef.current = shader;
    tornRef.current = null;
    forget();
    if (openRef.current) void foldsRef.current?.setFlow(shader);
  }, [forget]);
  const setHorizon = useCallback((seconds: number) => {
    horizonRef.current = seconds;
    setHorizonState(seconds);
    foldsRef.current?.setHorizon(seconds);
  }, []);

  return { horizon, reading, ring, trouble, open, close, show, drop, setTheme, resize, setHorizon, setFlow };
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
