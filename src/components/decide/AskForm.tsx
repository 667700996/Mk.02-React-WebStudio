import { Fragment, useId } from 'react';
import Choices from '@/components/trace/Choices';
import { BOUNDS, isHard, type Ask } from '@/decide/asks';

type Kind = Ask['kind'];

const KINDS: ReadonlyArray<readonly [Kind, string]> = [
  ['sum', 'Two adders'], ['party', 'Guests'], ['schur', 'Sums'], ['dominoes', 'Dominoes'],
  ['factors', 'Factors'], ['spaced', 'Even steps'], ['pythagoras', 'Right triangles'], ['text', 'Your own'],
];

/** A question of each kind to begin with, large enough that nobody would try all cases. */
const FIRST: { [K in Kind]: Extract<Ask, { kind: K }> } = {
  factors: { kind: 'factors', n: 1048573 },
  party: { kind: 'party', people: 9, friends: 3, strangers: 4 },
  spaced: { kind: 'spaced', n: 35, length: 4 },
  schur: { kind: 'schur', n: 44, colours: 4 },
  pythagoras: { kind: 'pythagoras', n: 3000 },
  dominoes: { kind: 'dominoes', side: 8, apart: true },
  sum: { kind: 'sum', width: 16 },
  text: { kind: 'text', text: 'c Three guests, two chairs.\nc Variables: 1 2 are guest A on chair 1 or 2, 3 4 guest B, 5 6 guest C.\np cnf 6 9\n1 2 0\n3 4 0\n5 6 0\n-1 -3 0\n-1 -5 0\n-3 -5 0\n-2 -4 0\n-2 -6 0\n-4 -6 0\n' },
};

/** The sentence of each question. What stands in braces can be changed. */
const SENTENCES: Record<Exclude<Kind, 'text'>, string> = {
  factors: 'Is {n} the product of two whole numbers above 1?',
  party: 'Can {people} guests be invited so that no {friends} all know each other and no {strangers} are all strangers?',
  spaced: 'Can the numbers from 1 to {n} get two colours, so that no {length} at equal distances are of one colour?',
  schur: 'Can the numbers from 1 to {n} get {colours} colours, so that a\u00a0+\u00a0b\u00a0=\u00a0c is never of one colour?',
  pythagoras: 'Can the numbers from 1 to {n} get two colours, so that a²\u00a0+\u00a0b²\u00a0=\u00a0c² is never of one colour?',
  dominoes: 'Can dominoes cover a board of {side} by {side}, if two corners {apart} are missing?',
  sum: 'Two circuits add three numbers of {width} bits, one as (a\u00a0+\u00a0b)\u00a0+\u00a0c and one as a\u00a0+\u00a0(b\u00a0+\u00a0c). Can they ever differ?',
};

const NAMES: Record<string, string> = {
  n: 'Number', people: 'Guests', friends: 'Friends', strangers: 'Strangers', length: 'How many', colours: 'Colours', side: 'Side', width: 'Bits',
};

type AskFormProps = {
  ask: Ask;
  /** A word on the question, shown beside the button. */
  aside: string;
  onChange: (ask: Ask) => void;
  onAsk: (ask: Ask) => void;
};

/** A question as a sentence whose numbers can be changed. */
export default function AskForm({ ask, aside, onChange, onAsk }: AskFormProps) {
  const id = useId();
  const set = (name: string, value: number | boolean | string) => onChange({ ...ask, [name]: value } as Ask);

  function field(name: string, first: boolean) {
    const values = ask as unknown as Record<string, number>;
    if (name === 'apart') {
      return (
        <select aria-label="Which corners" value={String(values.apart)} onChange={(event) => set('apart', event.target.value === 'true')}>
          <option value="true">on a diagonal</option>
          <option value="false">of one edge</option>
        </select>
      );
    }
    // The side of the board is named twice and set once.
    if (!first) return <span>{values[name]}</span>;
    const [least, most] = (BOUNDS[ask.kind as keyof typeof BOUNDS] as Record<string, readonly [number, number]>)[name];
    return (
      <input
        type="number"
        required
        aria-label={NAMES[name]}
        min={least}
        max={most}
        value={Number.isNaN(values[name]) ? '' : values[name]}
        style={{ '--digits': Math.max(1, String(values[name]).length) } as React.CSSProperties}
        onChange={(event) => set(name, event.target.valueAsNumber)}
      />
    );
  }

  return (
    <form
      className="decide-ask"
      onSubmit={(event) => {
        event.preventDefault();
        onAsk(ask);
      }}
    >
      <Choices label="Question" options={KINDS} value={ask.kind} onChoose={(kind) => {
        onChange(FIRST[kind]);
        onAsk(FIRST[kind]);
      }} />
      {ask.kind === 'text' ? (
        <div className="decide-ask__own">
          <label htmlFor={id} className="t-body">Clauses in the DIMACS form that all solvers read. Each line names variables, a minus means “not”, and 0 ends the clause.</label>
          <textarea id={id} required value={ask.text} spellCheck={false} rows={8} onChange={(event) => set('text', event.target.value)} />
        </div>
      ) : (
        <p className="decide-ask__sentence t-h3">
          {SENTENCES[ask.kind].split(/[{}]/).map((part, i, all) => (
            <Fragment key={i}>{i % 2 ? field(part, all.indexOf(part) === i) : part}</Fragment>
          ))}
        </p>
      )}
      <div className="decide-ask__go">
        <button type="submit" className="button button--solid">Ask</button>
        <p className="t-meta" role="status">{aside}{isHard(ask) && ' This one can keep the search busy for minutes, and it may give up.'}</p>
      </div>
    </form>
  );
}

export const FIRST_ASK: Ask = FIRST.sum;
