'use client';

import { useEffect, useRef, useState } from 'react';
import type { Finding } from '@/lib/trace/faults';

/** Cases tried before the change is let go. */
const CASES = 20_000;

type Verdict =
  | { kind: 'waiting' }
  | { kind: 'refused'; message: string }
  | { kind: 'passing' | 'passed'; cases: number }
  | { kind: 'caught'; finding: Finding };

/** A change made by the page: the line it is on, cut around the token. */
type Change = { line: number; before: string; was: string; now: string; after: string };

const count = (value: number) => value.toLocaleString('en-US');
const list = (values: readonly number[], digits = 4) => values.map((value) => Number(value.toFixed(digits))).join(', ').replaceAll('-', '−');

/** Two particles in words, with as many digits as it takes to tell them apart. */
function apart(a: readonly number[], b: readonly number[]) {
  const say = ([x, y, age, seed]: readonly number[], digits: number) =>
    `(${list([x, y], digits)})${a[2] === b[2] ? '' : `, age ${list([age], digits)}`}${a[3] === b[3] ? '' : `, seed ${list([seed], digits)}`}`;
  let digits = 4;
  while (digits < 10 && say(a, digits) === say(b, digits)) digits += 1;
  return [say(a, digits), say(b, digits)];
}

/**
 * The simulation's WGSL, free to be changed. Each change is held against the GLSL on random
 * particles, right here, until one moves differently; that one is then made as simple as it gets.
 */
export default function BreakIt({ source }: { source: string }) {
  const [text, setText] = useState(source);
  const [change, setChange] = useState<Change | null>(null);
  const [verdict, setVerdict] = useState<Verdict>({ kind: 'waiting' });
  /** Goes up with every change and every press, so that asking twice looks twice. */
  const [round, setRound] = useState(0);
  const editor = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!round) return;
    let stale = false;
    const hunt = async () => {
      const { startHunt } = await import('@/lib/trace/faults');
      try {
        const search = await startHunt(text, Math.random);
        while (!stale) {
          // A few milliseconds at a time, so that typing stays ahead of the search.
          const until = performance.now() + 6;
          let finding: Finding | null = null;
          while (!finding && search.searched < CASES && performance.now() < until) finding = search.search(100);
          if (finding) return setVerdict({ kind: 'caught', finding });
          if (search.searched >= CASES) return setVerdict({ kind: 'passed', cases: search.searched });
          setVerdict({ kind: 'passing', cases: search.searched });
          await new Promise((resolve) => setTimeout(resolve));
        }
      } catch (error) {
        if (!stale) setVerdict({ kind: 'refused', message: error instanceof Error ? error.message : String(error) });
      }
    };
    const pause = setTimeout(() => void hunt(), 250);
    return () => {
      stale = true;
      clearTimeout(pause);
    };
  }, [text, round]);

  const breakOne = async () => {
    const [{ faultsOf, isSameNumber, withFault }, { compileWgsl }] = await Promise.all([import('@/lib/trace/faults'), import('@/lib/shader/wgsl')]);
    const faults = faultsOf(source).filter((fault) => !isSameNumber(fault));
    for (;;) {
      const fault = faults[Math.floor(Math.random() * faults.length)];
      const next = withFault(fault, source);
      try {
        compileWgsl(next);
      } catch {
        continue; // The type checker would have the credit for this one.
      }
      const line = source.slice(0, fault.start).split('\n').length;
      const from = source.lastIndexOf('\n', fault.start) + 1;
      setChange({ line, was: fault.was, now: fault.now, before: source.slice(from, fault.start).trimStart(), after: source.slice(fault.end, source.indexOf('\n', fault.end)) });
      setText(next);
      setVerdict({ kind: 'waiting' });
      setRound((last) => last + 1);
      const area = editor.current!;
      area.scrollTop = (line - 4) * parseFloat(getComputedStyle(area).lineHeight);
      return;
    }
  };

  const reset = () => {
    setText(source);
    setChange(null);
    setVerdict({ kind: 'waiting' });
    setRound((last) => last + 1);
  };

  return (
    <div className="break">
      <div className="break__controls">
        <button type="button" className="button button--solid" onClick={() => void breakOne()}>Break a token</button>
        <button type="button" className="button" onClick={reset}>{text === source ? 'Test it as it is' : 'Put it back'}</button>
      </div>
      <div className="break__verdict" role="status">
        {change && (
          <p className="break__change">
            <span className="t-meta">Line {change.line}</span> <code>{change.before}<del>{change.was}</del> <ins>{change.now}</ins>{change.after}</code>
          </p>
        )}
        <Told verdict={verdict} text={text} untouched={text === source} started={round > 0} />
      </div>
      <label className="t-meta" htmlFor="break-source">The simulation in WGSL. Change anything.</label>
      <textarea
        id="break-source"
        ref={editor}
        value={text}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        wrap="off"
        onChange={(event) => {
          setText(event.target.value);
          setChange(null);
          setRound((last) => last + 1);
          setVerdict({ kind: 'waiting' });
        }}
      />
    </div>
  );
}

function Told({ verdict, text, untouched, started }: { verdict: Verdict; text: string; untouched: boolean; started: boolean }) {
  switch (verdict.kind) {
    case 'waiting':
      return <p>{started ? 'Looking…' : 'Every change is tried on random particles against the GLSL version, which must move them all alike.'}</p>;
    case 'refused':
      return /^\d+:\d+ /.test(verdict.message)
        ? <p><strong>It does not compile.</strong> {verdict.message.replace(/^(\d+):(\d+) /, 'Line $1, column $2: ')}</p>
        : <p><strong>This browser cannot run it.</strong> {verdict.message}</p>;
    case 'passing':
      return <p>No difference so far.</p>;
    case 'passed':
      return untouched
        ? <p><strong>{count(verdict.cases)} particles, every one the same to the last bit.</strong> This is the shader the site ships.</p>
        : <p><strong>{count(verdict.cases)} particles and no difference.</strong> Either the change means nothing, or you have found a hole in the test.</p>;
    case 'caught': {
      const { after, simplest: { particle: [x, y, age, seed], input }, expected, got, first } = verdict.finding;
      const [should, does] = apart(expected, got);
      return (
        <>
          <p>
            <strong>Caught{after ? ` after ${count(after)} that agreed` : ' by the first particle tried'}.</strong>
            {first && <> The first number to differ is {first.got}, where it should be {first.expected}, on line {first.line}: <code>{text.split('\n')[first.line - 1].trim()}</code></>}
          </p>
          <dl>
            <div><dt className="t-meta">Simplest particle that shows it</dt><dd>at ({list([x, y])}), age {list([age])}, seed {list([seed])}, time {list([input.time])}{input.pointer.strength ? ', pointer near' : ''}</dd></div>
            <div><dt className="t-meta">Should move to</dt><dd>{should}</dd></div>
            <div><dt className="t-meta">Moves to</dt><dd>{does}</dd></div>
          </dl>
        </>
      );
    }
  }
}
