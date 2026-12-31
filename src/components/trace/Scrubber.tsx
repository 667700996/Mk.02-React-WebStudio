type ScrubberProps = {
  id: string;
  label: string;
  value: number;
  most: number;
  disabled?: boolean;
  /** What is said for a value, beyond its place. */
  says?: string;
  /** What stands beside it instead of its place. */
  shown?: string;
  /** There is nothing to choose. Its room is kept. */
  idle?: boolean;
  onMove: (value: number) => void;
};

/** A slider over the steps of a run, with its place beside it. */
export default function Scrubber({ id, label, value, most, disabled = most < 2, says, shown, idle, onMove }: ScrubberProps) {
  return (
    <div className="control trace__scrub" data-idle={idle || undefined}>
      <label htmlFor={id} className="t-meta">{label}</label>
      <input
        id={id}
        type="range"
        min={1}
        max={Math.max(1, most)}
        value={Math.max(1, value)}
        disabled={disabled}
        aria-valuetext={shown ? says : `${value} of ${most}${says ? `, ${says}` : ''}`}
        style={{ '--progress': `${most > 1 ? ((value - 1) / (most - 1)) * 100 : 0}%` } as React.CSSProperties}
        onChange={(event) => onMove(Number(event.target.value))}
      />
      <output htmlFor={id} className="t-meta">{shown ?? `${value} / ${most}`}</output>
    </div>
  );
}
