import { useState } from 'react';
import type { Answer } from '@/components/exact/useWhole';
import type { Root } from '@/exact/curve/roots';
import { brief, inOrder, isWhole, nameOf, saysOf, shown, spelt, type Finding, type Spot } from '@/exact/curve/tell';

/** Digits behind the point, more with each wish. */
const LENGTHS = [40, 200, 1000];
/** Points that are listed without being asked for more, and how many it takes to hide the rest. */
const [ROWS, MANY] = [9, 13];

const FACTS = [['pieces', 'Pieces'], ['closed', 'Closed'], ['lone', 'Single points'], ['parts', 'Parts of the plane']] as const;

type Known = Extract<Answer, { finding: Finding }>;
const knownIn = (answer: Answer): Known | null => (typeof answer === 'object' && 'finding' in answer ? answer : null);

/** Why there is no answer. */
function excuse(answer: Exclude<Answer, Known>): string {
  if (answer === 'none') return 'It begins with a formula that can be read.';
  if (answer === 'waiting') return 'The whole plane is being looked at.';
  if (answer === 'late') return 'After twenty seconds the whole plane was not done, so nothing is said of it.';
  if (answer === 'failed') return 'This went wrong, and that is a mistake of this page. The picture does not depend on it.';
  return 'The exact numbers of this curve could not be taken apart in a sensible time, so nothing is said of it.';
}

function Coordinate({ letter, root, places }: { letter: string; root: Root; places: number }) {
  const [name, value] = [spelt(root, letter), shown(root, places)];
  return (
    <div>
      <dt className="t-meta">{letter}{name !== value && ` = ${name}`}</dt>
      <dd><code>{value}</code></dd>
    </div>
  );
}

/** One point with its exact name and up to a thousand digits. */
function Details({ spot, onGo }: { spot: Spot; onGo: (spot: Spot) => void }) {
  const [length, setLength] = useState(0);
  const isDone = isWhole(spot.x, LENGTHS[length]) && isWhole(spot.y, LENGTHS[length]);
  // At the end it leads back to the start, so that the button does not vanish under a finger or from the keyboard.
  const next = isDone || length + 1 === LENGTHS.length ? 0 : length + 1;
  return (
    <div className="whole__spot">
      <h3 className="t-h3">{nameOf(spot)}</h3>
      <dl><Coordinate letter="x" root={spot.x} places={LENGTHS[length]} /><Coordinate letter="y" root={spot.y} places={LENGTHS[length]} /></dl>
      <div className="law__buttons">
        <button type="button" className="button" onClick={() => onGo(spot)}>Go closer to it</button>
        {next !== length && <button type="button" className="button" onClick={() => setLength(next)}>{LENGTHS[next].toLocaleString('en-US')} digits</button>}
      </div>
    </div>
  );
}

type Props = { answer: Answer; chosen: Spot | null; onChoose: (spot: Spot) => void; onGo: (spot: Spot) => void; /** What is said of another formula, where nothing can be said of this one. */ sample: { name: string; text: string; answer: Answer }; onTry: (text: string) => void };

/** The answer, how the curve is made up, and what it took to find out. */
function Told({ known: { finding, milliseconds } }: { known: Known }) {
  const { answer, words } = saysOf(finding);
  return (
    <>
      <div>
        {answer && <p className="t-h2">{answer}</p>}
        <p className="t-body">{words}</p>
      </div>
      {finding.kind === 'shape' && (
        <dl className="figures">
          {FACTS.map(([fact, name]) => <div key={fact}><dt className="t-meta">{name}</dt><dd>{finding.facts[fact]}</dd></div>)}
        </dl>
      )}
      {answer && <p className="t-meta whole__cost">By exact algebra, in {milliseconds < 1 ? 'under a millisecond' : `${Math.round(milliseconds).toLocaleString('en-US')} ms`}</p>}
    </>
  );
}

/** What is true of a curve everywhere, and every point at which something happens to it. */
export default function WholePlane({ answer, chosen, onChoose, onGo, sample, onTry }: Props) {
  const [isLong, setLong] = useState(false);
  const known = knownIn(answer);
  const finding = known?.finding;
  const other = finding?.kind === 'none' ? knownIn(sample.answer) : null;
  const spots = finding && 'spots' in finding ? inOrder(finding.spots) : [];
  const isSpot = chosen !== null && spots.includes(chosen);
  const isCut = spots.length >= MANY;
  const listed = isLong || !isCut ? spots : spots.slice(0, ROWS);
  return (
    <section className="whole" aria-label="The whole plane">
      <div className="whole__result">
        <p className="t-meta">The whole plane</p>
        <div role="status" className="whole__told">{known ? <Told known={known} /> : <p className="t-body">{excuse(answer as Exclude<Answer, Known>)}</p>}</div>
      </div>
      {other && (
        <div className="whole__sample">
          <p className="t-meta">What it looks like where algebra reaches</p>
          <p className="whole__formula"><code>{sample.text}</code></p>
          <Told known={other} />
          <button type="button" className="button" onClick={() => onTry(sample.text)}>Draw it, with all of its points</button>
        </div>
      )}
      {spots.length > 0 && (
        <div className="whole__spots">
          <table>
            <thead><tr><th scope="col" className="t-meta">Point</th><th scope="col" className="t-meta">x</th><th scope="col" className="t-meta">y</th></tr></thead>
            <tbody>
              {listed.map((spot, i) => (
                <tr key={i} data-chosen={spot === chosen || undefined}>
                  <th scope="row"><button type="button" aria-pressed={spot === chosen} aria-label={`${nameOf(spot)} at x = ${brief(spot.x)}, y = ${brief(spot.y)}`} onClick={() => onChoose(spot)}>{nameOf(spot)}</button></th>
                  <td>{brief(spot.x)}</td>
                  <td>{brief(spot.y)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {isCut && <button type="button" className="button" aria-expanded={isLong} onClick={() => setLong(!isLong)}>{isLong ? 'Fewer' : `All ${spots.length} points`}</button>}
        </div>
      )}
      <p className="visually-hidden" role="status">{isSpot && `${nameOf(chosen)} at x = ${brief(chosen.x)}, y = ${brief(chosen.y)}. Its exact name and more digits are below the table.`}</p>
      {isSpot && <Details key={spots.indexOf(chosen)} spot={chosen} onGo={onGo} />}
    </section>
  );
}
