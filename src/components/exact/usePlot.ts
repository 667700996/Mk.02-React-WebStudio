import { useCallback, useEffect, useReducer, useRef, useState, type RefObject } from 'react';
import { createPlotScene, type PlotScene, type ViewName } from '@/components/exact/plotScene';
import type { Frame } from '@/exact/plot/machine';
import { begin, learn } from '@/exact/progress';
import type { News, Order } from '@/exact/session';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { parseColor } from '@/lib/color';
import { followTheme } from '@/lib/fieldTheme';

/** More threads than this hardly help, and the page needs one for itself. */
const MOST = 6;
/** Pixels of the picture. Beyond that the ones of the screen are too many for a moment's work. */
const MOST_PIXELS = 3.4e6;
/** No window, before the first one is there. */
const NO_FRAME: Frame = { digits: 1, power: 0, column: 0n, row: 0n, width: 0, height: 0 };

export type Size = { /** Pixels of the picture, and how many of them make one of the page. */ width: number; height: number; ratio: number };

/** A picture of a formula: the canvas it is on, the threads that prove it, and how far they are. */
export function usePlot(canvasRef: RefObject<HTMLCanvasElement | null>) {
  const [progress, tell] = useReducer(learn, begin(0, NO_FRAME, 0));
  const [size, setSize] = useState<Size | null>(null);
  const still = useReducedMotion();
  const stillRef = useRef(still);
  const sceneRef = useRef<PlotScene | null>(null);
  const threadsRef = useRef<Worker[]>([]);
  const turnRef = useRef({ turn: 0, text: '', drawn: 0, usually: 0 });
  /** Asks for one frame, and for more of them as long as something moves. */
  const wakeRef = useRef(() => {});

  useEffect(() => {
    stillRef.current = still;
    wakeRef.current();
  }, [still]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const scene = (sceneRef.current = createPlotScene(canvas, () => wakeRef.current()));
    let request = 0;
    let last = 0;
    const paint = (now: number) => {
      request = 0;
      const isMoving = scene.draw(Math.min(0.1, (now - last) / 1000), stillRef.current);
      last = now;
      if (isMoving) request = requestAnimationFrame(paint);
    };
    wakeRef.current = () => {
      if (request) return;
      last = performance.now();
      request = requestAnimationFrame(paint);
    };
    const measure = new ResizeObserver((entries) => {
      const { width, height } = entries.at(-1)!.contentRect;
      if (!width || !height) return;
      // A line is one pixel wide. On the finest screens nobody would see it, and there each is two by two of theirs.
      const dots = Math.round(devicePixelRatio);
      const ratio = Math.max(1, Math.min(dots > 2 ? dots / 2 : dots, Math.floor(Math.sqrt(MOST_PIXELS / (width * height)))));
      setSize({ width: Math.round(width * ratio), height: Math.round(height * ratio), ratio });
    });
    measure.observe(canvas);
    const forget = followTheme(({ ink, accent }) => {
      scene.dress({ ink, accent, paper: parseColor(getComputedStyle(document.documentElement).getPropertyValue('--bg')) ?? [1, 1, 1] });
      wakeRef.current();
    });
    return () => {
      cancelAnimationFrame(request);
      wakeRef.current = () => {};
      measure.disconnect();
      forget();
      scene.dispose();
      sceneRef.current = null;
    };
  }, [canvasRef]);

  useEffect(() => {
    const turn = turnRef.current;
    const threads = Array.from({ length: Math.max(1, Math.min(MOST, navigator.hardwareConcurrency - 1 || 1)) }, () => new Worker(new URL('../../exact/exact.worker.ts', import.meta.url), { type: 'module' }));
    const hear = ({ data: news }: MessageEvent<News>) => {
      const scene = sceneRef.current;
      if (news.turn !== turn.turn || !scene) return;
      if (news.kind === 'blocks') {
        scene.put(news.blocks);
        tell({ kind: 'sized', turn: news.turn, counts: [...scene.counts] });
        return wakeRef.current();
      }
      if (news.kind === 'usual') return scene.putUsual(news.row, news.drawn);
      tell(news);
      if (news.kind === 'compared') scene.mark(news.wrong);
      if (news.kind === 'drawn') turn.drawn += 1;
      if (news.kind === 'usually') turn.usually += 1;
      if (news.kind === 'drawn' && turn.drawn === threads.length) scene.finish();
      if ((news.kind === 'drawn' || news.kind === 'usually') && turn.drawn === threads.length && turn.usually === threads.length) {
        threads[0].postMessage({ kind: 'compare', turn: turn.turn, ...scene.both() } satisfies Order);
      }
      wakeRef.current();
    };
    for (const thread of threads) {
      thread.onmessage = hear;
      thread.onerror = (event) => {
        event.preventDefault();
        tell({ kind: 'failed' });
      };
    }
    threadsRef.current = threads;
    return () => threads.forEach((thread) => thread.terminate());
  }, []);

  /** Draws a formula in a window. If it is the same formula as before, what is seen already is taken along. */
  const draw = useCallback((text: string, frame: Frame, glides: boolean) => {
    const threads = threadsRef.current;
    const turn = turnRef.current;
    sceneRef.current?.open(frame, text === turn.text, glides);
    Object.assign(turn, { turn: turn.turn + 1, text, drawn: 0, usually: 0 });
    tell({ kind: 'begun', progress: begin(turn.turn, frame, threads.length) });
    threads.forEach((thread, index) => thread.postMessage({ kind: 'draw', turn: turn.turn, text, frame, share: { index, of: threads.length } } satisfies Order));
    wakeRef.current();
  }, []);
  /** Asks for the proof of a pixel. */
  const ask = useCallback((x: number, y: number) => {
    const threads = threadsRef.current;
    threads[threads.length - 1].postMessage({ kind: 'ask', turn: turnRef.current.turn, x, y } satisfies Order);
  }, []);
  const look = useCallback((view: ViewName) => {
    sceneRef.current?.look(view);
    wakeRef.current();
  }, []);

  return { progress, size, still, draw, ask, look, nearest: useCallback((x: number, y: number, reach: number) => sceneRef.current?.nearest(x, y, reach) ?? ([x, y] as const), []) };
}
