'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { askField } from '@/lib/field/asking';
import { useFieldRuns, useGuestFlow } from '@/lib/field/stats';
import { flowWith, HOLDS, numbersIn, numbersOf, partsOf, spelt, within } from '@/lib/flowLine';
import { hasFlow, writeAddress } from '@/lib/linkedFlow';

/** Pixels that a hand moves for one step of a number. */
const PACE = 3;
/** Steps that the long keys take. */
const LONG = 10;
const KEYS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: LONG, PageDown: -LONG };

type Outcome = { kind: 'own' } | { kind: 'proved'; ms: number; after: number } | { kind: 'refused' } | { kind: 'foreign' } | { kind: 'broken' };

const loadCompiler = () => import('@/lib/trace/law');

/** The line of code that the field runs on, with its numbers to be pulled. Each time the site's compiler rewrites both of its shaders. */
export default function FieldLine({ line }: { line: string }) {
  const runs = useFieldRuns();
  const guest = useGuestFlow();
  const parts = partsOf(line);
  const own = numbersOf(line);
  const [numbers, setNumbers] = useState(own);
  const [held, setHeld] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'own' });
  const grip = useRef<{ x: number; value: number } | null>(null);
  /** What is to be compiled next, while something else is being compiled. */
  const next = useRef<number[] | null>(null);
  const isBusy = useRef(false);
  /** The link of the flow that was put in force from here, to be told from one that somebody brought. */
  const mine = useRef<string | null>(null);
  const code = useRef<HTMLParagraphElement>(null);
  /** The way back takes its own button away, so whoever pressed it with a key goes on at the first number. */
  const isLost = useRef(false);

  useEffect(() => {
    if (!isLost.current || outcome.kind !== 'own') return;
    isLost.current = false;
    code.current?.querySelector<HTMLElement>('[role="slider"]')?.focus();
  }, [outcome]);
  useEffect(() => {
    // By now the flow of a link would be known, if it were one.
    if (runs && !mine.current && hasFlow()) setOutcome({ kind: 'broken' });
  }, [runs]);

  useEffect(() => {
    if (guest === mine.current) return;
    let isStale = false;
    mine.current = guest;
    if (!guest) return;
    void loadCompiler().then(({ fromHash }) => {
      if (isStale) return;
      const brought = numbersIn(line, fromHash(guest)?.body ?? '');
      if (brought) setNumbers(brought);
      setOutcome({ kind: brought ? 'own' : 'foreign' });
    });
    return () => {
      isStale = true;
    };
  }, [guest, line]);

  async function enact(wanted: number[]) {
    next.current = wanted;
    if (isBusy.current) return;
    isBusy.current = true;
    while (next.current) {
      const now: number[] = next.current;
      next.current = null;
      const isOwn = now.every((value, i) => value === own[i]);
      try {
        const { enact: compile, SHIPPED, toHash } = await loadCompiler();
        const body = flowWith(line, now);
        const began = performance.now();
        const simulation = isOwn ? SHIPPED : compile(body, 'wgsl').source;
        const ms = performance.now() - began;
        const hash = isOwn ? '' : toHash(body, 'wgsl');
        const before = mine.current;
        mine.current = hash || null;
        const asked = performance.now();
        if (await askField({ simulation, hash })) {
          writeAddress(hash);
          setOutcome(isOwn ? { kind: 'own' } : { kind: 'proved', ms, after: performance.now() - asked });
        } else {
          mine.current = before;
          setOutcome({ kind: 'refused' });
        }
      } catch {
        setOutcome({ kind: 'refused' });
      }
    }
    isBusy.current = false;
  }

  const turn = (i: number, value: number) => {
    const settled = within(HOLDS[i], value);
    if (settled === numbers[i]) return;
    const wanted = numbers.with(i, settled);
    setNumbers(wanted);
    void enact(wanted);
  };
  const onKeyDown = (event: KeyboardEvent, i: number) => {
    const { least, most, step } = HOLDS[i];
    const to = event.key === 'Home' ? least : event.key === 'End' ? most : event.key in KEYS ? numbers[i] + KEYS[event.key] * step : null;
    if (to === null || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    turn(i, to);
  };
  const onPointerDown = (event: PointerEvent<HTMLElement>, i: number) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    grip.current = { x: event.clientX, value: numbers[i] };
    setHeld(i);
  };
  const onPointerMove = (event: PointerEvent, i: number) => {
    if (grip.current) turn(i, grip.current.value + Math.round((event.clientX - grip.current.x) / PACE) * HOLDS[i].step);
  };
  const letGo = () => {
    grip.current = null;
  };
  const putBack = () => {
    isLost.current = true;
    setNumbers(own);
    void enact(own);
  };

  const isForeign = outcome.kind === 'foreign';
  return (
    <div className="flow-line" data-live={runs}>
      <p ref={code} className="flow-line__code" onPointerEnter={() => void loadCompiler()} onFocus={() => void loadCompiler()}>
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < own.length && (runs && !isForeign ? (
              <span
                className="flow-line__number"
                style={{ '--digits': spelt(HOLDS[i].most, HOLDS[i]).length } as CSSProperties}
                role="slider"
                tabIndex={0}
                aria-label={HOLDS[i].means}
                aria-valuemin={HOLDS[i].least}
                aria-valuemax={HOLDS[i].most}
                aria-valuenow={numbers[i]}
                aria-describedby="flow-line-says"
                onPointerDown={(event) => onPointerDown(event, i)}
                onPointerMove={(event) => onPointerMove(event, i)}
                onPointerUp={letGo}
                onPointerCancel={letGo}
                onPointerEnter={() => setHeld(i)}
                onPointerLeave={() => !grip.current && setHeld(null)}
                onFocus={() => setHeld(i)}
                onBlur={() => setHeld(null)}
                onKeyDown={(event) => onKeyDown(event, i)}
              >
                {spelt(numbers[i], HOLDS[i])}
              </span>
            ) : spelt(numbers[i], HOLDS[i]))}
          </span>
        ))}
      </p>
      <p className="flow-line__says t-meta">
        <span id="flow-line-says">
          {!runs ? 'The line of code from which the field on this page follows.'
            : isForeign ? 'Another flow came with the link, and the field runs that one. This line is the site’s own.'
            : held !== null ? `This number is ${HOLDS[held].means}. Pull it.`
            : 'Every particle above follows this line. Pull one of its numbers.'}
        </span>
        <span role="status">
          {outcome.kind === 'proved' && <>Rewritten in WGSL and GLSL, and <Link href="/source/trace-faults" prefetch={false}>proved</Link> the same, in {Math.max(1, Math.round(outcome.ms))} ms. The GPU had it {Math.max(1, Math.round(outcome.after))} ms later.</>}
          {outcome.kind === 'broken' && 'The link brought a flow that cannot be read, so the field runs its own.'}
          {outcome.kind === 'refused' && 'This GPU would not take it. The last one goes on.'}
        </span>
        {(isForeign || numbers.some((value, i) => value !== own[i])) && <button type="button" onClick={putBack}>Put it back</button>}
      </p>
    </div>
  );
}
