import { HORIZON, type RingReading } from '@/components/trace/useFolds';
import type { FoldsReading } from '@/lib/trace/folds';

type PanelProps = { horizon: number; reading: FoldsReading | null; ring: RingReading | null; onHorizon: (seconds: number) => void };

const times = (value: number) => !Number.isFinite(value) ? '—' : `×${value < 10 ? value.toFixed(1) : Math.round(value).toLocaleString('en-US')}`;

/** How far ahead the folds look, how strongly the flow tears, and how the ring is getting on. */
export default function FoldsPanel({ horizon, reading, ring, onHorizon }: PanelProps) {
  const settled = ring && ring.age >= ring.seconds;
  return (
    <div className="map">
      <div className="control">
        <label className="t-meta" htmlFor="folds-horizon">Look ahead</label>
        <input
          id="folds-horizon"
          type="range"
          min={HORIZON.min}
          max={HORIZON.max}
          step={1}
          value={horizon}
          aria-valuetext={`${horizon} seconds`}
          style={{ '--progress': `${((horizon - HORIZON.min) / (HORIZON.max - HORIZON.min)) * 100}%` } as React.CSSProperties}
          onChange={(event) => onHorizon(Number(event.target.value))}
        />
        <output className="t-meta" htmlFor="folds-horizon">{horizon} s</output>
      </div>
      <dl className="trace__proof">
        <div><dt className="t-meta">The ring will grow</dt><dd>{ring ? (ring.foretold ? times(ring.foretold) : '…') : '—'}</dd></div>
        <div><dt className="t-meta">{settled ? 'It grew' : 'So far'}</dt><dd>{ring ? times(ring.stretched) : '—'}</dd></div>
        <div><dt className="t-meta">Neighbours part, usually</dt><dd>{reading ? times(reading.usual) : '—'}</dd></div>
        <div><dt className="t-meta">The most found</dt><dd>{reading ? times(reading.most) : '—'}</dd></div>
      </dl>
      <p className="visually-hidden" role="status">{ring?.foretold && (settled ? `After ${ring.seconds} seconds the ring is ${times(ring.stretched)} as long. ${times(ring.foretold)} was foretold.` : `In ${ring.seconds} seconds the ring will be ${times(ring.foretold)} as long.`)}</p>
      <p className="map__key t-meta">Two particles that start on either side of a strong line will be far apart {horizon} seconds from now. Drop a ring on one, and see it pulled out as far as foretold.</p>
    </div>
  );
}
