import { useId, useState } from 'react';
import { spell, type Asked } from '@/components/silicon/chipState';
import type { Grounds, Run } from '@/silicon/logic/run';

type BecauseProps = {
  asked: Asked;
  run: Run;
  grounds: Grounds;
  /** Whether it is an input, which is as it is because somebody says so. */
  given: boolean;
  /** Whether anything is assumed about what goes in. */
  bound: boolean;
  onSet: (value: bigint) => void;
};

/** Why a value is what it is, or for an input a way to make it something else. */
export default function Because({ asked: { name, tick, wires, claim }, run, grounds: { needed, given: all }, given, bound, onSet }: BecauseProps) {
  const value = run.number(tick, wires);
  const free = `anything${bound ? ' that keeps to what is assumed' : ''}`;
  const subject = <strong>{claim ? `“${name}” ${value ? 'holds' : 'fails'}` : `${name} is ${spell(value, wires.length)}`} at tick {tick + 1}.</strong>;
  if (given) return (
    <div className="because">
      <p className="t-body">{subject} It goes in from outside, so it can be {free}.</p>
      {wires.length === 1
        ? <button type="button" className="button" onClick={() => onSet(1n - value)}>Make it {value ? '0' : '1'}</button>
        : <Another key={`${name},${tick},${value}`} value={value} top={(1n << BigInt(wires.length)) - 1n} onSet={onSet} />}
    </div>
  );
  return (
    <p className="because t-body">
      {subject}{' '}
      {needed === 0
        ? 'Nothing that went in has a part in it: it follows from the way the chip begins.'
        : needed === all
          ? all === 1 ? 'The only bit that went in until then has a part in it.' : `Every one of the ${all} bits that went in until then has a part in it.`
          : `Of the ${all} bits that went in until then, ${needed === 1 ? 'the one that is lit settles it' : `the ${needed} that are lit settle it`}. The others could be ${free}.`}
    </p>
  );
}

function Another({ value, top, onSet }: { value: bigint; top: bigint; onSet: (value: bigint) => void }) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  const read = /^\s*(\d+|0x[0-9a-f]+)\s*$/i.test(draft) ? BigInt(draft.trim()) : null;
  const fits = read !== null && read <= top;
  return (
    <form className="because__set" onSubmit={(event) => { event.preventDefault(); if (fits) onSet(read); }}>
      <label className="t-meta" htmlFor={id}>Make it</label>
      <input id={id} value={draft} inputMode="numeric" autoComplete="off" aria-invalid={!fits} onChange={(event) => setDraft(event.target.value)} />
      <button type="submit" className="button" disabled={!fits || read === value}>Run again</button>
      <span className="t-meta" role="status">{!fits && `A number from 0 to ${top} goes in here.`}</span>
    </form>
  );
}
