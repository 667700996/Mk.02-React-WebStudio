import type { Pulling } from '@/components/trace/useHand';
import type { Handle } from '@/lib/trace/handles';
import type { Piece } from '@/lib/trace/listing';
import { numbersIn, spell, type Literal } from '@/lib/trace/numbers';

type DragPanelProps = {
  hand: Pulling;
  lineOf: (at: number) => number;
  /** The line that changes, for screens on which the listing is out of sight. */
  changing: Piece[] | undefined;
};

const spelt = (literal: Literal) => spell(literal.value, literal);

/** The numbers that move what is held, and what became of the one that was turned. */
export default function DragPanel({ hand: { handRef, grasp, numbers, back, putBack }, lineOf, changing }: DragPanelProps) {
  const { handles, chosen, pulled, phase, sharp } = grasp ?? {};
  const handle = handles?.find(({ index }) => index === chosen);
  const line = handle && lineOf(handle.literal.start);
  const before = grasp && handle && spelt(numbersIn(grasp.first)[handle.index]);
  const what = sharp ? 'this edge' : 'this shade';
  const name = ({ literal }: Handle) => `${spelt(literal)} line ${lineOf(literal.start)}`;
  /** Two alike in one line are told apart by their place among all the numbers of that line. */
  const placeOf = (one: Handle) => (handles!.filter((each) => name(each) === name(one)).length > 1 ? ` (no. ${numbersIn(grasp!.text).filter(({ start }) => start <= one.literal.start && lineOf(start) === lineOf(one.literal.start)).length})` : '');
  return (
    <div className="edges">
      <div className="edges__lines">
        <span className="t-meta" id="drag-numbers">Numbers that move it</span>
        <div className="law__buttons" role="group" aria-labelledby="drag-numbers">
          {handles?.map((one) => (
            <button key={one.index} type="button" className="playground__reset t-meta" aria-pressed={one.index === chosen} aria-label={`${spelt(one.literal)}, line ${lineOf(one.literal.start)}${placeOf(one)}`} onClick={() => handRef.current?.choose(one.index)}>
              {spelt(one.literal)}<span className="drag__line"> line {lineOf(one.literal.start)}{placeOf(one)}</span>
            </button>
          ))}
        </div>
      </div>
      {changing && (
        <code className="drag__code" aria-hidden="true">
          {changing.map(({ kind, text }, i) => <span key={i} data-kind={kind}>{i ? text : text.trimStart()}</span>)}
        </code>
      )}
      <p className="edges__verdict" aria-live="polite">
        {!grasp ? 'Press on an edge, or where the colour changes, and pull. With a finger, tap first and then pull the ring. The page finds the numbers in your shader that move it, and writes the new one into the text.'
          : phase === 'nothing' ? <><strong>Nothing to hold.</strong> The colour hardly changes around here. Take an edge.</>
          : !handles ? `Each of the ${numbers} numbers is turned a little, to see whether this moves.`
          : !handle ? <><strong>Nothing moves it.</strong> None of the {numbers} numbers in the text moves {what} steadily.</>
          : !pulled ? <><strong>Pull, and <code>{spelt(handle.literal)}</code> on line {line} follows.</strong> {handles.length > 1 ? `Of the numbers that move ${what}, those that change the rest of the shader least come first, and a threshold at nought after them.` : `It is the only number that moves ${what} steadily.`}</>
          : !pulled.arrived ? <><strong>No further.</strong> No value for line {line} was found that brings it to your hand. Try another number, or put it back.</>
          : before === spelt(handle.literal) ? <><strong>Line {line} is as it was.</strong> With <code>{before}</code> it lies under your hand.</>
          : <><strong>Line {line}: <code>{before}</code> is now <code>{spelt(handle.literal)}</code>.</strong> {pulled.off > 0.5 ? `Of all whole numbers it brings ${what} closest to your hand.` : `It is the shortest number that brings ${what} to within half a pixel of your hand.`}</>}
      </p>
      <div className="law__buttons">
        <button type="button" className="playground__reset t-meta" disabled={!back} onClick={putBack}>Put it back</button>
        <button type="button" className="playground__reset t-meta" disabled={!grasp} onClick={() => handRef.current?.letGo()}>Let go</button>
      </div>
    </div>
  );
}
