import { useCallback, useEffect, useRef, useState } from 'react';
import type { Ask } from '@/decide/asks';
import type { PlainNews, PlainOrder } from '@/decide/plain.worker';

/** Lets the plain search run against the one that learns, on the same question and in its own thread. */
export function useRace(paused: boolean) {
  const [plain, setPlain] = useState<PlainNews | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const order = (order: PlainOrder) => workerRef.current?.postMessage(order);

  useEffect(() => () => workerRef.current?.terminate(), []);
  useEffect(() => order({ kind: 'pause', paused }), [paused]);

  const race = useCallback((ask: Ask) => {
    workerRef.current?.terminate();
    setPlain(null);
    const worker = (workerRef.current = new Worker(new URL('../../decide/plain.worker.ts', import.meta.url), { type: 'module' }));
    worker.onmessage = ({ data }: MessageEvent<PlainNews>) => {
      if (workerRef.current === worker) setPlain(data);
    };
    // What cannot be read is told by the other search. This one has nothing to add.
    worker.onerror = (event) => event.preventDefault();
    order({ kind: 'ask', ask });
  }, []);

  return { plain, race };
}
