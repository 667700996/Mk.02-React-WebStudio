import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Answer, Ask } from '@/mirror/trial/trial.worker';

/** Where a worker finds the files of this site. */
export const FILES = '/source/files';

/**
 * A worker that runs tests. It comes when it is first asked something, and goes with the page or when nobody wants its answer any more. One that
 * is at work hears nothing, so whoever does not want to wait for it has to end it and ask another. What can be done by several at once is asked
 * of each by its number.
 */
export function useHelper(hear: (answer: Answer) => void, onLost: () => void = () => {}) {
  const workers = useRef<Worker[]>([]);
  const ears = useRef({ hear, onLost });
  useEffect(() => void (ears.current = { hear, onLost }));

  const end = useCallback(() => workers.current.splice(0).forEach((worker) => worker.terminate()), []);
  useEffect(() => end, [end]);
  const ask = useCallback((question: Ask, which = 0) => {
    if (!workers.current[which]) {
      const worker = new Worker(new URL('../../mirror/trial/trial.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<Answer>) => ears.current.hear(data);
      worker.onerror = () => ears.current.onLost();
      workers.current[which] = worker;
    }
    workers.current[which].postMessage(question);
  }, []);
  return useMemo(() => ({ ask, end, isThere: () => workers.current.length > 0 }), [ask, end]);
}
