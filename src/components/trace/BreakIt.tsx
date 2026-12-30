'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type { Fault, Finding } from '@/lib/trace/faults';
import type { Proof } from '@/lib/trace/prove';

/** Fetched with the prover, once something is to be proved. */
const ProofGraph = dynamic(() => import('@/components/trace/ProofGraph'), { ssr: false });

/** Cases tried before the change is let go. */
const CASES = 20_000;

type Verdict =
  | { kind: 'waiting' }
  | { kind: 'refused'; message: string }
  | { kind: 'rewired' | 'offline' }
  | { kind: 'proved' }
  | { kind: 'passing' | 'passed'; cases: number }
  | { kind: 'caught'; finding: Finding };

/** What the page can do to the source: a fault, or one of two rearrangements. */
type Way = 'break' | 'swap' | 'regroup';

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
 * The simulation's WGSL, free to be changed. Each change is held against the GLSL right here. First
 * by proof, for all particles at once; and where that fails, on random ones until one moves
 * differently, which is then made as simple as it gets.
 */
export default function BreakIt({ source }: { source: string }) {
  const [text, setText] = useState(source);
  const [change, setChange] = useState<Change | null>(null);
  const [verdict, setVerdict] = useState<Verdict>({ kind: 'waiting' });
  const [proof, setProof] = useState<{ found: Proof; source: string } | null>(null);
  /** Goes up with every change and every press, so that asking twice looks twice. */
  const [round, setRound] = useState(0);
  const editor = useRef<HTMLTextAreaElement>(null);

  // The page opens with the shader as it is, proved.
  useEffect(() => setRound(1), []);

  useEffect(() => {
    if (!round) return;
    let stale = false;
    const hunt = async () => {
      const parts = await Promise.all([import('@/lib/trace/faults'), import('@/lib/trace/prove'), import('@/lib/shader/wgsl')]).catch(() => null);
      if (stale) return;
      setProof(null);
      if (!parts) return setVerdict({ kind: 'offline' });
      const [{ startHunt }, { prove, interfaceOf }, { compileWgsl }] = parts;
      try {
        const shader = compileWgsl(text);
        if (interfaceOf(text) !== interfaceOf(source)) return setVerdict({ kind: 'rewired' });
        let found: Proof | null = null;
        try {
          found = prove(shader);
          setProof({ found, source: text });
        } catch {
          // Too large to follow. There are still particles to try it on.
        }
        if (found?.proved) return setVerdict({ kind: 'proved' });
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
  }, [text, round, source]);

  const alter = async (way: Way) => {
    const parts = await Promise.all([import('@/lib/trace/faults'), import('@/lib/trace/rearrange'), import('@/lib/shader/wgsl')]).catch(() => null);
    if (!parts) return setVerdict({ kind: 'offline' });
    const [{ faultsOf, isSameNumber, withFault }, { rearrangements }, { compileWgsl }] = parts;
    const waysIn = (text: string): Fault[] => {
      const shader = compileWgsl(text);
      return way === 'break' ? faultsOf(text).filter((fault) => !isSameNumber(fault)) : rearrangements(shader).filter(({ kind }) => kind === way);
    };
    // What the reader has typed is kept, if it works. What the page itself changed is put back first.
    let base = change ? source : text;
    let faults: Fault[] = [];
    try {
      faults = waysIn(base);
    } catch {
      // It does not compile.
    }
    if (!faults.length) faults = waysIn((base = source));
    for (;;) {
      const fault = faults[Math.floor(Math.random() * faults.length)];
      const next = withFault(fault, base);
      try {
        compileWgsl(next);
      } catch {
        continue; // The type checker would have the credit for this one.
      }
      const line = base.slice(0, fault.start).split('\n').length;
      const from = base.lastIndexOf('\n', fault.start) + 1;
      setChange({ line, was: fault.was, now: fault.now, before: base.slice(from, fault.start).trimStart(), after: base.slice(fault.end).split('\n', 1)[0] });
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
        <button type="button" className="button button--solid" onClick={() => void alter('break')}>Break a token</button>
        <button type="button" className="button" onClick={() => void alter('swap')}>Swap two sides</button>
        <button type="button" className="button" onClick={() => void alter('regroup')}>Move a bracket</button>
        <button type="button" className="button" onClick={reset}>{text === source ? 'Prove it as it is' : 'Put it back'}</button>
      </div>
      <div id="break-verdict" className="break__verdict" role="status">
        {change && (
          <p className="break__change">
            <span className="t-meta">Line {change.line}</span> <code>{change.before}<del>{change.was}</del> <ins>{change.now}</ins>{change.after}</code>
          </p>
        )}
        <Told verdict={verdict} text={text} untouched={text === source} started={round > 0} />
      </div>
      <div className="proving">{proof && <ProofGraph proof={proof.found} source={proof.source} />}</div>
      <label className="t-meta" htmlFor="break-source">The simulation in WGSL. Change anything.</label>
      <textarea
        id="break-source"
        ref={editor}
        value={text}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        wrap="off"
        aria-invalid={verdict.kind === 'refused'}
        aria-describedby="break-verdict"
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
      return <p>{started ? 'Looking…' : 'Every change is held against the GLSL version, which must move all particles alike: first by proof, then on random particles.'}</p>;
    case 'refused':
      return /^\d+:\d+ /.test(verdict.message)
        ? <p><strong>It does not compile.</strong> {verdict.message.replace(/^(\d+):(\d+) /, 'Line $1, column $2: ')}</p>
        : <p><strong>This browser cannot run it.</strong> {verdict.message}</p>;
    case 'proved':
      return untouched
        ? <p><strong>Proved: the two shaders move every particle alike.</strong> Run on names instead of numbers, both end in the same expressions, rounding for rounding. This is the shader the site ships.</p>
        : <p><strong>Proved harmless.</strong> For every input, 32-bit arithmetic gives the same numbers as before, bit for bit. No particle can tell.</p>;
    case 'rewired':
      return <p><strong>That is the part the site plugs into.</strong> It fills the struct by position and hands out particles in groups of a fixed size, so the struct, the bindings and the head of <code>main</code> have to stay as they are. Everything inside the functions is yours.</p>;
    case 'offline':
      return <p><strong>The prover could not be fetched.</strong> Check the connection, then press the button again.</p>;
    case 'passing':
      return <p>Not proved. Looking for a particle that shows why…</p>;
    case 'passed':
      return <p><strong>Not proved, and not refuted.</strong> {count(verdict.cases)} particles moved alike, so if there is a difference it is a rare one. But the arithmetic is no longer the same, and that is as far as this prover sees.</p>;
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
