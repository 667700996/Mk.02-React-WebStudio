import Because from '@/components/trace/Because';
import Scrubber from '@/components/trace/Scrubber';
import { describe } from '@/components/trace/Strip';
import { WORDS, type Subject } from '@/components/trace/subjects';
import { seenOf } from '@/components/trace/useLimits';
import type { Run } from '@/components/trace/useRun';
import type { Strips } from '@/components/trace/useStrips';
import Within from '@/components/trace/Within';
import type { Shader } from '@/lib/shader/ir';
import { callChain } from '@/lib/trace/annotate';

type WhyProps = {
  subject: Subject;
  run: Run<Shader>;
  strips: Strips;
  lineOf: (at: number) => number;
  /** Said instead of what the listing is good for. */
  hint: string | null;
  /** Goes to a statement of the run, or to a strip. */
  onSeek: (position: number) => void;
  onStrip: (row: number) => void;
  onAsk: (event: number) => void;
  onShowAll: () => void;
};

/** Where in the run one is, and why the chosen number is what it is. */
export default function TraceWhy({
  subject,
  run: { trace, current, position, steps, answer, lineOf: lineOfEvent },
  strips,
  lineOf,
  hint,
  onSeek,
  onStrip,
  onAsk,
  onShowAll,
}: WhyProps) {
  const { rows, chosen, limits } = strips;
  const row = strips.row ?? 0;
  const stands = subject === 'limits' ? (
    <Scrubber
      id="trace-row"
      label="Strip"
      value={row + 1}
      most={rows?.length ?? 1}
      says={rows && `line ${lineOf(rows[row].end) + 1}: ${describe(rows[row])}`}
      onMove={(next) => onStrip(next - 1)}
    />
  ) : subject !== 'folds' && (
    <Scrubber
      id="trace-step"
      label="Statement"
      value={position}
      most={steps}
      disabled={!trace}
      says={trace && current !== null ? `line ${lineOfEvent(current) + 1}, ${callChain(trace, current)}` : undefined}
      onMove={onSeek}
    />
  );
  return (
    <div className="trace__foot">
      {stands}
      <div className="trace__why" role="status">
        {answer ? <Because {...answer} />
          : chosen ? <Within row={chosen} line={lineOf(chosen.end) + 1} seen={chosen.ranges.map((_, k) => seenOf(limits.sight, row, k))} />
          : <p>{hint ?? WORDS[subject].hint}</p>}
        {answer ? (
          <button type="button" className="playground__reset t-meta" onClick={onShowAll}>Show all</button>
        ) : subject !== 'folds' && subject !== 'limits' && (
          <button type="button" className="playground__reset t-meta" disabled={!trace} onClick={() => trace && onAsk(current ?? trace.steps.findLast((step) => trace.values[step].length)!)}>{subject === 'map' ? 'Map this value' : 'Why this value?'}</button>
        )}
      </div>
    </div>
  );
}
