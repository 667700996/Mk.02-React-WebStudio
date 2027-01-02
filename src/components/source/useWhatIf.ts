import { useCallback, useEffect, useRef, useState } from 'react';
import type { Doubt } from '@/mirror/whatif/doubt';
import type { Unrun } from '@/mirror/whatif/unrun';
import type { Instead, Refusal, ViewThen } from '@/mirror/whatif/whatif';
import { FILES, useHelper } from './useHelper';
import type { Running } from './useTrial';

/** So many workers try changes at once. */
const MOST = 4;

/** What somebody wants to be different. `code` and `was`: the expression, and what it came to. */
export type Plan = { moment: number; code: string; was: string; text: string; isAlways: boolean };
export type WhatIf = Plan & {
  /** Null before anybody has asked for it, undefined while it is worked out. */
  answer: Instead | Refusal | null | undefined;
  /** What the changed run shows, once there is one. */
  view: ViewThen | null;
  share: number;
};
/** Each line that has been tried so far. `count`: how many there are, as soon as that is known. */
export type Doubts = { count: number | null; tried: Doubt[] };
/** `unrun`: undefined while it is looked for, and null if nobody can say. */
export type WhyNot = { line: number; unrun: Unrun | null | undefined; share: number };

/** Runs the test again with something changed in it. `running`: what is run now. */
export function useWhatIf(running: () => Running | null) {
  const [whatIf, setWhatIf] = useState<WhatIf | null>(null);
  const [doubts, setDoubts] = useState<Doubts | null>(null);
  const [whyNot, setWhyNot] = useState<WhyNot | null>(null);

  const changer = useHelper((data) => setWhatIf((old) => {
    if (!old) return old;
    if (data.kind === 'instead') return { ...old, answer: data.answer, view: data.view };
    if (data.kind === 'then') return data.view ? { ...old, view: data.view } : old;
    if (data.kind === 'share') return { ...old, share: data.share };
    return { ...old, answer: { words: data.kind === 'failed' ? data.words : 'It could not be tried', at: 0 } };
  }), () => setWhatIf((old) => old && { ...old, answer: { words: 'The machine did not arrive', at: 0 } }));
  const doubter = useHelper((data) => setDoubts((old) => {
    if (!old) return old;
    if (data.kind === 'doubts') return { ...old, count: data.count };
    if (data.kind !== 'doubt') return null;
    return { ...old, tried: [...old.tried, data.doubt].sort((a, b) => a.spot.line - b.spot.line) };
  }), () => setDoubts(null));
  const explainer = useHelper((data) => setWhyNot((old) => {
    if (!old) return old;
    return data.kind === 'share' ? { ...old, share: data.share } : { ...old, unrun: data.kind === 'unrun' ? data.unrun : null };
  }), () => setWhyNot((old) => old && { ...old, unrun: null }));

  /** Closes what is open. `isOver`: whether there is another run now, so that nothing that is known is of any use. */
  const latest = useRef({ whatIf, whyNot });
  useEffect(() => void (latest.current = { whatIf, whyNot }));
  const close = useCallback((isOver = false) => {
    const { whatIf: open, whyNot: asked } = latest.current;
    if (isOver || (open && open.answer === undefined)) changer.end();
    if (isOver || (asked && asked.unrun === undefined)) explainer.end();
    doubter.end();
    setWhatIf(null);
    setDoubts(null);
    setWhyNot(null);
  }, [changer, doubter, explainer]);

  /** `until`: how many moments the page knows, if there were more. */
  const tryIt = (plan: Plan, until?: number) => {
    const now = running();
    if (!now) return;
    close();
    const { choice, steps, path } = now;
    const { moment, text, isAlways } = plan;
    changer.ask({ kind: 'instead', from: FILES, steps, path, ...choice, wish: { moment, text, isAlways }, until });
    setWhatIf({ ...plan, answer: undefined, view: null, share: 0 });
  };
  return {
    whatIf,
    doubts,
    whyNot,
    close,
    tryIt,
    /** Opens the question, and leaves it to somebody else to say what is to be different. */
    open(plan: Plan) {
      close();
      setWhatIf({ ...plan, answer: null, view: null, share: 0 });
    },
    /** The next difference, or the next time that a line runs in the changed run. */
    go(way: 1 | -1, line?: number) {
      if (whatIf?.view) changer.ask({ kind: 'then', moment: whatIf.view.moment, way, line });
    },
    doubt() {
      const now = running();
      if (!now) return;
      close();
      setDoubts({ count: null, tried: [] });
      // The machine needs one for the page itself.
      const of = Math.min(MOST, Math.max(1, navigator.hardwareConcurrency - 1));
      for (let index = 0; index < of; index++) doubter.ask({ kind: 'doubts', from: FILES, steps: now.steps, path: now.path, part: { index, of }, ...now.choice }, index);
    },
    askWhyNot(line: number, until?: number) {
      const now = running();
      if (!now) return;
      close();
      setWhyNot({ line, unrun: undefined, share: 0 });
      explainer.ask({ kind: 'unrun', from: FILES, steps: now.steps, path: now.path, ...now.choice, line, until });
    },
  };
}
