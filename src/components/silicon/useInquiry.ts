import { useCallback, useEffect, useReducer } from 'react';
import { begin, learn, type Chip, type News, type SideNews } from '@/silicon/inquiry';

/** Milliseconds without a key before a text is looked at. */
const SETTLE = 350;

/** Milliseconds after which it is said that a text is still being read. */
const PATIENCE = 700;

/** Looks into a text in one thread, and tries its chip at random in another. Both begin again with every text, and with every link that is `opened`. */
export function useInquiry(text: string, opened: number, first: Chip) {
  const [inquiry, tell] = useReducer(learn, first, begin);

  useEffect(() => {
    const threads: Worker[] = [];
    const slow = setTimeout(() => tell({ kind: 'slow' }), SETTLE + PATIENCE);
    const timer = setTimeout(() => {
      const search = new Worker(new URL('../../silicon/silicon.worker.ts', import.meta.url), { type: 'module' });
      const beside = new Worker(new URL('../../silicon/tries.worker.ts', import.meta.url), { type: 'module' });
      threads.push(search, beside);
      search.onmessage = ({ data }: MessageEvent<News>) => {
        clearTimeout(slow);
        tell(data);
        if (data.kind === 'chip') beside.postMessage(data.chip.circuit);
      };
      search.onerror = (event) => {
        event.preventDefault();
        clearTimeout(slow);
        tell({ kind: 'failed' });
      };
      beside.onmessage = ({ data }: MessageEvent<SideNews>) => tell(data);
      search.postMessage(text);
    }, SETTLE);
    return () => {
      clearTimeout(timer);
      clearTimeout(slow);
      for (const thread of threads) thread.terminate();
    };
  }, [text, opened]);

  return { inquiry, /** Leaves nothing of the chip before, as the next text has nothing to do with it. */ forget: useCallback(() => tell({ kind: 'forgotten' }), []) };
}
