import { useLayoutEffect, useRef } from 'react';
import Pieces from '@/components/code/Pieces';
import { tokensOf } from '@/compile/language/syntax';
import type { Row } from '@/compile/text/living';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Milliseconds that a line takes to its new place, and between one line and the next. */
const [GLIDE, STAGGER] = [620, 9];
/** A line on its way covers the others, and what this step has changed covers all of them, so that it can be read all the time. */
const aboveFor = (state: Row['state']) => ({ background: 'var(--bg-raised)', zIndex: state === 'kept' || state === 'gone' ? 1 : 2 });
/** Lines for which room is kept at most. A longer listing may push down what is below it. */
const MOST_ROOM = 36;

type ListingProps = {
  rows: readonly Row[];
  /** Lines for which there should be room, even if there are fewer now. */
  room: number;
  label: string;
  /** How often each block was gone through with the numbers of the visitor. */
  counts: ReadonlyMap<number, number>;
};

/** Where a line stands. Its words are further in than its edge, by as many loops as it stands in. */
type Place = { top: number; left: number };
const shiftOf = (element: Element) => new DOMMatrixReadOnly(getComputedStyle(element).transform);

/** A program whose lines stay the same lines while it is changed. Each of them glides from where it stood before. */
export default function Listing({ rows, room, label, counts }: ListingProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const placesRef = useRef(new Map<string, Place>());
  const still = useReducedMotion();

  useLayoutEffect(() => {
    const before = placesRef.current;
    const now = new Map<string, Place>();
    const lines = rows.map(({ line: { key }, state, from }, i) => {
      const line = listRef.current!.children[i] as HTMLElement;
      const words = line.lastElementChild as HTMLElement;
      const place = { top: line.offsetTop, left: words.offsetLeft };
      now.set(key, place);
      // What is new comes out of the line that worked it out before.
      return { key, line, words, place, above: aboveFor(state), old: before.get(key) ?? (from ? before.get(from) : undefined) };
    });
    placesRef.current = now;
    if (still || !before.size) return;
    const playing = lines.flatMap(({ line, words, place, above, old }, i) => {
      const glide = (element: HTMLElement, from: Keyframe, to: Keyframe) =>
        element.animate([from, to], { duration: GLIDE, delay: Math.min(i, 24) * STAGGER, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' });
      if (!old) return [glide(line, { opacity: 0 }, { opacity: 1 })];
      return [
        ...(old.top === place.top ? [] : [glide(line, { transform: `translateY(${old.top - place.top}px)`, ...above }, { transform: 'none', ...above })]),
        ...(old.left === place.left ? [] : [glide(words, { transform: `translateX(${old.left - place.left}px)` }, { transform: 'none' })]),
      ];
    });
    return () => {
      // Whoever is still on the way goes on from where it is seen, and not from where it was going.
      for (const { key, line, words, place } of lines) if (line.isConnected) now.set(key, { top: place.top + shiftOf(line).m42, left: place.left + shiftOf(words).m41 });
      playing.forEach((each) => each.cancel());
    };
  }, [rows, still]);

  return (
    // Long lines go on beyond the edge, and the arrow keys should reach them.
    <ol className="living" aria-label={label} ref={listRef} tabIndex={0} style={{ '--room': Math.min(room, MOST_ROOM) } as React.CSSProperties}>
      {rows.map(({ line, state, was }) => {
        const count = state === 'gone' || /^[}]/.test(line.text) ? 0 : counts.get(line.at) ?? 0;
        return (
          <li key={line.key} data-state={state}>
            <span className="living__count">{count > 1 && <>×{count.toLocaleString('en-GB')}</>}</span>
            <code style={{ '--depth': line.depth } as React.CSSProperties}>
              {was !== null && <del>{was}</del>}
              {state === 'gone' ? <del>{line.text}</del> : <span><Pieces text={line.text} tokensOf={tokensOf} /></span>}
            </code>
          </li>
        );
      })}
    </ol>
  );
}
