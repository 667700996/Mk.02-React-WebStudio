'use client';

import { useEffect, useRef, useState } from 'react';
import type { Run, Standing } from '@/lib/trace/accord';
import { count, formatPixels } from '@/lib/trace/annotate';

type Lib = typeof import('@/lib/trace/accord');
type Trouble = 'offline' | 'unsupported';

/** Particles along each side of a square. */
const SIDE = 64;

const STATES: Record<Exclude<Run['state'], 'running' | 'done'>, string> = {
  waiting: 'Ready',
  compiling: 'Compiling',
  absent: 'Not in this browser',
  slow: 'Left out: no GPU of its own',
  failed: 'The driver gave up',
};

/** Every particle as one cell: grey, or in colour if it is not where the processor has it. */
function Cells({ run }: { run: Run }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { differing } = run;
  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, SIDE, SIDE);
    const { color, borderColor } = getComputedStyle(ref.current!);
    differing?.forEach((off, i) => {
      context.fillStyle = off ? color : borderColor;
      context.fillRect(i % SIDE, Math.floor(i / SIDE), 1, 1);
    });
  }, [differing]);
  return <canvas ref={ref} width={SIDE} height={SIDE} aria-hidden="true" />;
}

const off = ({ differing }: Run) => differing?.reduce((sum, each) => sum + each, 0) ?? 0;

/** What came of it, in words. */
function Verdict({ standing: { runs, processor }, lib }: { standing: Standing; lib: Lib }) {
  const kept = runs.filter(({ exact, state }) => exact && state === 'done');
  const failed = runs.filter(({ state }) => state === 'failed');
  if (processor !== lib.RECORDED || kept.some(({ sum }) => sum !== lib.RECORDED)) {
    return <><strong>This should not happen.</strong> A number is not the one that was printed. Either a driver here is wrong or this compiler is.</>;
  }
  return (
    <>
      <strong>{kept.length ? 'They agree.' : 'Only the processor agrees.'}</strong>{' '}
      {kept.length ? `In whole numbers the GPU ended at the printed number${kept.length > 1 ? ', through both APIs' : ''}, and so did the processor.` : 'It ended at the printed number. No GPU here got through in whole numbers.'}
      {failed.length > 0 && ` The driver gave up on ${failed.map(({ api, exact }) => `${api} ${exact ? 'in whole numbers' : 'as written'}`).join(' and ')}.`}
    </>
  );
}

/** The field's shader on every engine that this browser has, from one start: as it is written, and in whole numbers. */
export default function Accord({ recorded, steps }: { recorded: string; steps: number }) {
  const [lib, setLib] = useState<Lib | null>(null);
  const [standing, setStanding] = useState<Standing | null>(null);
  const [running, setRunning] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  /** Goes up with each run and at the end, so that an earlier one knows it is over. */
  const turn = useRef(0);
  useEffect(() => () => void (turn.current += 1), []);

  const run = async () => {
    const mine = (turn.current += 1);
    setRunning(true);
    setTrouble(null);
    setStanding(null);
    const loaded = await import('@/lib/trace/accord').catch(() => null);
    if (turn.current !== mine) return;
    setLib(loaded);
    try {
      for await (const next of loaded?.sideBySide(() => turn.current !== mine) ?? []) if (turn.current === mine) setStanding(next);
    } catch {
      if (turn.current === mine) setTrouble('unsupported');
    }
    if (turn.current !== mine) return;
    if (!loaded) setTrouble('offline');
    setRunning(false);
  };
  const stop = () => {
    turn.current += 1;
    setRunning(false);
    setStanding(null);
  };

  const groups = [false, true].map((exact) => standing?.runs.filter((each) => each.exact === exact) ?? (['WebGL2', 'WebGPU'] as const).map((api): Run => ({ api, exact, state: 'waiting', sum: 0, differing: null, apart: 0 })));
  /** Said aloud, so not more often than this. */
  const quarter = Math.floor((4 * (standing?.step ?? 0)) / steps);
  const finished = !running && standing?.step === steps;

  return (
    <div className="accord">
      <p className="accord__key t-meta">
        One cell for each of {count(SIDE * SIDE)} particles. <span><i /> The same bits as on the processor.</span> <span><i /> Not the same.</span>
      </p>
      <div className="accord__groups">
        {groups.map((group, i) => (
          <div key={i} role="group" aria-label={i ? 'In whole numbers' : 'As written'}>
            <h3 className="t-meta">{i ? 'In whole numbers' : 'As written'}</h3>
            <div className="accord__pair">
              {group.map((each) => (
                <figure key={each.api} data-state={each.state}>
                  <div className="accord__cells"><Cells run={each} /></div>
                  <figcaption className="t-meta">
                    <span>{each.api}</span>
                    {each.state === 'running' || each.state === 'done' ? (
                      <>
                        <span className="accord__sum">{lib?.spell(each.sum)}</span>
                        <span>{off(each) ? `${count(off(each))} differ` : 'None differs'}</span>
                        {off(each) > 0 && <span title={`Half of all particles are no further off than this, on a field of ${lib?.FIELD.width} × ${lib?.FIELD.height} pixels.`}>by {formatPixels(each.apart)}</span>}
                      </>
                    ) : <span>{standing || each.state !== 'waiting' ? STATES[each.state] : 'Not run yet'}</span>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        ))}
      </div>
      <dl className="accord__sums">
        <div>
          <dt className="t-meta">Printed when this page was built</dt>
          <dd>{recorded}</dd>
        </div>
        <div>
          <dt className="t-meta">This processor{standing ? `, step ${count(standing.step)}` : ''}</dt>
          <dd>{standing?.step && lib ? lib.spell(standing.processor) : '–'}</dd>
        </div>
      </dl>
      <div className="accord__foot">
        <button type="button" className="button" onClick={() => (running ? stop() : void run())}>{running ? 'Stop' : finished ? 'Run it again' : 'Run it here'}</button>
        <p role="status">
          {trouble === 'offline' && 'The code for this could not be fetched. Press the button to try again.'}
          {trouble === 'unsupported' && 'This browser cannot run it: it needs WebAssembly with SIMD.'}
          {!trouble && running && (quarter ? `${count((quarter * steps) / 4)} of ${count(steps)} steps are done.` : 'All start from the same particles.')}
          {!trouble && !running && !finished && <>{count(steps)} steps on every engine that this browser has. You can stop it at any time.</>}
          {!trouble && finished && lib && <Verdict standing={standing} lib={lib} />}
        </p>
      </div>
    </div>
  );
}
