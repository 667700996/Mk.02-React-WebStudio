import Choices from '@/components/trace/Choices';
import { outcomeOf, STEPS } from '@/compile/answer';
import { agree, type Run } from '@/compile/graph/run';
import type { Done } from '@/compile/inquiry';
import type { Type } from '@/compile/language/syntax';

type RailProps = {
  steps: readonly Done[];
  /** One for the function as it is written, and one for each step. */
  runs: readonly Run[];
  result: Type;
  chosen: number;
  onChoose: (step: number) => void;
};

const MARKS = { same: 'proven', different: 'another program', open: 'not settled', none: 'being proven' };

/** What a run came to, if that is something else than what the function as it is written came to. */
function strayed(run: Run, first: Run, result: Type): string | null {
  if (run.kind === 'still going' || first.kind === 'still going' || agree(run, first)) return null;
  return run.kind === 'stops' ? 'stops' : `gives ${outcomeOf(run, result)}`;
}

/** All steps side by side. The higher a bar, the more work is left with these numbers, and the mark below says whether the step is proven. */
export default function Rail({ steps, runs, result, chosen, onChoose }: RailProps) {
  const most = Math.max(...runs.map(({ work }) => work), 1);
  return (
    <Choices
      className="rail"
      label="Steps of the optimiser"
      value={String(chosen)}
      onChoose={(step) => onChoose(Number(step))}
      options={runs.map((run, i) => {
        const { kind, verdict } = steps[i - 1] ?? { kind: null, verdict: null };
        const mark = verdict?.kind ?? 'none';
        const other = strayed(run, runs[0], result);
        const isOver = run.kind === 'still going';
        return [String(i), (
          <>
            <span className="rail__bar" style={{ '--part': run.work / most } as React.CSSProperties}>
              <span className="rail__work">{isOver && 'over '}{run.work.toLocaleString('en-GB')}<span className="visually-hidden"> units of work</span></span>
            </span>
            {kind
              ? <span className="rail__mark" data-verdict={mark}><span className="visually-hidden">, {MARKS[mark]}: </span></span>
              : <span className="rail__mark" data-verdict="first" />}
            <span className="rail__name">{kind ? STEPS[kind].title : 'As it is written'}</span>
            {other && <span className="rail__other">{other}</span>}
          </>
        )] as const;
      })}
    />
  );
}
