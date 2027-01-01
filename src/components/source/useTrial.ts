import { useCallback, useEffect, useRef, useState } from 'react';
import type { Choice } from '@/atlas/trials';
import type { View } from '@/mirror/trial/record';
import type { Answer, Ask } from '@/mirror/trial/trial.worker';

/** A test gets so many steps at a time, which takes a second or two. */
const STEPS = 30_000_000;

export type Done = Extract<Answer, { kind: 'done' }>;
export type Trial = {
  state: 'idle' | 'running' | 'done' | 'failed';
  done: Done | null;
  view: View | null;
  /** Why it could not be run at all. */
  words: string;
};
const IDLE: Trial = { state: 'idle', done: null, view: null, words: '' };

/** Runs one test in a worker, and asks it about any moment. `path`: the file whose values are written down. */
export function useTrial(path: string) {
  const [trial, setTrial] = useState<Trial>(IDLE);
  const worker = useRef<Worker | null>(null);
  /** Questions about a name wait here for their answers, which come in the same order. */
  const waiting = useRef<((text: string | null) => void)[]>([]);
  const latest = useRef(trial);
  useEffect(() => void (latest.current = trial));

  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
    waiting.current.splice(0).forEach((tell) => tell(null));
    setTrial(IDLE);
  }, []);
  useEffect(() => stop, [stop]);

  const ask = (question: Ask) => worker.current?.postMessage(question);

  /** `before`: how many moments are known already, so that what comes after them is shown. */
  const run = (choice: Choice, before = 0) => {
    // A test that is still at work hears nothing, so it is ended with its worker.
    if (latest.current.state !== 'done') stop();
    if (!worker.current) {
      worker.current = new Worker(new URL('../../mirror/trial/trial.worker.ts', import.meta.url), { type: 'module' });
      worker.current.onmessage = ({ data }: MessageEvent<Answer>) => {
        if (data.kind === 'value') waiting.current.shift()?.(data.text);
        else if (data.kind === 'view') setTrial((old) => (data.view ? { ...old, view: data.view } : old));
        else if (data.kind === 'done') setTrial({ state: 'done', done: data, view: data.view, words: '' });
        else setTrial({ ...IDLE, state: 'failed', words: data.words });
      };
      worker.current.onerror = () => setTrial({ ...IDLE, state: 'failed', words: 'The machine could not be started' });
    }
    const spent = before ? (latest.current.done?.outcome.steps ?? 0) : 0;
    ask({ kind: 'run', from: '/source/files', steps: spent + STEPS, before, path, ...choice });
    setTrial((old) => ({ ...old, state: 'running' }));
  };

  return {
    trial,
    run,
    stop,
    look: (moment: number) => ask({ kind: 'look', moment }),
    /** The next moment at which a line is done: any line, or this one. */
    seek: (way: 1 | -1, line?: number) => latest.current.view && ask({ kind: 'seek', moment: latest.current.view.moment, way, line }),
    valueOf: useCallback((line: number, from: number, to: number) => {
      const moment = latest.current.view?.moment;
      if (!worker.current || moment === undefined) return Promise.resolve(null);
      worker.current.postMessage({ kind: 'value', line, from, to, moment } satisfies Ask);
      return new Promise<string | null>((resolve) => waiting.current.push(resolve));
    }, []),
  };
}
