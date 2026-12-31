import type { Row } from '@/components/trace/useLimits';
import { formatValue } from '@/lib/trace/annotate';

const number = (value: number) => formatValue([value], { scalar: 'f32' });
const LETTERS = ['x', 'y', 'z', 'w'];

/** The limits of one statement in words, and how much of the room between them has been seen in use. */
export default function Within({ row: { ranges, scalar }, line, seen }: { row: Row; line: number; seen: Array<readonly [number, number] | null> }) {
  const fixed = ranges.every(({ low, high }) => low === high);
  if (fixed) return <p><strong>Line {line} is always {formatValue(ranges.map(({ low }) => low), { scalar })}</strong>, whatever comes in.</p>;
  if (scalar === 'bool') return <p><strong>Line {line} can turn out either way.</strong> {seen[0] && (seen[0][0] === seen[0][1] ? `Of the particles that were seen, it was ${seen[0][0] ? 'true' : 'false'} for all.` : 'Both have been seen.')}</p>;
  if (ranges.some(({ low }) => !Number.isFinite(low))) return <p><strong>Line {line} has no limits.</strong> It can be anything, and no number at all.</p>;
  return (
    <p>
      <strong>Line {line} cannot get past its limits.</strong>{' '}
      {ranges.map(({ low, high }, k) => (
        <span key={k}>
          {k > 0 && '; '}
          {ranges.length > 1 && <code>{LETTERS[k]}</code>} {number(low)} to {number(high)}
          {seen[k] ? `, seen ${number(seen[k][0])} to ${number(seen[k][1])}` : ', not seen yet'}
        </span>
      ))}.
    </p>
  );
}
