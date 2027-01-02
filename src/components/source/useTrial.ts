import { useCallback, useEffect, useRef, useState } from 'react';
import type { Choice } from '@/atlas/trials';
import type { View } from '@/mirror/trial/record';
import type { Because, Question, Reason } from '@/mirror/trial/inquiry';
import type { Answer } from '@/mirror/trial/trial.worker';
import { FILES, useHelper } from './useHelper';

/** A test gets so many steps at a time, which takes a second or two. */
const STEPS = 30_000_000;

export type Done = Extract<Answer, { kind: 'done' }>;
export type Trial = {
  state: 'idle' | 'running' | 'done' | 'failed';
  done: Done | null;
  view: View | null;
  /** Why it could not be run at all. */
  words: string;
  /** A line that was asked for and has nothing to show. */
  silent: number | null;
  /** All of the value at this moment, if somebody wants to see it. */
  whole: string | null;
};
/** The question that is open, and what is known about it by now. */
export type Asked = {
  question: Question;
  /** Where the run stands meanwhile. */
  moment: number;
  /** What is asked about, if that is not what was seen at the moment. */
  reason: Reason | null;
};
export type Inquiry = Asked & {
  /** Undefined while it is looked for. */
  because: Because | null | undefined;
  words: ReadonlyMap<number, string>;
  /** Whether all words for this answer have come. */
  isTold: boolean;
  /** How much of the way to it is done. */
  share: number;
  /** What was asked before, and can be gone back to. */
  before: Asked[];
};
const IDLE: Trial = { state: 'idle', done: null, view: null, words: '', silent: null, whole: null };

/** What is run, and how far. */
export type Running = { path: string; choice: Choice; steps: number };

/** Runs one test in a worker, and asks it about any moment. `path`: the file whose values are written down. */
export function useTrial(path: string) {
  const [trial, setTrial] = useState<Trial>(IDLE);
  const [inquiry, setInquiry] = useState<Inquiry | null>(null);
  const asked = useRef<Running | null>(null);
  /** Questions about a name wait here for their answers, which come in the same order. */
  const waiting = useRef<((text: string | null) => void)[]>([]);
  const latest = useRef(trial);
  const open = useRef(inquiry);
  useEffect(() => {
    latest.current = trial;
    open.current = inquiry;
  });

  const worker = useHelper((data) => {
    if (data.kind === 'value') waiting.current.shift()?.(data.text);
    else if (data.kind === 'view') setTrial((old) => (data.view ? { ...old, view: data.view, silent: null, whole: null } : { ...old, silent: data.line ?? null }));
    else if (data.kind === 'done') setTrial((old) => ({ ...IDLE, state: 'done', done: data, view: data.isMore ? data.view : data.range && old.view }));
    else if (data.kind === 'failed') setTrial({ ...IDLE, state: 'failed', words: data.words });
  }, () => setTrial({ ...IDLE, state: 'failed', words: 'The machine did not arrive' }));
  /** Goes through the run once more to tell one value in full, while the other one answers everything else. */
  const teller = useHelper((data) => {
    teller.end();
    if (data.kind === 'whole') setTrial((old) => (old.whole !== null && old.view?.moment === data.moment ? { ...old, whole: data.text } : old));
  });
  /** Follows the run to find out where values are from, and keeps what it has found for the next question. */
  const asker = useHelper((data) => setInquiry((old) => {
    if (!old) return old;
    if (data.kind === 'why') return { ...old, because: data.because };
    if (data.kind === 'words') return old.because?.asked === data.asked ? { ...old, words: new Map(data.words), isTold: data.isAll } : old;
    if (data.kind === 'share') return { ...old, share: data.share };
    return { ...old, because: null };
  }), () => setInquiry((old) => old && { ...old, because: null }));

  /** Closes the question. Whoever was still looking for the answer is not needed any more. */
  const drop = useCallback((isOver = false) => {
    if (isOver || (open.current && open.current.because === undefined)) asker.end();
    setInquiry(null);
  }, [asker]);
  const stop = useCallback(() => {
    teller.end();
    drop(true);
    worker.end();
    waiting.current.splice(0).forEach((tell) => tell(null));
    setTrial(IDLE);
  }, [worker, teller, drop]);
  useEffect(() => stop, [stop]);

  /** `before`: how many moments are known already, so that what comes after them is shown. */
  const run = (choice: Choice, before = 0) => {
    // A test that is still at work hears nothing, so it is ended with its worker.
    if (latest.current.state !== 'done') stop();
    else drop(true);
    const spent = before ? (latest.current.done?.outcome.steps ?? 0) : 0;
    const steps = spent + STEPS;
    asked.current = { path, choice, steps };
    worker.ask({ kind: 'run', from: FILES, steps, before, line: before ? latest.current.view?.here.line : undefined, path, ...choice });
    setTrial((old) => ({ ...old, state: 'running' }));
  };

  /** Asks where a value is from. The run goes back to when that was worked out. */
  const why = ({ question, moment, reason }: Asked, before: Asked[] = []) => {
    if (!asked.current) return;
    if (open.current?.because === undefined) drop();
    const { choice, steps } = asked.current;
    asker.ask({ kind: 'why', from: FILES, steps, question, path, ...choice });
    setInquiry((old) => ({ question, moment, reason, because: undefined, words: old?.words ?? new Map(), isTold: false, share: 0, before }));
    worker.ask({ kind: 'look', moment });
  };

  return {
    trial,
    running: () => asked.current,
    inquiry,
    why,
    drop,
    run,
    stop,
    look: (moment: number) => {
      drop();
      worker.ask({ kind: 'look', moment });
    },
    /** Opens all of the value, or closes it. What was written down about it stands there until the rest has come. */
    openValue: useCallback(() => {
      const { view, whole } = latest.current;
      teller.end();
      if (!view || !asked.current) return;
      setTrial((old) => ({ ...old, whole: whole === null ? view.here.text : null }));
      if (whole !== null || !view.here.text.includes('…')) return;
      const { choice, steps } = asked.current;
      teller.ask({ kind: 'whole', from: FILES, steps, moment: view.moment, path, ...choice });
    }, [teller, path]),
    /** The next moment at which a line is done: any line, or this one. */
    seek: (way: 1 | -1, line?: number) => {
      drop();
      if (latest.current.view) worker.ask({ kind: 'seek', moment: latest.current.view.moment, way, line });
    },
    valueOf: useCallback((line: number, from: number, to: number) => {
      const moment = latest.current.view?.moment;
      if (!worker.isThere() || moment === undefined) return Promise.resolve(null);
      worker.ask({ kind: 'value', line, from, to, moment });
      return new Promise<string | null>((resolve) => waiting.current.push(resolve));
    }, [worker]),
  };
}
