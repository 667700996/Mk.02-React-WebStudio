import { type CSSProperties, type FormEvent, useEffect, useRef } from 'react';
import { many } from '@/ground/plural';
import type { Instead } from '@/mirror/whatif/whatif';
import { inLines, inSteps, listed, nameOf } from './inWords';
import type { Plan, WhatIf } from './useWhatIf';

/** What one may want to try first, by what the value looks like. */
const IDEAS: [looks: RegExp, ideas: string[]][] = [
  [/^(true|false)$/, ['!it']],
  [/^[≈-]?(\d|Infinity)/, ['it + 1', '0', '-it']],
  [/^"/, ["''", "it + '?'", 'it.toUpperCase()']],
  [/^(undefined|null|NaN)?$/, ['0', "''", '[]']],
  [/^(\(\d+\) )?\[/, ['[]', 'it.slice(1)', 'it.toReversed()']],
  [/^/, ['null', 'undefined']],
];
export const ideasFor = (text: string) => IDEAS.find(([looks]) => looks.test(text))![1];

/** So many files are named. */
const NAMED = 3;

function outcomeOf({ outcome: { state, words, steps }, hadEnd }: Instead): string {
  if (state === 'passed') return 'would pass all the same';
  if (state === 'failed') return `would fail: ${words}`;
  return `${hadEnd ? 'would not be over' : 'would have nothing wrong either'} after ${inSteps(steps)}`;
}

function factsOf(answer: Instead): [name: string, words: string][] {
  const { lines, files, begun, rarer, gone, isWhole, isHasty, outcome } = answer;
  const named = files.slice(0, NAMED).map(([path], _, all) => {
    // Two files may have the same name, and are then told apart by where they are.
    const isOnly = all.filter(([other]) => nameOf(other) === nameOf(path)).length === 1;
    return isOnly ? nameOf(path) : path.split('/').slice(-2).join('/');
  });
  const others = [...named, ...(files.length > NAMED ? [many(files.length - NAMED, 'more file')] : [])];
  const reach = [...(lines.length ? [`${many(lines.length, 'line')} here`] : []), ...others];
  return [
    ['The test', outcomeOf(answer)],
    ['Other values', `${reach.length ? `in ${listed(reach)}` : 'none'}${isWhole ? '' : ', as far as both could be followed'}${isHasty ? '. Of very long lists only a part was compared' : ''}`],
    ...(begun.length ? [['Runs only then', inLines(begun)] as [string, string]] : []),
    // Once it has failed, that is so of everything after.
    ...(rarer.length && outcome.state === 'passed' ? [['Runs less often', inLines(rarer)] as [string, string]] : []),
    ...(gone.length ? [['Would not run', inLines(gone)] as [string, string]] : []),
  ];
}

/**
 * Something else in the place of a value. Whoever asks says what, as an expression, and the test runs again with it. Then the code shows the
 * changed run, and this tells what became of it.
 */
export default function WhatIfPanel({ whatIf, onTry }: { whatIf: WhatIf; onTry: (plan: Plan) => void }) {
  const { answer, was, code, moment, share } = whatIf;
  const refusal = answer && 'words' in answer ? answer : null;
  const panel = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const isAsked = useRef(answer === null);
  // Whoever opened it wants to write something, unless there was something to be tried already.
  useEffect(() => (isAsked.current ? field : panel).current?.focus({ preventScroll: true }), []);
  // What is tried may come from somewhere else than this field.
  useEffect(() => {
    if (!field.current || !box.current) return;
    field.current.value = whatIf.text;
    box.current.checked = whatIf.isAlways;
  }, [whatIf.text, whatIf.isAlways]);
  const attempt = (text: string, isAlways: boolean) => onTry({ moment, code, was, text, isAlways });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    attempt(String(form.get('text')), form.has('always'));
  };
  return (
    <section ref={panel} tabIndex={-1} className="why what-if" aria-label="What if" aria-busy={answer === undefined}>
      <form onSubmit={onSubmit}>
        <label>
          <span>What if it had been</span>
          <input ref={field} name="text" defaultValue={whatIf.text} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby="what-if-help" aria-invalid={refusal !== null} onFocus={(event) => event.target.select()} />
        </label>
        <label className="what-if__always"><input type="checkbox" ref={box} name="always" defaultChecked={whatIf.isAlways} /> every time</label>
        <button type="submit" className="button">Try it</button>
      </form>
      {(answer === null || refusal) && (
        <p id="what-if-help" className="t-meta" role={refusal ? 'alert' : undefined}>
          {refusal ? `${refusal.words}${refusal.at ? `, at letter ${refusal.at + 1}` : ''}.` : <><code>it</code> is the value that was there. Every name that is known in this place can be used.</>}
          {ideasFor(was).filter((each) => each !== whatIf.text).map((each) => <button key={each} type="button" className="what-if__idea" onClick={() => {
            attempt(each, whatIf.isAlways);
            // The button is gone with the answer.
            panel.current?.focus({ preventScroll: true });
          }}>{each}</button>)}
        </p>
      )}
      {answer === undefined && <p className="t-meta why__wait" role="status" style={{ '--progress': share } as CSSProperties}>Running it as it was, and as it would be…</p>}
      <div role="status">
        {answer && !refusal && (
          <dl>
            {factsOf(answer as Instead).map(([name, words]) => (
              <div key={name}>
                <dt className="t-meta">{name}</dt>
                <dd>{words}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
