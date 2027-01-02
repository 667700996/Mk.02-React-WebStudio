import type { CSSProperties, FormEvent, RefObject } from 'react';
import Icon from '@/components/Icon';
import { many } from '@/ground/plural';
import type { View } from '@/mirror/trial/record';
import type { ViewThen } from '@/mirror/whatif/whatif';

const inFull = (value: number) => value.toLocaleString('en-US');

/** Goes through everything that happened: step by step, from one time to the next that a line runs, or to any moment at once. */
export function RunControl({ view, range, line, field, isElsewhere, onSeek, onLook }: {
  view: View;
  range: { from: number; to: number };
  line: number | undefined;
  field: RefObject<HTMLInputElement | null>;
  /** Whether the bar shows something that this page never saw. */
  isElsewhere: boolean;
  onSeek: (way: 1 | -1, line?: number) => void;
  onLook: (moment: number) => void;
}) {
  const onLine = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const wanted = Number(new FormData(event.currentTarget).get('line'));
    if (wanted) onSeek(1, wanted);
    field.current?.select();
  };
  return (
    <div className="control run-bar__control">
      <div>
        <button type="button" aria-disabled={view.isFirst} onClick={() => onSeek(-1)}><Icon name="arrow-left" /> Back</button>
        <button type="button" aria-disabled={view.isLast} onClick={() => onSeek(1)}>Step <Icon name="arrow-right" /></button>
        <button type="button" aria-disabled={view.isLastTime} onClick={() => !view.isLastTime && onSeek(1, view.here.line)}>This line again</button>
      </div>
      <input
        type="range"
        aria-label="Moment of the run"
        aria-valuetext={`Line ${view.here.line}: ${view.here.code} is ${view.here.text || 'done'}`}
        min={range.from}
        max={range.to}
        value={view.moment}
        style={{ '--progress': `${((view.moment - range.from) / Math.max(1, range.to - range.from)) * 100}%` } as CSSProperties}
        onChange={(event) => onLook(Number(event.target.value))}
      />
      <form className="run-bar__line t-meta" onSubmit={onLine}>
        <label>Line <input ref={field} name="line" inputMode="numeric" autoComplete="off" defaultValue={line} title="Enter another line to go there" onFocus={(event) => event.target.select()} /></label>
      </form>
      <output className="run-bar__time t-meta">{!isElsewhere && `time ${inFull(view.time)} of ${inFull(view.times)}`}</output>
    </div>
  );
}

/** In a changed run only those moments are of interest at which something is not as it was. */
export function DifferenceControl({ view: { difference }, count, onGo }: { view: ViewThen; count: number; onGo: (way: 1 | -1) => void }) {
  const [isFirst, isLast] = [difference === 1 || !count, difference === count];
  return (
    <div className="control run-bar__control">
      <div>
        <button type="button" aria-disabled={isFirst} onClick={() => !isFirst && onGo(-1)}><Icon name="arrow-left" /> Back</button>
        <button type="button" aria-disabled={isLast} onClick={() => !isLast && onGo(1)}>Next difference <Icon name="arrow-right" /></button>
      </div>
      <output className="run-bar__time t-meta">{count > 0 && (difference ? `${inFull(difference)} of ${inFull(count)}` : many(count, 'difference'))}</output>
    </div>
  );
}
