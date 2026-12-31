import { count, formatValue } from '@/lib/trace/annotate';
import type { Cause, Edge } from '@/lib/trace/edges';

/** Causes that are written out. */
const MOST = 3;

/** The text of a decision, on one line and without the brackets around it. */
const spelled = (source: string, { start, end }: Cause) => source.slice(start, end).replace(/\s+/g, ' ').replace(/^\((.*)\)$/, (whole, inner: string) => (/^[^()]*(?:\([^()]*\)[^()]*)*$/.test(inner) ? inner : whole));
const listed = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]);

type VerdictProps = {
  edge: Edge;
  source: string;
  /** The lines that make it. */
  lines: number[];
};

/** What came out about one edge, in a few sentences. */
export default function EdgeVerdict({ edge, source, lines }: VerdictProps) {
  const { kind, causes, apart, leap, flipped } = edge;
  const change = `${Math.round(leap * 100)}%`;
  const near = `1/${count(Math.round(1 / apart))} of a pixel`;
  switch (kind) {
    case 'steady': return <><strong>No edge.</strong> The colour changes by {change} from one pixel to the next, but steadily: between two places {near} apart there is no leap.</>;
    case 'unseen': return <><strong>Only on your GPU.</strong> The picture changes by {change} here, and the interpreter’s does not. The two compute something differently, as they may with a random number made of <code>sin</code>.</>;
    case 'unknown': return <><strong>Not explained.</strong> There is a leap, but {flipped ? `with ${flipped === 1 ? 'one decision' : `up to ${flipped} decisions`} flipped the colour of the other side has not come.` : 'no decision was found that differs between its sides.'}</>;
  }
  return (
    <>
      <strong>{lines.length > 1 ? 'Lines' : 'Line'} {listed(lines.map(String))} {lines.length > 1 ? 'make' : 'makes'} this edge.</strong>{' '}
      {causes.slice(0, MOST).map((cause, i) => (
        <span key={i}>
          {i > 0 && ', '}<code>{spelled(source, cause)}</code> is {cause.here ? formatValue(cause.here, cause.type) : 'never asked'} on this side{i === 0 && `, and ${near} away it is`}{i > 0 && ' and'} {formatValue(cause.there, cause.type)}{i > 0 && ' on the other'}
        </span>
      ))}
      {causes.length > MOST && `, and ${causes.length - MOST} more`}
      {'. '}
      {causes.length > 1 ? `Only with all ${causes.length} decisions flipped does this side get the colour of the other.` : 'Flip that alone, and this side gets the colour of the other.'}
    </>
  );
}
