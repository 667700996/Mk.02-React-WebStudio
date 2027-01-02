import { useId, useState } from 'react';
import { readNumber, shown } from '@/compile/answer';
import { nodeAt, type Graph } from '@/compile/graph/graph';

type NumbersProps = {
  graph: Graph;
  values: readonly bigint[];
  onChange: (values: bigint[]) => void;
};

/** A field for what goes in. What is being written is no number yet, and until it is one, the last one counts. */
function NumberField({ name, type, value, onChange }: { name: string; type: Graph['result']; value: bigint; onChange: (value: bigint) => void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const wrong = draft !== null && readNumber(draft, type) === null;
  return (
    <div className="numbers__one">
      <label htmlFor={id}><span>{name}</span> <span className="t-meta">{type}</span></label>
      <input
        id={id}
        inputMode={type === 'bool' ? 'text' : 'numeric'}
        autoComplete="off"
        value={draft ?? shown(value, type)}
        aria-invalid={wrong}
        aria-describedby={wrong ? `${id}-wrong` : undefined}
        onChange={({ target }) => {
          setDraft(target.value);
          const read = readNumber(target.value, type);
          if (read !== null) onChange(read);
        }}
        onBlur={() => setDraft(null)}
      />
      {wrong && <span className="t-meta" id={`${id}-wrong`} role="status">{type === 'bool' ? 'true or false' : `no number of ${type}`}</span>}
    </div>
  );
}

/** What the function is run with. */
export default function Numbers({ graph, values, onChange }: NumbersProps) {
  return (
    <fieldset className="numbers">
      <legend className="t-meta">{graph.inputs.length ? 'Run it with' : 'Nothing goes into it'}</legend>
      {graph.inputs.map((id, i) => {
        const { name, type } = nodeAt(graph, id);
        return <NumberField key={`${name} ${type}`} name={name!} type={type} value={values[i]} onChange={(value) => onChange(values.with(i, value))} />;
      })}
    </fieldset>
  );
}
