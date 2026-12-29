type ChoicesProps<T extends string> = {
  label: string;
  options: ReadonlyArray<readonly [value: T, label: string]>;
  value: T;
  onChoose: (value: T) => void;
};

/** One of a few, as a radio group: a single tab stop, with the arrow keys moving inside it. */
export default function Choices<T extends string>({ label, options, value, onChoose }: ChoicesProps<T>) {
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {options.map(([option, text], index) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          tabIndex={value === option ? 0 : -1}
          onClick={() => onChoose(option)}
          onKeyDown={(event) => {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            const next = (index + step + options.length) % options.length;
            (event.currentTarget.parentElement!.children[next] as HTMLButtonElement).focus();
            onChoose(options[next][0]);
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
