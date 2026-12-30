'use client';

import { useId, useState } from 'react';
import AxiomArtwork, { chains } from '@/components/artwork/AxiomArtwork';
import FluxArtwork, { fluxDefaults, type FluxParams } from '@/components/artwork/FluxArtwork';
import HaloArtwork, { haloDefaults, type HaloParams } from '@/components/artwork/HaloArtwork';

type RangeProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
};

function Range({ label, value, min, max, step, format, onChange }: RangeProps) {
  const id = useId();
  const progress = ((value - min) / (max - min)) * 100;
  return (
    <div className="control">
      <label htmlFor={id} className="t-meta">{label}</label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        style={{ '--progress': `${progress}%` } as React.CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output htmlFor={id} className="t-meta">{format(value)}</output>
    </div>
  );
}

function Reset({ onReset, dirty }: { onReset: () => void; dirty: boolean }) {
  return (
    <button type="button" className="playground__reset t-meta" onClick={onReset} disabled={!dirty}>
      Reset
    </button>
  );
}

function HaloPlayground() {
  const [params, setParams] = useState<HaloParams>(haloDefaults);
  const set = (patch: Partial<HaloParams>) => setParams((current) => ({ ...current, ...patch }));
  return (
    <>
      <HaloArtwork params={params} />
      <div className="playground__controls">
        <Range label="Inclination" value={params.inclination} min={0.08} max={0.62} step={0.01}
          format={(v) => `${Math.round(Math.acos(v) * (180 / Math.PI))}°`} onChange={(inclination) => set({ inclination })} />
        <Range label="Time scale" value={params.timeScale} min={0} max={4} step={0.1}
          format={(v) => `${v.toFixed(1)}×`} onChange={(timeScale) => set({ timeScale })} />
        <Reset onReset={() => setParams(haloDefaults)} dirty={params !== haloDefaults} />
      </div>
    </>
  );
}

function FluxPlayground() {
  const [params, setParams] = useState<FluxParams>(fluxDefaults);
  const set = (patch: Partial<FluxParams>) => setParams((current) => ({ ...current, ...patch }));
  return (
    <>
      <FluxArtwork params={params} />
      <div className="playground__controls">
        <Range label="Tempo" value={params.tempo} min={0} max={4} step={0.05}
          format={(v) => `${v.toFixed(2)} rad/s`} onChange={(tempo) => set({ tempo })} />
        <Range label="Amplitude" value={params.amplitude} min={0} max={1} step={0.01}
          format={(v) => `wght ${Math.round(500 - 400 * v)}–${Math.round(500 + 400 * v)}`} onChange={(amplitude) => set({ amplitude })} />
        <Range label="Phase" value={params.phase} min={0} max={2} step={0.01}
          format={(v) => `${v.toFixed(2)} rad`} onChange={(phase) => set({ phase })} />
        <Reset onReset={() => setParams(fluxDefaults)} dirty={params !== fluxDefaults} />
      </div>
    </>
  );
}

function AxiomPlayground() {
  const [source, setSource] = useState(2);
  const [autoplay, setAutoplay] = useState(true);
  const confidence = chains.find((chain) => chain.source === source)?.confidence ?? 0;

  return (
    <>
      <AxiomArtwork source={source} onSourceChange={setSource} autoplay={autoplay} />
      <div className="playground__controls">
        <div className="control control--choices" role="radiogroup" aria-label="Trace a source">
          <span className="t-meta">Trace source</span>
          <div
            className="choices"
            onKeyDown={(event) => {
              const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
              if (!step) return;
              event.preventDefault();
              const next = (source + step + chains.length) % chains.length;
              setSource(next);
              setAutoplay(false);
              event.currentTarget.querySelector<HTMLButtonElement>(`[data-source="${next}"]`)?.focus();
            }}
          >
            {chains
              .map((chain) => chain.source)
              .sort((a, b) => a - b)
              .map((index) => (
                <button
                  key={index}
                  type="button"
                  role="radio"
                  aria-checked={index === source}
                  tabIndex={index === source ? 0 : -1}
                  data-source={index}
                  onClick={() => {
                    setSource(index);
                    setAutoplay(false);
                  }}
                >
                  {String(index + 1).padStart(2, '0')}
                </button>
              ))}
          </div>
          <output className="t-meta" aria-live="polite">confidence {confidence.toFixed(2)}</output>
        </div>
        <label className="control control--toggle">
          <input type="checkbox" checked={autoplay} onChange={(event) => setAutoplay(event.target.checked)} />
          <span className="t-meta">Auto-trace</span>
        </label>
      </div>
    </>
  );
}

const playgrounds: Record<string, React.ComponentType> = {
  halo: HaloPlayground,
  flux: FluxPlayground,
  axiom: AxiomPlayground,
};

/** The case-study artwork, with its parameters exposed as instruments. */
export default function ArtworkPlayground({ slug }: { slug: string }) {
  const Playground = playgrounds[slug];
  if (!Playground) return null;
  return (
    <figure className="playground">
      <Playground />
      <figcaption className="t-meta playground__caption">
        Interactive study — drag across it, or adjust the parameters. Runs only while visible; pauses for reduced
        motion.
      </figcaption>
    </figure>
  );
}
