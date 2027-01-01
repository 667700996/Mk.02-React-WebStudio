import type { Answer } from '@/decide/questions';

const TURN = 2 * Math.PI;

/** How each colour is told from the others, also without seeing colours. */
const SWATCH = ['is-accent', 'is-ink', 'is-open', 'is-half'];

/** The answer in the terms of the question, so that it can be checked by looking. */
export default function AnswerPicture({ answer }: { answer: Answer }) {
  switch (answer.kind) {
    case 'factors':
      return (
        <p className="decide-sum">
          {answer.factors[0].toLocaleString('en-US')} × {answer.factors[1].toLocaleString('en-US')} = {(answer.factors[0] * answer.factors[1]).toLocaleString('en-US')}
        </p>
      );
    case 'sums':
      return <p className="decide-sum">{answer.inputs.join(' + ')} gives {answer.sums[0].toString()} and {answer.sums[1].toString()}</p>;
    case 'colours':
      return <Colours colours={answer.colours} />;
    case 'pairs':
      return <Guests people={answer.people} colours={answer.colours} />;
    case 'tiles':
      return <Board side={answer.side} tiles={answer.tiles} />;
    case 'values': {
      const yes = answer.values.flatMap((value, v) => (value ? [v + 1] : []));
      return <p className="t-body">{yes.length ? `True: ${yes.slice(0, 60).join(', ')}${yes.length > 60 ? ` and ${yes.length - 60} more` : ''}. All others are false.` : 'All variables are false.'}</p>;
    }
  }
}

/** The numbers from 1 up, row by row, each in its colour. */
function Colours({ colours }: { colours: number[] }) {
  const across = Math.max(8, Math.ceil(Math.sqrt(colours.length * 1.6)));
  const down = Math.ceil(colours.length / across);
  const numbered = colours.length <= 200;
  return (
    <svg className="decide-answer" data-many={colours.length > 72 || undefined} viewBox={`0 0 ${across} ${down}`} role="img" aria-label={`${colours.length} numbers in ${new Set(colours).size} colours`}>
      {colours.map((colour, i) => (
        <g key={i} transform={`translate(${i % across} ${Math.floor(i / across)})`} className={SWATCH[colour]}>
          <rect x={0.06} y={0.06} width={0.88} height={0.88} rx={0.14} />
          {numbered && <text x={0.5} y={0.62}>{i + 1}</text>}
        </g>
      ))}
    </svg>
  );
}

/** Everybody in a circle. Who knows each other is tied by a strong line, and strangers by a faint one. */
function Guests({ people, colours }: { people: number; colours: number[] }) {
  const at = (guest: number, far = 0.86) => [Math.sin((guest / people) * TURN) * far, -Math.cos((guest / people) * TURN) * far];
  const pairs = Array.from({ length: people }, (_, a) => Array.from({ length: people - a - 1 }, (_, i) => [a, a + 1 + i])).flat();
  const friends = colours.filter((colour) => colour === 0).length;
  return (
    <figure className="decide-guests">
      <svg className="decide-answer decide-answer--round" viewBox="-1 -1 2 2" role="img" aria-label={`${people} guests, ${friends} pairs of friends and ${pairs.length - friends} pairs of strangers`}>
        {[1, 0].map((side) => (
          <path key={side} className={side ? 'is-strangers' : 'is-friends'} d={pairs.filter((_, i) => colours[i] === side).map(([a, b]) => `M${at(a)}L${at(b)}`).join('')} />
        ))}
        {Array.from({ length: people }, (_, guest) => {
          const [x, y] = at(guest);
          return <g key={guest} transform={`translate(${x} ${y})`}><circle r={0.075} /><text y={0.028}>{guest + 1}</text></g>;
        })}
      </svg>
      <figcaption className="t-meta"><span data-kind="friends">Know each other</span><span data-kind="strangers">Strangers</span></figcaption>
    </figure>
  );
}

function Board({ side, tiles }: { side: number; tiles: number[] }) {
  const over = new Map<number, number[]>();
  tiles.forEach((tile, square) => over.set(tile, [...(over.get(tile) ?? []), square]));
  over.delete(-1);
  return (
    <svg className="decide-answer decide-answer--round" viewBox={`0 0 ${side} ${side}`} role="img" aria-label={`A board of ${side} by ${side}, covered by ${over.size} dominoes`}>
      {[...over].map(([tile, [a, b]]) => (
        <rect key={tile} className={b - a === 1 ? 'is-lying' : 'is-standing'} x={(a % side) + 0.06} y={Math.floor(a / side) + 0.06} width={b - a === 1 ? 1.88 : 0.88} height={b - a === 1 ? 0.88 : 1.88} rx={0.16} />
      ))}
    </svg>
  );
}
