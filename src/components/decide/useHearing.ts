import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { Ask } from '@/decide/asks';
import type { File, News, Order } from '@/decide/decide.worker';
import type { Pace } from '@/decide/pace';
import { BEGINNING, change } from '@/components/decide/hearingState';

/** One question at a time, thought about in another thread. What is only for the eye goes to `onNews` without a render. */
export function useHearing(onNews: (news: News) => void) {
  const [hearing, tell] = useReducer(change, BEGINNING);
  const workerRef = useRef<Worker | null>(null);
  const turnRef = useRef(0);
  const newsRef = useRef(onNews);

  useEffect(() => {
    newsRef.current = onNews;
  });
  useEffect(() => () => workerRef.current?.terminate(), []);

  const order = (order: Order) => workerRef.current?.postMessage(order);

  const ask = useCallback((question: Ask, pace: Pace) => {
    // A search that checks its proof hears nothing until it is done, so each question gets a thread of its own.
    workerRef.current?.terminate();
    const worker = (workerRef.current = new Worker(new URL('../../decide/decide.worker.ts', import.meta.url), { type: 'module' }));
    const turn = ++turnRef.current;
    worker.onmessage = ({ data }: MessageEvent<News>) => {
      if (data.turn !== turnRef.current) return;
      tell(data);
      newsRef.current(data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      if (turn === turnRef.current) tell({ turn, kind: 'refused', message: 'The search broke off. That is a mistake of this page, and asking again may help' });
    };
    tell({ kind: 'begin', pace });
    worker.postMessage({ kind: 'ask', turn, ask: question, pace } satisfies Order);
  }, []);

  const go = useCallback((pace: Pace) => {
    order({ kind: 'pace', pace });
    tell({ kind: 'pace', pace });
  }, []);
  const step = useCallback(() => {
    order({ kind: 'step' });
    tell({ kind: 'pace', pace: 'paused' });
  }, []);

  const print = useCallback((file: File) => order({ kind: 'print', file }), []);

  return { hearing, ask, go, step, print };
}
