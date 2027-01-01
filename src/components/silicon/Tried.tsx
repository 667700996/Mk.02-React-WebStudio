import { useEffect, useState } from 'react';
import { many } from '@/ground/plural';
import type { Inquiry } from '@/silicon/inquiry';

const round = (count: number) => (count >= 1e6 ? `${(count / 1e6).toFixed(count < 1e7 ? 1 : 0)} million` : count.toLocaleString('en-US'));
const time = (seconds: number) => `${seconds < 0.095 ? seconds.toFixed(3) : seconds.toFixed(1)} s`;

/** Milliseconds between two looks at the clock. */
const GLANCE = 100;
/** Seconds of work so far. The search tells them when it finds something, and in between the clock goes on by itself. */
function useClock(told: number, runs: boolean, of: string): number {
  const [shown, show] = useState(told);
  useEffect(() => {
    show(told);
    if (!runs) return;
    const began = performance.now() - told * 1000;
    const timer = setInterval(() => show((performance.now() - began) / 1000), GLANCE);
    return () => clearInterval(timer);
  }, [told, runs, of]);
  return runs ? shown : told;
}

type TriedProps = { inquiry: Inquiry; /** How long the run is whose ways are counted. */ ticks: number };

/** The proof beside the usual way, which is to try. */
export default function Tried({ inquiry: { chip: { circuit, text }, verdicts, refusal, done, tries, seconds }, ticks }: TriedProps) {
  const bits = circuit.inputs.reduce((sum, input) => sum + input.bits.length, 0) * ticks;
  const clock = useClock(seconds, !done && !refusal && circuit.nodes.count > 1, text);
  if (!circuit.claims.some(({ mode }) => mode === 'always')) return null;
  const kinds = [...verdicts.values()].map((verdict) => (verdict.kind === 'broken' && verdict.tooFew < verdict.film.length - 1 ? 'open' : verdict.kind));
  const progress = kinds.includes('broken') ? 'from the text to the answer' : !done ? (refusal ? 'until it was stopped' : 'and still looking') : kinds.includes('open') ? 'until it gave up' : 'from the text to the answer';
  const luck = !tries ? 'not begun' : `${round(tries.ticks)} ticks, ${tries.broken ? 'and found one' : tries.stopped ? 'nothing found, given up' : 'nothing found'}`;
  return (
    <dl className="figures">
      <div><dt className="t-meta">Ways it could go</dt><dd>{bits > 20 ? <span>2<sup>{bits}</sup></span> : (2 ** bits).toLocaleString('en-US')} <span className="t-meta">in {many(ticks, 'tick')}{circuit.claims.some(({ mode }) => mode === 'assume') && ', at most'}</span></dd></div>
      <div><dt className="t-meta">Worked out</dt><dd>{time(clock)} <span className="t-meta">{progress}</span></dd></div>
      <div><dt className="t-meta">Tried at random</dt><dd>{tries ? time(tries.seconds) : '–'} <span className="t-meta">{luck}</span></dd></div>
    </dl>
  );
}
