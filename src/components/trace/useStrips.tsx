import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Horizon } from '@/components/trace/LimitsPanel';
import Strip from '@/components/trace/Strip';
import { useLimits } from '@/components/trace/useLimits';
import type { Note } from '@/lib/trace/annotate';
import { STEP } from '@/lib/trace/clock';
import type { Moment } from '@/lib/trace/map';
import type { Language } from '@/lib/trace/twin';

type Text = {
  /** The shader in force, and the one that is on show. */
  written: string;
  source: string;
  language: Language;
  notes: Map<number, Note[]> | null;
  lineOf: (at: number) => number;
};

/** The limits of every line, as strips beside the code. `on`: whether they are asked for. */
export function useStrips(on: boolean, { written, source, language, notes, lineOf }: Text) {
  const [horizon, setHorizon] = useState<Horizon>('86400');
  const [aspect, setAspect] = useState(0);
  /** The row that is read out, by its place among them. */
  const [row, setRow] = useState<number | null>(null);
  const limits = useLimits(useMemo(() => {
    if (!on || !aspect) return null;
    const setting = { aspect: [aspect, aspect] as const, dt: [STEP, STEP] as const, pointer: [0, 1] as const };
    return { source: written, language, seconds: Number(horizon) || null, setting };
  }, [on, aspect, written, language, horizon]));
  const { show: showLimits, sight, answer } = limits;
  const rows = on && written === source ? answer?.proof.rows : undefined;
  const waiting = rows ? null : notes;

  const strips = useMemo(() => {
    if (!on) return undefined;
    // Where they will stand, room is kept while the proof is made.
    if (!rows) return waiting ? new Map([...waiting.keys()].map((line): [number, ReactNode[]] => [line, [<span key="room" className="strip" />]])) : undefined;
    const map = new Map<number, ReactNode[]>();
    rows.forEach((each, at) => {
      const line = lineOf(each.end);
      map.set(line, [...(map.get(line) ?? []), <Strip key={at} row={each} at={at} sight={sight} chosen={row === at} line={line + 1} onChoose={setRow} />]);
    });
    return map;
  }, [on, rows, waiting, row, sight, lineOf]);

  return {
    limits, horizon, setHorizon, rows, row, strips,
    choose: setRow,
    chosen: rows && row !== null ? rows[row] : undefined,
    /** Where the search found a particle that is lost. */
    lostAt: on && answer?.loss && 'particle' in answer.loss ? answer.loss.particle : null,
    show: useCallback((moment: Moment) => {
      showLimits(moment);
      setAspect(moment.input.aspect);
    }, [showLimits]),
  };
}

export type Strips = ReturnType<typeof useStrips>;
