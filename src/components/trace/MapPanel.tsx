import Choices from '@/components/trace/Choices';
import type { Mapped } from '@/components/trace/useValueMap';
import { formatValue } from '@/lib/trace/annotate';
import type { Reading } from '@/lib/trace/map';

type PanelProps = { mapped: Mapped; reading: Reading | null; first: Reading | null; onComponent: (component: number) => void };

const LETTERS = [['0', 'x'], ['1', 'y'], ['2', 'z'], ['3', 'w']] as const;
const text = (value: number) => formatValue([value], { scalar: 'f32' });

/** What the map shows, and where the followed particle stands between its lowest and highest ground. */
export default function MapPanel({ mapped, reading, first, onComponent }: PanelProps) {
  const [low, high] = reading?.range ?? [0, 0];
  const here = reading?.here ?? null;
  const place = here === null || high <= low ? null : Math.max(0, Math.min(1, (here - low) / (high - low)));

  return (
    <div className="map">
      <p className="visually-hidden" role="status">
        {first && `Line ${mapped.line} is mapped. ${first.range ? `It goes from ${text(first.range[0])} to ${text(first.range[1])}` : 'No place comes to it'}, and ${first.here === null ? 'is never computed' : `is ${text(first.here)}`} where your particle is.`}
      </p>
      <div className="map__of">
        <p><span className="t-meta">Line {mapped.line}, everywhere · {mapped.chain}</span><code>{mapped.text}</code></p>
        {mapped.size > 1 && (
          <Choices label="Component" options={LETTERS.slice(0, mapped.size)} value={String(mapped.component) as '0'} onChoose={(value) => onComponent(Number(value))} />
        )}
      </div>
      <div className="map__scale" aria-hidden="true">{place !== null && <i style={{ left: `${place * 100}%` }} />}</div>
      <dl className="map__range">
        <div><dt className="t-meta">Lowest found</dt><dd>{reading?.range ? text(low) : '—'}</dd></div>
        <div><dt className="t-meta">Where your particle is</dt><dd>{here === null ? (reading ? 'never computed' : '—') : text(here)}</dd></div>
        <div><dt className="t-meta">Highest found</dt><dd>{reading?.range ? text(high) : '—'}</dd></div>
      </dl>
      <p className="map__key t-meta">
        {reading?.range && low === high ? 'It is the same everywhere.' : 'On the orange line a particle would get the same number as yours. Ruled ground: the program never comes to this statement there.'}
      </p>
    </div>
  );
}
