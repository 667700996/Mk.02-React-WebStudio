import { useCallback, useEffect, useRef, useState } from 'react';
import type { Moment } from '@/lib/trace/map';
import { inBox } from '@/lib/trace/box';
import type { Loss, Proof, Row, Seen, Setting, Suspect } from '@/lib/trace/limits';
import type { FromProver, ToProver } from '@/lib/trace/limits.worker';
import { uniformsFor, type Language } from '@/lib/trace/twin';

/** Particles that are looked at together, the followed one first, and how often, ms. */
const GROUP = 24;
const EVERY = 110;

/** `Omit` for each member of a union. */
type Unsigned<T> = T extends { id: number } ? Omit<T, 'id'> : never;

/** `seconds` of null: as long as it holds. */
export type Question = { source: string; language: Language; setting: Omit<Setting, 'seconds'>; seconds: number | null };
/** `end`: whether no longer time is being tried any more, and what stands in the way of one. */
export type Answer = { proof: Proof; seconds: number; ms: number; loss: Loss | { tries: number } | null; end: { suspect: Suspect | null } | null };

export type Tally = Pick<Seen, 'checked' | 'outside' | 'lost'>;
/** The particles as the GPU has them: how many, how many of those have no place, and whether those ever became more. */
export type Count = { particles: number; lost: number; grew: boolean };

/** What is seen of real particles, for whoever draws it: it changes too often to pass through React. */
export type Sight = { seen: Seen | null; listen(draw: () => void): () => void };

/**
 * The proof for a shader, and real particles held against it. `question` is null while nobody asks.
 */
export function useLimits(question: Question | null) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failed, setFailed] = useState(false);
  /** The count, for the panel, now and then. */
  const [tally, setTally] = useState<Tally | null>(null);
  const [count, setCount] = useState<Count | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const idRef = useRef(0);
  const askedRef = useRef(0);
  /** One look at a time. */
  const busyRef = useRef(false);
  const provedRef = useRef(false);
  const momentRef = useRef<Moment | null>(null);
  const drawers = useRef(new Set<() => void>());
  const [sight] = useState<Sight>(() => ({ seen: null, listen: (draw) => (drawers.current.add(draw), () => void drawers.current.delete(draw)) }));

  const say = (message: Unsigned<ToProver>) => workerRef.current?.postMessage({ id: idRef.current, ...message });

  const look = useCallback(() => {
    const moment = momentRef.current;
    if (!moment?.state || !provedRef.current || busyRef.current) return;
    const { state, input, index } = moment;
    const particles = state.length / 4;
    const chosen = [index, ...Array.from({ length: GROUP - 1 }, () => Math.floor(Math.random() * particles))];
    const some = new Float32Array(GROUP * 4);
    chosen.forEach((from, i) => some.set(state.subarray(from * 4, from * 4 + 4), i * 4));
    [busyRef.current, askedRef.current] = [true, performance.now()];
    say({ type: 'look', state: some, index: chosen, uniforms: uniformsFor(questionRef.current!.language, input) });
  }, []);
  const questionRef = useRef(question);

  /** The present, as often as it changes. */
  const show = useCallback((moment: Moment) => {
    momentRef.current = moment;
    if (performance.now() - askedRef.current > EVERY) look();
  }, [look]);

  /** What was read back from the GPU. */
  const read = useCallback((state: Float32Array, particles: number) => {
    if (!questionRef.current) return;
    let lost = 0;
    for (let i = 0; i < particles; i++) if (!inBox(state.subarray(i * 4, i * 4 + 4))) lost += 1;
    // Those that the last flow lost are counted as well, until their time is up.
    setCount((now) => (now?.lost === lost && now.particles === particles ? now : { particles, lost, grew: !!now && (now.grew || lost > now.lost) }));
  }, []);

  useEffect(() => {
    questionRef.current = question;
    idRef.current += 1;
    provedRef.current = busyRef.current = false;
    sight.seen = null;
    setAnswer(null);
    setTally(null);
    setCount(null);
    setFailed(false);
    if (!question) return;
    // One that is still at the last question would answer this one after it.
    workerRef.current?.terminate();
    const worker = (workerRef.current = new Worker(new URL('../../lib/trace/limits.worker.ts', import.meta.url), { type: 'module' }));
    worker.onerror = () => setFailed(true);
    worker.onmessage = ({ data }: MessageEvent<FromProver>) => {
      if (data.id !== idRef.current) return;
      if (data.type === 'proof') {
        provedRef.current = true;
        const { proof, seconds, ms } = data;
        setAnswer({ proof, seconds, ms, loss: null, end: question.seconds === null && proof.holds ? null : { suspect: null } });
        look();
      } else if (data.type === 'loss') setAnswer((now) => now && { ...now, loss: data.loss });
      else if (data.type === 'end') setAnswer((now) => now && { ...now, end: data });
      else {
        busyRef.current = false;
        sight.seen = data.seen;
        drawers.current.forEach((draw) => draw());
        setTally(data.seen);
      }
    };
    say({ type: 'prove', ...question });
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [question, look, sight]);

  return { answer, failed, tally, count, sight, show, read };
}

/** The lowest and the highest that was seen of a row's component. */
export const seenOf = ({ seen }: Sight, row: number, k: number): readonly [number, number] | null =>
  seen && seen.low[row * 4 + k] <= seen.high[row * 4 + k] ? [seen.low[row * 4 + k], seen.high[row * 4 + k]] : null;

export type { Row };
