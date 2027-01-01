import type { ReactNode } from 'react';
import Choices from '@/components/trace/Choices';
import type { Answer, Count, Tally } from '@/components/trace/useLimits';
import { count, formatValue } from '@/lib/trace/annotate';
import type { Loss, Suspect } from '@/lib/trace/limits';

const HORIZONS = [['3600', 'An hour'], ['86400', 'A day'], ['31557600', 'A year'], ['', 'As long as it holds']] as const;
/** In seconds. Empty: as long as it holds. */
export type Horizon = (typeof HORIZONS)[number][0];

type PanelProps = {
  answer: Answer | null;
  failed: boolean;
  tally: Tally | null;
  /** The particles on the GPU, or the processor's own where there is none. */
  particles: Count | null;
  hasGpu: boolean;
  /** Whether the picture is on the screen. The field rests while it is not. */
  inSight: boolean;
  source: string;
  lineOf: (at: number) => number;
  horizon: Horizon;
  onHorizon: (horizon: Horizon) => void;
  /** Puts a flow in force that loses particles; null if the flow is not the site's own any more. */
  onBreak: (() => void) | null;
};

const point = (values: number[]) => formatValue(values, { scalar: 'f32' });

/** `4.5 years`, never more than was proven. */
function sayLong(seconds: number): string {
  const known = HORIZONS.find(([value]) => Number(value) === seconds);
  if (known) return known[1].toLowerCase();
  const [size, unit] = ([[31557600, 'years'], [86400, 'days'], [3600, 'hours']] as const).find(([size]) => seconds >= size * 1.1) ?? [3600, 'hours'];
  const many = seconds / size;
  return `${count(many < 20 ? Math.floor(many * 10) / 10 : Math.floor(many))} ${unit}`;
}

/** What the proof says about the field as a whole, and what has been seen since. */
export default function LimitsPanel({ answer, failed, tally, particles, hasGpu, inSight, source, lineOf, horizon, onHorizon, onBreak }: PanelProps) {
  const { proof, loss, end } = answer ?? {};
  const [suspect] = proof?.suspects ?? [];
  const where = ({ start, end }: Suspect) => <>line {lineOf(start) + 1}, <code>{source.slice(start, end).replace(/\s+/g, ' ')}</code></>;
  const could = ({ what }: Suspect) => (what === 'nan' ? 'not be a number' : 'grow without end');

  const leftOver = particles?.lost && !particles.grew ? ' Those that are lost now come from the last flow, and are back when their time is up.' : '';

  const broken = ({ particle, pointer, time, at }: Loss) => (
    <>
      <strong>This field breaks.</strong> {pointer ? `With the pointer at ${point([pointer.x, pointer.y])}, a` : 'A'} particle at {point(particle.slice(0, 2))} is lost {time ? `at ${count(Math.round(time))} seconds` : 'in the very first step'}: on {where(at)}{' '}
      {at.what === 'nan' ? 'is not a number' : 'grows without end'} there, and from then on the particle has no place. It is not outside the picture either, so nothing replaces it before its time is up, up to eleven seconds later.
      {hasGpu && particles && !particles.lost && ' This GPU has lost none so far. WGSL lets it take for granted that no such number comes up, and go on with any other instead.'}
    </>
  );

  const verdict = (): ReactNode => {
    if (failed) return 'The proof could not be made in this browser.';
    if (!proof || !answer) return <><strong>Proving…</strong> Every line is run once with all that it could ever be given.</>;
    if (!proof.holds) {
      if (loss && 'particle' in loss) return broken(loss);
      return (
        <>
          <strong>Not proven.</strong> {suspect ? <>On {where(suspect)} could {could(suspect)}. </> : 'A particle could leave its limits. '}
          {loss ? `No particle was found that this happens to, among ${count(loss.tries)} that were tried. So it may never happen, but nobody can promise it.` : 'A particle is being looked for that this happens to.'}
          {leftOver}
        </>
      );
    }
    if (tally?.outside) return <><strong>Something is wrong here.</strong> The proof says that this cannot happen, and it did: a number was past its limits. One of the two has a mistake in it.</>;
    if (hasGpu && particles?.grew) return <><strong>Proven, and yet lost.</strong> By the rules of WGSL no particle could be, but on this GPU {count(particles.lost)} have no place. It computes in a way that the proof does not cover.</>;
    return (
      <>
        <strong>Proven: for {sayLong(answer.seconds)}, no particle can be lost.</strong> Wherever one is and whatever the pointer does, every number stays within the limits beside the code.{' '}
        {horizon ? `The proof took ${answer.ms < 100 ? `${Math.max(1, Math.round(answer.ms))} ms` : `${(answer.ms / 1000).toFixed(1)} s`}.`
          : !end ? 'A longer time is being tried.'
          : end.suspect ? <>Beyond that the time is too large a number for what the code does with it: on {where(end.suspect)} could {could(end.suspect)}.</>
          : 'No longer time was tried.'}
        {hasGpu && ' That is for sums in the order in which they are written. WGSL leaves the order to the GPU.'}
        {leftOver}
        {suspect && <> On {where(suspect)} can {could(suspect)}, but no particle’s place depends on it.</>}
      </>
    );
  };

  return (
    <div className="limits">
      <div className="limits__verdict" role="status"><p>{verdict()}</p></div>
      <div className="limits__choice">
        <Choices label="For how long" options={HORIZONS} value={horizon} onChoose={onHorizon} />
        {onBreak && <button type="button" className="playground__reset t-meta" onClick={onBreak}>Try a flow that breaks</button>}
      </div>
      <dl className="trace__proof">
        <div><dt className="t-meta">Numbers proved to have limits</dt><dd>{proof ? count(proof.numbers) : '—'}</dd></div>
        <div><dt className="t-meta">Checked since then{!inSight && ', waiting for the picture'}</dt><dd>{tally ? count(tally.checked) : '—'}</dd></div>
        <div><dt className="t-meta">Of these past a limit</dt><dd>{tally ? count(tally.outside) : '—'}</dd></div>
        <div><dt className="t-meta">{hasGpu ? 'Lost on this GPU' : 'Particles lost'}</dt><dd>{particles ? `${count(particles.lost)} of ${count(particles.particles)}` : '—'}</dd></div>
      </dl>
    </div>
  );
}
