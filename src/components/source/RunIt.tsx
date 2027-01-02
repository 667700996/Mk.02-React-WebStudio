'use client';

import { useEffect, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import type { Choice } from '@/atlas/trials';
import { many } from '@/ground/plural';
import { hasModifier, isLetterKey, isTypingContext } from '@/lib/keyboard';
import { singleKeysOff } from '@/lib/shortcuts';
import { besideCode } from './besideCode';
import { createFollower } from './follow';
import { inSteps } from './inWords';
import { DifferenceControl, RunControl } from './RunControls';
import { DoubtPanel, WhyNotPanel } from './TestPanels';
import { useTrial, type Trial } from './useTrial';
import { useWhatIf, type Plan } from './useWhatIf';
import { watching } from './watching';
import WhatIfPanel, { ideasFor } from './WhatIfPanel';
import WhyPanel from './WhyPanel';

const count = (value: number) => value.toLocaleString('en-US');
/** Of these it is not the value that is told but the name. */
const NAMES = new Set(['uncalled', 'idle']);

/** How the test went, in a sentence, or why there is nothing to see in the line that was asked for. */
function verdict({ state, words, done, silent }: Trial): string {
  if (state === 'failed') return `It could not be run. ${words}. ${navigator.onLine ? 'Another try may help.' : 'There seems to be no connection.'}`;
  if (silent !== null) return done?.missed.includes(silent) ? `Line ${silent} did not run in this test.` : `There is nothing to run in line ${silent}.`;
  if (!done) return 'Fetching the files and running them…';
  if (state === 'running') return 'Running…';
  const { outcome, range, isMore } = done;
  const steps = inSteps(outcome.steps);
  if (range && !isMore && outcome.state === 'going') return `After ${steps} nothing more of this file was computed.`;
  const rest = done.missed.length ? ` ${many(done.missed.length, 'line')} in grey did not run.` : '';
  if (outcome.state === 'passed') return `Passed after ${steps}.${rest}`;
  if (range?.from && outcome.state === 'going') return `Moments ${count(range.from + 1)} to ${count(range.to + 1)}, up to step ${count(outcome.steps)}. Nothing wrong so far.`;
  return outcome.state === 'going' ? `Stopped after ${steps}, with nothing wrong so far.${rest}` : `Failed after ${steps}: ${outcome.words}`;
}

/**
 * Runs a test of this file in the machine that the site has of its own, and writes beside each line what it came to. The slider goes through
 * everything that happened, so any moment of the run can be looked at.
 */
export default function RunIt({ path, choices }: { path: string; choices: Choice[] }) {
  const { trial, inquiry, why, drop, run: start, stop, look, seek: goTo, openValue, valueOf, running } = useTrial(path);
  const { whatIf, doubts, whyNot, close: leave, tryIt, open, go, doubt, askWhyNot } = useWhatIf(running);
  const [chosen, setChosen] = useState(0);
  const page = useRef<ReturnType<typeof besideCode> | null>(null);
  const follower = useRef<ReturnType<typeof createFollower> | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const lineField = useRef<HTMLInputElement>(null);
  const value = useRef<HTMLElement>(null);
  const { state, done, view, whole } = trial;
  const isOpen = state !== 'idle';
  const isWhole = whole !== null;
  const range = done?.range ?? null;
  /** The changed run, once there is one. Then it is this one that the code shows. */
  const then = whatIf?.view ?? null;
  const instead = whatIf?.answer && 'spot' in whatIf.answer ? whatIf.answer : null;
  const seen = then ?? view;

  const run = (choice: Choice, before = 0) => {
    leave(true);
    start(choice, before);
  };
  const seek = (way: 1 | -1, line?: number) => {
    if (then) return go(way, line);
    if (!doubts) leave();
    goTo(way, line);
  };
  /** Whether there is more of the value than stands in the bar. */
  const [isCut, setIsCut] = useState(false);
  useLayoutEffect(() => {
    if (!seen || !value.current) return;
    const box = value.current.firstElementChild ?? value.current;
    setIsCut(seen.here.text.includes('…') || box.scrollWidth > box.clientWidth);
  }, [seen]);

  useEffect(() => {
    if (!isOpen) return;
    page.current = besideCode();
    follower.current = createFollower();
    watching.ask = valueOf;
    document.body.classList.add('is-watching');
    bar.current?.focus({ preventScroll: true });
    return () => {
      page.current?.clear();
      follower.current?.end();
      page.current = follower.current = null;
      watching.ask = null;
      document.body.classList.remove('is-watching');
    };
  }, [isOpen, valueOf]);

  useEffect(() => {
    const at = instead ?? done;
    if (at) page.current?.begin(at.longest, at.missed);
    page.current?.differ(instead);
  }, [done, instead]);
  useEffect(() => page.current?.doubt(doubts?.tried ?? []), [doubts]);
  useEffect(() => page.current?.seekFor(whyNot?.line ?? null), [whyNot]);
  /** What is asked about, if the run has no moment of its own for it, such as a decision or a call. Or what kept a line from running. */
  const subject = inquiry?.reason ?? null;
  const obstacle = whyNot?.unrun?.obstacle;
  const hold = useMemo(() => (obstacle ? { ...obstacle.spot, text: NAMES.has(obstacle.kind) ? '' : obstacle.text } : null), [obstacle]);
  /** That, or else what the run shows. Null if it is in another file. */
  const spot = !subject ? (hold ?? seen?.here ?? null) : subject.path === path ? subject : null;
  useEffect(() => {
    if (seen) page.current?.show(seen, spot);
  }, [seen, spot]);

  const isAsking = inquiry !== null;
  const hasPanel = isAsking || whatIf !== null || doubts !== null || whyNot !== null;
  const because = inquiry?.because ?? null;
  useEffect(() => {
    if (isOpen) page.current?.explain(because, path);
  }, [isOpen, because, path]);

  // Whoever was in the answer when it was closed is still at the run.
  useEffect(() => void (isOpen && !hasPanel && document.activeElement === document.body && bar.current?.focus({ preventScroll: true })), [isOpen, hasPanel]);

  // The line at work stays in sight, above the controls, however much these have to say.
  const line = spot?.line;
  useEffect(() => {
    const row = line === undefined ? null : page.current?.row(line);
    if (!row || !bar.current) return;
    const controls = bar.current;
    const observer = new ResizeObserver(() => follower.current?.follow(row, controls.getBoundingClientRect().top));
    observer.observe(controls);
    return () => observer.disconnect();
  }, [line, done]);

  // The number of the line can be typed over, so it is not React that keeps it.
  useEffect(() => {
    const field = lineField.current;
    if (!field) return;
    field.value = line === undefined ? '' : String(line);
    // What is typed next is another number, and not the rest of this one.
    if (document.activeElement === field) field.select();
  }, [line, trial.silent]);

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

  /** Asks about the value that is shown, or closes the answer. */
  const ask = () => {
    leave();
    if (isAsking) drop();
    else if (view) why({ question: { moment: view.moment }, moment: view.moment, reason: null });
  };
  /** Asks what would be if it were another one, or goes back to the run as it was. */
  const askWhatIf = () => {
    drop();
    if (whatIf) return leave();
    if (view) open({ moment: view.moment, code: view.here.code, was: view.here.text, text: ideasFor(view.here.text)[0], isAlways: false });
  };
  /** How many moments are known, if the run was not over by then. */
  const until = done?.outcome.state === 'going' && range ? range.to + 1 : undefined;
  const tryPlan = (plan: Plan) => {
    drop();
    look(plan.moment);
    tryIt(plan, until);
  };
  const letters = useRef({ w: ask, i: askWhatIf });
  useEffect(() => void (letters.current = { w: ask, i: askWhatIf }));
  const close = useCallback(() => {
    leave(true);
    stop();
    opener.current?.focus({ preventScroll: true });
  }, [stop, leave]);
  const closePanel = useCallback(() => {
    drop();
    leave();
  }, [drop, leave]);
  // Escape closes what was opened last: something that lies on top, then the value, then the run.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open], .name-card, header.nav [aria-expanded="true"]')) return (hasPanel ? closePanel : isWhole ? openValue : close)();
      if (singleKeysOff.get() || hasModifier(event) || isTypingContext(event)) return;
      if (isLetterKey(event, 'w')) letters.current.w();
      if (isLetterKey(event, 'i')) {
        // The field that opens is not to get the letter as well.
        event.preventDefault();
        letters.current.i();
      }
    };
    // It looks before anybody else has closed anything.
    addEventListener('keydown', onKeyDown, true);
    return () => removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, isWhole, hasPanel, openValue, close, closePanel]);
  const lookAt = (moment: number) => {
    leave();
    look(moment);
  };
  const choose = (which: number) => {
    setChosen(which);
    run(choices[which]);
  };

  /** What stands in the bar. */
  const shown = subject ? { code: subject.code, text: inquiry?.words.get(subject.id) ?? '' } : { code: '', text: '', ...(hold ?? seen?.here) };
  const { was = null, isInside = false } = then?.lines.find(({ moment }) => moment === then.moment) ?? {};
  const silent = trial.silent !== null && done?.missed.includes(trial.silent) ? trial.silent : null;

  return (
    <>
      <div className="live run-it">
        <button ref={opener} type="button" className="button" onClick={() => run(choices[chosen])}>
          <Icon name="play" /> {isOpen ? 'Run it again' : 'Run it'}
        </button>
        <p className="t-body">This runs one of its tests, right here, in a JavaScript machine that the site has of its own. Each line of the code then shows its value, at any moment that you choose.</p>
      </div>
      {isOpen && (
        <div ref={bar} className="run-bar" role="region" aria-label="The run" tabIndex={-1}>
          <div className="container">
            <div className="run-bar__test">
              <label>
                <span className="visually-hidden">Test</span>
                <select value={chosen} onChange={(event) => choose(Number(event.target.value))}>
                  {choices.map(({ test, name }, i) => <option key={`${test} ${name}`} value={i}>{name}</option>)}
                </select>
              </label>
              <p className="t-meta" role="status" data-state={state === 'done' ? done?.outcome.state : state}>{verdict(trial)}</p>
              {silent !== null && !whyNot && <button type="button" className="run-bar__more" onClick={() => askWhyNot(silent, until)}>Why not?</button>}
              {state === 'done' && done?.outcome.state === 'passed' && view && silent === null && !doubts && <button type="button" className="run-bar__more" onClick={() => (drop(), doubt())}>What does it check?</button>}
              {state === 'done' && range && done?.outcome.state === 'going' && done.isMore && <button type="button" className="run-bar__more" onClick={() => run(choices[chosen], range.to + 1)}>Run on</button>}
              {state === 'done' && range && range.from > 0 && <button type="button" className="run-bar__more" onClick={() => run(choices[chosen])}>From the start</button>}
              <button type="button" className="run-bar__close" aria-label="End the run" onClick={close}><Icon name="plus" /></button>
            </div>
            {view && range && (
              <>
                <p className="run-bar__now">
                  <code>{shown.code}</code>
                  {shown.text && <span aria-hidden="true">→</span>}
                  <samp ref={value}>
                    {isCut && !subject && !hold && !then ? <button type="button" aria-expanded={isWhole} title={isWhole ? 'Show less' : 'Show all of it'} onClick={openValue}>{shown.text}</button> : shown.text}
                    {was && <> <del>{was}</del></>}
                    {isInside && <> <small>not the same further inside</small></>}
                  </samp>
                  <span className="run-bar__asks">
                    {hasPanel && !isAsking && <button type="button" className="run-bar__why" aria-expanded onClick={closePanel}>Close</button>}
                    {(isAsking || (!hasPanel && shown.text)) && <button type="button" className="run-bar__why" aria-expanded={isAsking} title="Where it is from (W)" onClick={ask}>{isAsking ? 'Close' : 'Why?'}</button>}
                    {!hasPanel && shown.code && <button type="button" className="run-bar__why" aria-expanded={false} title="Put something else there (I)" onClick={askWhatIf}>What if?</button>}
                  </span>
                </p>
                {inquiry && (
                  <WhyPanel
                    inquiry={inquiry}
                    path={path}
                    here={subject ?? { ...view.here, path }}
                    onAsk={why}
                    onBack={() => why(inquiry.before.at(-1)!, inquiry.before.slice(0, -1))}
                  />
                )}
                {whatIf && <WhatIfPanel whatIf={whatIf} onTry={tryPlan} />}
                {doubts && <DoubtPanel doubts={doubts} onTry={tryPlan} />}
                {whyNot && <WhyNotPanel whyNot={whyNot} onTry={tryPlan} />}
                {isWhole && !then && <pre className="run-bar__whole" tabIndex={0}>{whole}</pre>}
                {then && instead
                  ? <DifferenceControl view={then} count={instead.differences} onGo={go} />
                  : <RunControl view={view} range={range} line={line} field={lineField} isElsewhere={subject !== null || hold !== null} onSeek={seek} onLook={lookAt} />}
              </>
            )}
            {state === 'done' && !view && <p className="t-body">This test uses the file, but nothing in it was computed.</p>}
          </div>
        </div>
      )}
    </>
  );
}
