import { useEffect, useRef, type ReactNode } from 'react';

type ChoicesProps<T extends string> = {
  label: string;
  options: ReadonlyArray<readonly [value: T, label: ReactNode]>;
  value: T;
  className?: string;
  onChoose: (value: T) => void;
};

/** One of a few, as a radio group: a single tab stop, with the arrow keys moving inside it. */
export default function Choices<T extends string>({ label, options, value, className = 'choices', onChoose }: ChoicesProps<T>) {
  const rowRef = useRef<HTMLDivElement>(null);
  // Where they stand in one row that is wider than the page, the one that is chosen stays in sight. Nothing else is moved.
  useEffect(() => {
    const row = rowRef.current!;
    const chosen = row.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!chosen || row.scrollWidth <= row.clientWidth) return;
    const left = chosen.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
    row.scrollLeft = left - (row.clientWidth - chosen.offsetWidth) / 2;
  }, [value]);
  return (
    <div className={className} role="radiogroup" aria-label={label} ref={rowRef}>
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
