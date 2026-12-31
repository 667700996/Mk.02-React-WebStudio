import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useLayer } from '@/components/trace/useLayer';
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

/** The map under the particles: what it shows, and what it says about it. */
export function useValueMap(canvas: RefObject<HTMLCanvasElement | null>) {
  const mapRef = useRef<ValueMap | null>(null);
  /** Goes up with every value asked for: another may be wanted by the time the last one can be drawn. */
  const askedRef = useRef(0);
  const { momentRef, looksRef, trouble, setTrouble, due, soon } = useLayer();
  const [mapped, setMapped] = useState<Mapped | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  /** The first reading of each map, which is the one worth saying aloud. */
  const [first, setFirst] = useState<Reading | null>(null);

  useEffect(() => () => {
    askedRef.current = Infinity;
    mapRef.current?.dispose();
    mapRef.current = null;
  }, []);

  const show = useCallback((moment: Moment | null) => {
    if (!moment) return;
    momentRef.current = moment;
    const seen = mapRef.current?.show(moment);
    if (!seen || !due()) return;
    setReading(seen);
    setFirst((known) => known ?? seen);
  }, [momentRef, due]);

  const setTheme = useCallback((theme: FieldTheme) => {
    looksRef.current.theme = theme;
    mapRef.current?.setTheme(theme);
    show(momentRef.current);
  }, [looksRef, momentRef, show]);
  const resize = useCallback((...size: [number, number, number]) => {
    looksRef.current.size = size;
    mapRef.current?.resize(...size);
    show(momentRef.current);
  }, [looksRef, momentRef, show]);

  /** Shows a value as the map of it is made. The last numbers are of another one. */
  const draw = useCallback(async (trace: Trace, next: Mapped, asked = ++askedRef.current) => {
    const code = await import('@/lib/trace/map').catch(() => null);
    if (asked !== askedRef.current) return;
    if (!code) return setTrouble('offline');
    const map = (mapRef.current ??= canvas.current && code.createMap(canvas.current));
    if (!map) return setTrouble('unsupported');
    const { theme, size } = looksRef.current;
    if (theme) map.setTheme(theme);
    if (size) map.resize(...size);
    setMapped(next);
    setReading(null);
    setFirst(null);
    const refused = await map.aim(trace.shader, next.target, next.component).then(() => false, () => true);
    if (asked !== askedRef.current) return;
    setTrouble(refused ? 'broken' : null);
    soon();
    if (!refused) show(momentRef.current);
  }, [canvas, looksRef, momentRef, setTrouble, show, soon]);

  /** Maps what a statement of a trace gives, beginning with its first component. */
  const aim = useCallback(async (trace: Trace, event: number, line: number) => {
    const asked = ++askedRef.current;
    const code = await import('@/lib/shader/probe').catch(() => null);
    if (asked !== askedRef.current) return;
    if (!code) return setTrouble('offline');
    const target = code.targetOf(trace, event);
    await draw(trace, { target, component: 0, size: trace.values[event].length, text: trace.shader.source.slice(target.statement.start, target.statement.end), chain: callChain(trace, event), line }, asked);
  }, [draw, setTrouble]);

  const close = useCallback(() => {
    askedRef.current += 1;
    mapRef.current?.clear();
    setMapped(null);
    setReading(null);
    setFirst(null);
    setTrouble(null);
  }, [setTrouble]);

  return { mapped, reading, first, trouble, aim, draw, close, show, setTheme, resize };
}
