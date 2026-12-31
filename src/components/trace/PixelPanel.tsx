'use client';

import { useEffect, useRef } from 'react';
import type { PixelWindow } from '@/lib/field/read';
import { comparePictures, type PixelEvent } from '@/lib/trace/picture';
import type { PixelReport } from '@/lib/trace/session';
import { count } from '@/lib/trace/annotate';

const css = ([r, g, b, a]: readonly number[]) => (a ? `rgb(${(r / a) * 255} ${(g / a) * 255} ${(b / a) * 255} / ${a / 255})` : 'transparent');

/** A few pixels of the canvas, large. The bytes are premultiplied; a canvas wants them otherwise. */
function Loupe({ title, pixels, window: { x, y, width, height }, asked }: { title: string; pixels: Uint8Array | null; window: PixelWindow; asked: { x: number; y: number } }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = ref.current!.getContext('2d')!;
    context.clearRect(0, 0, width, height);
    for (let i = 0; pixels && i < width * height; i++) {
      context.fillStyle = css([...pixels.subarray(i * 4, i * 4 + 4)]);
      context.fillRect(i % width, Math.floor(i / width), 1, 1);
    }
  }, [pixels, width, height]);

  return (
    <figure>
      <div className="pixel__loupe">
        <canvas ref={ref} width={width} height={height} aria-hidden="true" />
        <i style={{ left: `${((asked.x - x) / width) * 100}%`, top: `${((asked.y - y) / height) * 100}%`, width: `${100 / width}%`, height: `${100 / height}%` }} />
      </div>
      <figcaption className="t-meta">{title}</figcaption>
    </figure>
  );
}

type PanelProps = {
  report: PixelReport;
  gpu: Uint8Array | null;
  hasGpu: boolean;
  chosen: PixelEvent | null;
  onChoose: (event: PixelEvent) => void;
  onFollow: (particle: number) => void;
};

/** One pixel: how the canvas has it, how the interpreter makes it, and the particles whose ink it is. */
export default function PixelPanel({ report, gpu, hasGpu, chosen, onChoose, onFollow }: PanelProps) {
  const { events, frame, window, pixels } = report;
  const score = gpu && comparePictures(pixels, gpu);
  const laid = events.filter((event) => event.particle !== null).sort((a, b) => b.share - a.share);
  const dimmed = events.filter((event) => event.particle === null);
  const lastDim = dimmed.at(-1);
  const ago = (event: PixelEvent) => (frame === event.frame ? 'in this frame' : frame - event.frame === 1 ? '1 frame ago' : `${frame - event.frame} frames ago`);
  const latest = events.at(-1)?.after ?? [0, 0, 0, 0];

  return (
    <div className="pixel">
      <div className="pixel__pair">
        <Loupe title={hasGpu ? 'On the GPU' : 'On the canvas'} pixels={gpu} window={window} asked={report} />
        <Loupe title="Redrawn on the CPU" pixels={pixels} window={window} asked={report} />
        <dl>
          <div>
            <dt className="t-meta">Pixels identical</dt>
            <dd>{score ? `${count(score.identical)} / ${count(score.pixels)}` : '—'}</dd>
          </div>
          <div>
            <dt className="t-meta">This one: colour × opacity, opacity</dt>
            <dd>{latest.join(' ')}</dd>
          </div>
        </dl>
      </div>

      {laid.length ? (
        <>
          <ol className="pixel__events" aria-label="Whose ink this pixel holds">
            {laid.slice(0, 5).map((event) => (
              <li key={`${event.frame}-${event.particle}`}>
                <button type="button" aria-pressed={event === chosen} onClick={() => onChoose(event)}>
                  <span>Particle {count(event.particle!)}</span>
                  <span>{ago(event)}</span>
                  <i style={{ '--share': event.share } as React.CSSProperties} />
                  <span>{(event.share * 100).toFixed(0)}%</span>
                </button>
              </li>
            ))}
            {lastDim && (
              <li>
                <button type="button" aria-pressed={chosen?.particle === null} onClick={() => onChoose(lastDim)}>
                  <span>Dimmed</span>
                  <span>{dimmed.length === 1 ? 'once' : `${dimmed.length} times`}</span>
                </button>
              </li>
            )}
          </ol>
          <p className="t-meta pixel__more">
            {laid.length > 5 && `And ${laid.length - 5} more. `}
            {chosen && chosen.particle !== null && (
              <button type="button" className="playground__reset" onClick={() => onFollow(chosen.particle!)}>
                Follow particle {count(chosen.particle)}
              </button>
            )}
          </p>
        </>
      ) : (
        <p className="t-meta">Nothing has crossed this part of the picture lately. Choose a pixel with ink in it.</p>
      )}
    </div>
  );
}
