import EdgeVerdict from '@/components/trace/EdgeVerdict';
import type { Cause, Edge } from '@/lib/trace/edges';
import type { Inquiry } from '@/lib/trace/inquiry';

/** The lines that make an edge, each once. */
export const linesOf = ({ causes }: { causes: Cause[] }, lineOf: (at: number) => number) => [...new Set(causes.map(({ start }) => lineOf(start)))].sort((a, b) => a - b);

type Shown = {
  inquiry: Inquiry | null;
  chosen: Edge | null;
  /** The one line whose edges count, or null for all. */
  only: number | null;
  lineOf: (at: number) => number;
};

/** Where an edge is on the picture, from 0 to 1, y down. */
const placeOf = ({ place }: Edge, { moment }: Inquiry) => [(place[0] + 0.5) / moment.width, 1 - (place[1] + 0.5) / moment.height] as const;

/** On each edge of the picture, the number of the line that makes it. The text below says the same to those who cannot see it. */
export function EdgeTags({ inquiry, chosen, only, lineOf }: Shown) {
  return inquiry?.edges.map((edge, i) => {
    const lines = linesOf(edge, lineOf);
    const [x, y] = placeOf(edge, inquiry);
    return (
      <span
        key={i}
        className="edge-tag"
        aria-hidden="true"
        data-kind={edge.kind}
        data-chosen={edge === chosen || undefined}
        data-faded={(only !== null && !lines.includes(only)) || undefined}
        style={{ '--x': `${x * 100}%`, '--y': `${y * 100}%` } as React.CSSProperties}
      >
        {edge.kind === 'found' ? lines.join('+') : edge.kind === 'steady' ? '' : '?'}
      </span>
    );
  });
}

/** `upper left`, `middle`: a third of the picture. */
const whereabouts = (x: number, y: number) => [['upper', 'middle', 'lower'][Math.floor(y * 3)], ['left', '', 'right'][Math.floor(x * 3)]].filter(Boolean).join(' ');

type EdgesProps = Shown & { source: string; playing: boolean; isMissed: boolean; onOnly: (line: number | null) => void };

/** Which lines make how many edges, and the reason for the chosen one. */
export default function Edges({ inquiry, chosen, only, lineOf, source, playing, isMissed, onOnly }: EdgesProps) {
  const tally = new Map<number, number>();
  for (const edge of inquiry?.edges ?? []) for (const line of linesOf(edge, lineOf)) tally.set(line, (tally.get(line) ?? 0) + 1);
  const most = [...tally].sort(([a, p], [b, q]) => q - p || a - b);
  const open = inquiry?.edges.filter(({ kind }) => kind === 'unknown' || kind === 'unseen').length ?? 0;
  const shown = inquiry?.edges.filter((edge) => only === null || linesOf(edge, lineOf).includes(only)) ?? [];
  return (
    <div className="edges">
      <div className="edges__lines">
        <span className="t-meta" id="edges-lines">Lines that make edges</span>
        <div className="law__buttons" role="group" aria-labelledby="edges-lines">
          {most.map(([line, times]) => (
            <button key={line} type="button" className="playground__reset t-meta" aria-pressed={only === line} aria-label={`Line ${line}, ${times} ${times > 1 ? 'edges' : 'edge'}`} onClick={() => onOnly(only === line ? null : line)}>
              {line} × {times}
            </button>
          ))}
        </div>
      </div>
      <p className="edges__verdict" aria-live="polite">
        {inquiry && chosen ? (
          <>
            <span className="t-meta">Edge {shown.indexOf(chosen) + 1} of {shown.length}, {whereabouts(...placeOf(chosen, inquiry))}</span>
            <EdgeVerdict edge={chosen} source={source} lines={linesOf(chosen, lineOf)} />
          </>
        ) : playing ? 'Pause, and the edges of the picture are put to the test.'
          : inquiry?.failed ? 'The edges could not be tried in this browser.'
          : !inquiry || inquiry.left ? 'Each edge is closed in on from both sides. Then one decision after the other is flipped, until it is gone.'
          : !inquiry.edges.length ? 'Nowhere does the colour change much from one pixel to the next.'
          : (
            <>
              <strong>{!tally.size ? 'No line was found to make an edge.' : tally.size === 1 ? 'One line makes all the edges that were explained.' : `${tally.size} lines make all the edges that were explained.`}</strong>{' '}
              {open > 0 && `${open} could not be. `}
              {isMissed ? 'Where you pointed, no two pixels differ by more than 5 shades of 256. ' : ''}
              {tally.size ? 'Choose a line, or an edge in the picture.' : open ? 'Choose one in the picture for the reason.' : 'Wherever the colour changes fast, it changes steadily.'}
            </>
          )}
      </p>
    </div>
  );
}
