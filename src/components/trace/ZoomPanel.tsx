import { useMemo } from 'react';
import Scrubber from '@/components/trace/Scrubber';
import { type Losses } from '@/lib/trace/digits';
import { CLOSEST, placesIn, type Part } from '@/lib/trace/loupe';

/** Steps of the slider for each time that the picture grows to twice its size. */
const STEPS = 2;
const DEEPEST = -Math.log2(CLOSEST) * STEPS;
/** Lines that are named, at most. */
const NAMED = 5;

export const times = (scale: number) => `× ${scale > 0.01 ? Number((1 / scale).toPrecision(3)) : Math.round(1 / scale).toLocaleString('en-US')}`;

type ZoomPanelProps = {
  /** Null until the shader is ready in 48 bits. */
  part: Part | null;
  /** Why it never will be. */
  refused: string | null;
  /** Pixels of the picture from left to right. */
  width: number;
  losses: Losses | null;
  /** The colour in 32 bits is right all the same. */
  harmless: boolean;
  split: number;
  /** The last look for something to go closer to found nothing. */
  smooth: boolean;
  lineOf: (at: number) => number;
  onShow: (part: Part) => void;
  onSplit: (share: number) => void;
  onDive: () => void;
  onBack: () => void;
  onLine: (at: number) => void;
};

/** How close one is, what 32 bits can still tell apart there, and which lines lose the digits. */
export default function ZoomPanel({ part, refused, width, losses, harmless, split, smooth, lineOf, onShow, onSplit, onDive, onBack, onLine }: ZoomPanelProps) {
  const depth = part ? Math.round(-Math.log2(part.scale) * STEPS) : 0;
  const few = useMemo(() => (part ? placesIn(part, width) : 0), [part, width]);
  const said = losses?.losses.slice(0, NAMED) ?? [];
  return (
    <div className="edges zoom">
      <Scrubber id="zoom-depth" label="Closer" value={depth + 1} most={DEEPEST + 1} disabled={!part} shown={times(part?.scale ?? 1)} says={times(part?.scale ?? 1)} onMove={(value) => part && onShow({ ...part, scale: 2 ** (-(value - 1) / STEPS) })} />
      <Scrubber id="zoom-split" label="32 | 48 bits" value={Math.round(split * 100) + 1} most={101} disabled={!part} shown={`${Math.round(split * 100)}%`} says={`${Math.round(split * 100)}% of the picture in 32 bits`} onMove={(value) => onSplit((value - 1) / 100)} />
      <p className="edges__verdict" aria-live="polite">
        {refused ? <><strong>No closer than this.</strong> {refused}</>
          : !part ? 'Your shader is written anew, with two floats wherever it says float.'
          : smooth ? <><strong>Nothing sharp is left in sight.</strong> The picture is smooth here, and closer it would only be smoother.</>
          : part.scale === 1 ? <><strong>Choose a place to go closer.</strong> Left of the seam the GPU computes in 32 bits, as your shader says. Right of it the same GPU computes the same shader in 48.</>
          : few < width ? <><strong>In 32 bits the {width.toLocaleString('en-US')} columns share {few === 1 ? 'one place' : `${few.toLocaleString('en-US')} places`}.</strong> In 48 each of them has its own. So the left side cannot show any more than that.</>
          : <><strong>In 32 bits each column still has a place of its own.</strong> Where the two sides differ, digits were lost on the way through the shader.</>}
      </p>
      <div className="edges__lines">
        {losses && <span className="t-meta" id="zoom-lines">{losses.parted !== null ? `Digits lost in 32 bits until line ${lineOf(losses.parted)}, which then decides otherwise${harmless ? ', and yet comes to the same colour' : ''}` : said.length ? 'Digits lost in 32 bits, at your pixel' : 'At your pixel 32 bits lose no digits worth a word'}</span>}
        {said.length > 0 && (
          <div className="law__buttons" role="group" aria-labelledby="zoom-lines">
            {said.map(({ start, lost }) => (
              <button key={start} type="button" className="playground__reset t-meta" aria-label={`Line ${lineOf(start)}: ${lost.toFixed(1)} digits`} onClick={() => onLine(start)}>
                line {lineOf(start)}<span className="drag__line"> −{lost.toFixed(1)} digits</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="law__buttons">
        <button type="button" className="playground__reset t-meta" disabled={!part || part.scale <= CLOSEST} onClick={onDive}>Closer to the detail</button>
        <button type="button" className="playground__reset t-meta" disabled={!part || part.scale === 1} onClick={onBack}>Back</button>
        <button type="button" className="playground__reset t-meta" disabled={!part || part.scale === 1} onClick={() => onShow({ x: 0.5, y: 0.5, scale: 1 })}>Whole picture</button>
      </div>
    </div>
  );
}

/** Where the 32 bits end and the 48 begin. */
export function Seam({ split }: { split: number }) {
  return (
    <span className="seam" aria-hidden="true" style={{ left: `${split * 100}%` }}>
      <b hidden={split < 0.22}>32 bits</b>
      <b hidden={split > 0.78}>48 bits</b>
    </span>
  );
}
