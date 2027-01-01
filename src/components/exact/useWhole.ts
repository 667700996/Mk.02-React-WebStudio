import { useEffect, useState } from 'react';
import type { Whole } from '@/exact/whole.worker';

/** After so many milliseconds nobody waits any longer. */
const PATIENCE = 20_000;
export type Answer = Whole | 'none' | 'waiting' | 'late' | 'failed';

/** What algebra knows of a formula in the whole plane. It is asked once for each formula, in a thread that ends with it. */
export function useWhole(text: string | null): Answer {
  const [known, setKnown] = useState<{ text: string; answer: Answer } | null>(null);
  useEffect(() => {
    if (text === null) return;
    const thread = new Worker(new URL('../../exact/whole.worker.ts', import.meta.url), { type: 'module' });
    const end = (answer: Answer) => {
      thread.terminate();
      clearTimeout(timer);
      setKnown({ text, answer });
    };
    const timer = setTimeout(() => end('late'), PATIENCE);
    thread.onmessage = ({ data }: MessageEvent<Whole>) => end(data);
    thread.onerror = (event) => {
      event.preventDefault();
      end('failed');
    };
    thread.postMessage(text);
    return () => {
      thread.terminate();
      clearTimeout(timer);
    };
  }, [text]);
  return text === null ? 'none' : known && known.text === text ? known.answer : 'waiting';
}
