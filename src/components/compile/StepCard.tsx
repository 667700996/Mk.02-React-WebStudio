import { deedsOf, proofOf, STEPS } from '@/compile/answer';
import type { Done } from '@/compile/inquiry';

/** What one step did, why it may do so, and how it is known that nothing else has changed. */
export default function StepCard({ step, number }: { step: Done | null; number: number }) {
  if (!step) {
    return (
      <div className="step">
        <p className="t-h3">As it is written</p>
        <p className="t-body">This is how the page has understood the function. Names, loops and conditions are the same, and what could never have an effect is already gone.</p>
      </div>
    );
  }
  const deeds = deedsOf(step).filter(({ what }) => what.includes('=>') || what.endsWith('rounds'));
  return (
    <div className="step">
      <p className="t-h3"><span className="t-mute">{number}</span> {STEPS[step.kind].title}</p>
      <p className="t-body">{STEPS[step.kind].words}</p>
      <p className="step__proof" data-verdict={step.verdict?.kind ?? 'none'}>{proofOf(step)}</p>
      {step.facts.length > 0 && (
        <p className="step__facts t-body">
          Whenever the loop begins a round,{' '}
          {step.facts.slice(0, 3).map(([one, other], i, all) => (
            <span key={one + other}>{i > 0 && (i === all.length - 1 ? ' and ' : ', ')}<code>{one}</code> is <code>{other}</code></span>
          ))}
          {step.facts.length > 3 && `, and ${step.facts.length - 3} more such things hold`}.
        </p>
      )}
      {deeds.length > 0 && (
        <ul className="step__deeds" aria-label="What was used">
          {deeds.map(({ what, count }) => <li key={what}><code>{what.replace('=>', '→')}</code>{count > 1 && <span className="t-meta"> ×{count}</span>}</li>)}
        </ul>
      )}
    </div>
  );
}
