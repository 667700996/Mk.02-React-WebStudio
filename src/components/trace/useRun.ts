import { useMemo } from 'react';
import type { Trace } from '@/lib/shader/interpret';
import type { Fragment, Shader } from '@/lib/shader/ir';
import { annotate, explain, lineAt } from '@/lib/trace/annotate';

type Asked = {
  /** Statements run so far, or null for all of them. */
  playhead: number | null;
  asked: { at: number } | null;
};

/** One run of the shader, as far as the playhead: its numbers, the statement it has come to, and what is asked about it. */
export function useRun<S extends Shader | Fragment>(trace: Trace<S> | null, starts: number[], { playhead, asked }: Asked) {
  const at = asked?.at ?? null;
  const steps = trace?.steps.length ?? 0;
  const position = Math.min(playhead ?? steps, steps);
  const current = trace && playhead !== null && position ? trace.steps[position - 1] : null;
  const notes = useMemo(() => trace && annotate(trace, starts, position), [trace, starts, position]);
  const answer = useMemo(() => (trace && at !== null ? explain(trace, starts, at, position) : null), [trace, starts, at, position]);
  /** Where among the steps the line asked about ran: once, or many times in a loop. */
  const rounds = useMemo(
    () => (trace && at !== null ? trace.steps.flatMap((step, i) => (trace.nodes[step].start === at ? [i + 1] : [])) : []),
    [trace, at],
  );
  return {
    trace, steps, position, current, notes, answer, rounds,
    round: playhead === null ? null : Math.max(0, rounds.filter((each) => each <= position).length - 1),
    /** The line of an event, from 0. */
    lineOf: (event: number) => lineAt(starts, trace!.nodes[event].end),
  };
}

export type Run<S extends Shader | Fragment = Fragment> = ReturnType<typeof useRun<S>>;
