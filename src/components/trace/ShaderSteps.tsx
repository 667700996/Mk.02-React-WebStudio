import Because from '@/components/trace/Because';
import Scrubber from '@/components/trace/Scrubber';
import type { Question } from '@/components/trace/useQuestion';
import type { Run } from '@/components/trace/useRun';
import { callChain } from '@/lib/trace/annotate';

type StepsProps = {
  run: Run;
  question: Question;
  playing: boolean;
  /** Whether the run is the one beside an edge. */
  beside: boolean;
  /** Goes to a statement of the run. */
  onSeek: (position: number) => void;
  onAsk: (event: number) => void;
};

/** Where in the run one is, statement by statement or round by round, and why the line has its value. */
export default function ShaderSteps({ run, question, playing, beside, onSeek, onAsk }: StepsProps) {
  const { trace, current, position, steps, rounds, round, answer } = run;
  const says = trace && current !== null ? `line ${run.lineOf(current) + 1}, ${callChain(trace, current)}` : undefined;
  return (
    <>
      <Scrubber id="shader-Statement" label="Statement" value={position} most={steps} says={says} onMove={onSeek} />
      {!question.edging && (
        <Scrubber
          id="shader-Round"
          label="Round"
          value={rounds.length ? (round ?? rounds.length - 1) + 1 : 0}
          most={rounds.length}
          idle={rounds.length < 2}
          says={says}
          onMove={(next) => onSeek(rounds[next - 1])}
        />
      )}
      {question.edging ? <p className="trace__why">{beside ? 'The numbers are those of this side of the edge, up to its first decision.' : 'The numbers are those of the pixel that was followed last.'}</p> : (
        /* While it plays the numbers change all the time. Nobody wants that read out. */
        <div className="trace__why" aria-live={playing ? 'off' : 'polite'}>
          {answer ? <Because {...answer} />
            : question.asked ? <p>Your pixel never comes to this line, so it has no value here.</p>
            : <p>Select any number: the picture turns into that line, for every pixel at once.</p>}
          {question.asked ? (
            <button type="button" className="playground__reset t-meta" onClick={question.forget}>Show all</button>
          ) : (
            <button type="button" className="playground__reset t-meta" disabled={!trace} onClick={() => trace && onAsk(current ?? trace.steps.at(-1)!)}>Map this value</button>
          )}
        </div>
      )}
    </>
  );
}
