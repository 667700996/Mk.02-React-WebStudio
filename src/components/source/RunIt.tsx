'use client';

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import Icon from '@/components/Icon';
import type { Choice } from '@/atlas/trials';
import { many } from '@/ground/plural';
import { besideCode } from './besideCode';
import { useTrial, type Trial } from './useTrial';
import { watching } from './watching';

const count = (value: number) => value.toLocaleString('en-US');
const inSteps = (steps: number) => (steps < 1e6 ? many(steps, 'step') : `${(steps / 1e6).toFixed(1)} million steps`);

/** How the test went, in a sentence. */
function verdict({ state, words, done }: Trial): string {
  if (state === 'failed') return `It could not be run. ${words}.`;
  if (!done) return 'Fetching the files and running them…';
  if (state === 'running') return 'Running…';
  const { outcome } = done;
  const steps = inSteps(outcome.steps);
  const rest = done.missed.length ? ` ${many(done.missed.length, 'line')} in grey did not run.` : '';
  if (outcome.state === 'passed') return `Passed after ${steps}.${rest}`;
  return outcome.state === 'going' ? `Nothing failed in the first ${steps}.${rest}` : `Failed after ${steps}: ${outcome.words}`;
}

/**
 * Runs a test of this file in the machine that the site has of its own, and writes beside each line what it came to. The slider goes through
 * everything that happened, so any moment of the run can be looked at.
 */
export default function RunIt({ path, choices }: { path: string; choices: Choice[] }) {
  const { trial, run, stop, look, seek, valueOf } = useTrial(path);
  const [chosen, setChosen] = useState(0);
  const page = useRef<ReturnType<typeof besideCode> | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const { state, done, view } = trial;
  const isOpen = state !== 'idle';
  const range = done?.range ?? null;

  useEffect(() => {
    if (!isOpen) return;
    page.current = besideCode();
    watching.ask = valueOf;
    document.body.classList.add('is-watching');
    bar.current?.focus({ preventScroll: true });
    return () => {
      page.current?.clear();
      page.current = null;
      watching.ask = null;
      document.body.classList.remove('is-watching');
    };
  }, [isOpen, valueOf]);

  useEffect(() => {
    if (view && done) page.current?.show(view, new Set(done.missed));
  }, [view, done]);

  // The line at work stays in sight, above the controls.
  const line = view?.here.line;
  useEffect(() => {
    const row = line === undefined ? null : page.current?.row(line);
    if (!row) return;
    const { top, bottom } = row.getBoundingClientRect();
    if (top > innerHeight * 0.12 && bottom < innerHeight * 0.72) return;
    row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [line, done]);

  // Pressing a line leads to the next time it runs.
  const toLine = useRef(seek);
  useEffect(() => void (toLine.current = seek));
  useEffect(() => {
    if (!isOpen) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      const row = target.closest('.literate__code .line');
      if (row && !target.closest('[data-n]') && getSelection()?.isCollapsed !== false) toLine.current(1, Number(row.id.slice(1)));
    };
    addEventListener('click', onClick);
    return () => removeEventListener('click', onClick);
  }, [isOpen]);

  // Some tests need a file and then never come to it. The next one may.
  const isIdle = state === 'done' && !range && chosen + 1 < choices.length;
  useEffect(() => {
    if (isIdle) choose(chosen + 1);
    // It is the same for as long as the run is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isIdle]);

  const close = () => {
    stop();
    opener.current?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') close();
  };
  const choose = (which: number) => {
    setChosen(which);
    run(choices[which]);
  };

  return (
    <>
      <div className="live run-it">
        <button ref={opener} type="button" className="button" onClick={() => run(choices[chosen])}>
          <Icon name="play" /> {isOpen ? 'Run it again' : 'Run it'}
        </button>
        <p className="t-body">One of its tests runs in this page, in a JavaScript machine that the site has of its own. Then every line shows what it came to, at any moment of the run.</p>
      </div>
      {isOpen && (
        <div ref={bar} className="run-bar" role="region" aria-label="The run" tabIndex={-1} onKeyDown={onKeyDown}>
          <div className="container">
            <div className="run-bar__test">
              <label>
                <span className="visually-hidden">Test</span>
                <select value={chosen} onChange={(event) => choose(Number(event.target.value))}>
                  {choices.map(({ test, name }, i) => <option key={`${test} ${name}`} value={i}>{name}</option>)}
                </select>
              </label>
              <p className="t-meta" role="status" data-state={state === 'done' ? done?.outcome.state : state}>{verdict(trial)}</p>
              {state === 'done' && range && done?.outcome.state === 'going' && <button type="button" className="run-bar__more" onClick={() => run(choices[chosen], range.to + 1)}>Run on</button>}
              {state === 'done' && range && range.from > 0 && <button type="button" className="run-bar__more" onClick={() => run(choices[chosen])}>From the start</button>}
              <button type="button" className="run-bar__close" aria-label="End the run" onClick={close}><Icon name="plus" /></button>
            </div>
            {view && range && (
              <>
                <p className="run-bar__now">
                  <code>{view.here.code}</code>{view.here.text && <> <span aria-hidden="true">→</span> <samp>{view.here.text}</samp></>}
                </p>
                <div className="control run-bar__control">
                  <div>
                    <button type="button" onClick={() => seek(-1)}><Icon name="arrow-left" /> Back</button>
                    <button type="button" onClick={() => seek(1)}>Step <Icon name="arrow-right" /></button>
                    <button type="button" disabled={view.times === 1} onClick={() => seek(1, view.here.line)}>This line again</button>
                  </div>
                  <input
                    type="range"
                    aria-label="Moment of the run"
                    aria-valuetext={`Line ${view.here.line}: ${view.here.code} is ${view.here.text || 'done'}`}
                    min={range.from}
                    max={range.to}
                    value={view.moment}
                    style={{ '--progress': `${((view.moment - range.from) / Math.max(1, range.to - range.from)) * 100}%` } as CSSProperties}
                    onChange={(event) => look(Number(event.target.value))}
                  />
                  <output className="t-meta">Line {view.here.line}{view.times > 1 && <>, time {count(view.time)} of {count(view.times)}</>}</output>
                </div>
              </>
            )}
            {state === 'done' && !view && <p className="t-body">This test uses the file, but nothing in it was computed.</p>}
          </div>
        </div>
      )}
    </>
  );
}
