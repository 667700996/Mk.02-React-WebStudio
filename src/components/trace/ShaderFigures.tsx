import type { Edging } from '@/components/trace/useEdges';
import type { Pulling } from '@/components/trace/useHand';
import type { Line } from '@/components/trace/useLine';
import type { Question } from '@/components/trace/useQuestion';
import type { Run } from '@/components/trace/useRun';
import type { StudioState } from '@/components/trace/useStudio';
import type { Zooming } from '@/components/trace/useZoom';
import { count, describeEvent, formatValue, outputEvent } from '@/lib/trace/annotate';
import { MOST } from '@/lib/trace/digits';
import type { Edge } from '@/lib/trace/edges';
import { spell } from '@/lib/trace/numbers';
import type { Silence } from '@/lib/trace/telling';

const numbers = (value: readonly number[]) => formatValue(value, { scalar: 'f32' });
const colour = (value: readonly number[] | null | undefined) => (value === undefined ? '—' : value === null ? 'never computed' : numbers(value.slice(0, 3)));
/** A colour as bytes, so that what looks the same counts as the same. */
const bytes = (value: readonly number[]) => value.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255));
const same = (a: readonly number[], b: readonly number[]) => bytes(a).every((v, i) => Object.is(v, bytes(b)[i]));
const alike = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 1e-4 * Math.max(1, Math.abs(v)) || Object.is(v, b[i]));

const SILENT: Record<'value' | 'times', Record<Silence, string>> = {
  value: {
    once: '',
    alike: 'No line of this shader has a picture of its own: each comes to the same everywhere, or to the colour that is shown. Select a number to see its line all the same.',
  },
  times: {
    once: 'No line of this shader runs more than once, so there is nothing to count. The picture is the colour.',
    alike: 'Every line of this shader runs just as often at one pixel as at any other, so a picture of it would be blank. What is shown is the colour.',
  },
};

type FiguresProps = { studio: StudioState; question: Question; run: Run; line: Line; edges: Edging; hand: Pulling; zoom: Zooming };
type Figure = [label: string, value: string];

/** What the picture says in numbers, and how to read it. */
export default function ShaderFigures({ studio, question, run, line, edges, hand, zoom }: FiguresProps) {
  const { finding, range, failed } = studio;
  const { picture, silence } = question;
  const { trace, answer } = run;
  const { shown, heard, size } = line;

  const last = trace ? outputEvent(trace) : -1;
  const here = !trace ? null : shown === 'times' ? [run.rounds.length] : shown ? answer && trace.values[answer.event].slice(0, 4) : last < 0 ? null : trace.values[last];
  const there = heard && heard.slice(0, here?.length ?? 1);
  const agree = here && there ? (shown ? alike : same)(here, there) : null;
  const say = (value: readonly number[] | null | undefined) => {
    if (!shown || !value) return colour(value);
    return shown === 'value' && trace && answer && size === 1 ? describeEvent({ ...trace, values: { ...trace.values, [answer.event]: value } }, answer.event) : numbers(value);
  };

  const figures = (): Figure[] => {
    if (picture === 'edges') {
      const { inquiry } = edges;
      const tried = (...kinds: Array<Edge['kind']>) => (inquiry ? String(inquiry.edges.filter(({ kind }) => kinds.includes(kind)).length) : '—');
      return [
        ['Edges tried', inquiry ? `${inquiry.edges.length}${inquiry.left ? ` of ${inquiry.edges.length + inquiry.left}` : ''}` : '—'],
        ['Explained', tried('found')],
        ['Fast, but steady', tried('steady')],
        ['Not explained', tried('unknown', 'unseen')],
      ];
    }
    if (picture === 'drag') {
      const { grasp, mover, first } = hand;
      return [
        ['Numbers in the text', String(hand.numbers)],
        ['Of them, move it', grasp?.handles ? String(grasp.handles.length) : '—'],
        ['It was, and is now', grasp?.pulled && mover && first ? `${spell(first.value, first)} → ${spell(mover.value, mover)}` : '—'],
        ['Left to your hand', grasp?.pulled ? `${grasp.pulled.off.toFixed(2)} px` : '—'],
      ];
    }
    if (picture === 'zoom') {
      return [
        ['Digits right in 32 and 48 bits', zoom.full ? `${[there, zoom.wide].map((found) => zoom.right(found)?.toFixed(1) ?? '—').join(' and ')} of ${MOST.toFixed(1)}` : '—'],
        ['Pixel in 32 bits, on your GPU', colour(there)],
        ['Pixel in 48 bits, on your GPU', zoom.full ? colour(zoom.wide) : '—'],
        ['Pixel in 64 bits, on the CPU', zoom.full ? colour(zoom.full) : '—'],
      ];
    }
    return [
      ...(shown ? [0, 1].map((i): Figure => [['Lowest on the picture', 'Highest on the picture'][i], range ? numbers([range[i]]) : '—'])
        : [['Pixel', finding ? finding.pixel.join(', ') : '—'], ['Values computed for it', trace ? count(trace.nodes.length) : '—']] satisfies Figure[]),
      ['Pixel, on the CPU', trace ? say(here) : '—'],
      ['Pixel, on your GPU', say(there)],
    ];
  };

  const key = () => {
    if (failed) return 'This browser has no WebGL2, which runs these shaders.';
    if (picture === 'zoom') return 'A click goes eight times as close, and a drag moves the picture. The colour at your pixel is worked out three times over. Where 48 bits and 64 differ, a decision hangs on the last digit, or 48 have run out too.';
    if (picture === 'drag') return 'What is held stays under your hand as long as the number allows. A number moves an edge only across itself, so along it you slide.';
    if (picture === 'edges') return 'The strongest edge in each part of the picture is tried, so a line can be missing. Click any other edge to try it. A dot: the colour changes fast there, but without a leap. A question mark: not explained.';
    if (silence && picture !== 'colour') return SILENT[picture][silence];
    if (line.missing) return 'Of this line there can be no picture: it stands in a macro, or is handed back by a call. Choose the line after it.';
    if (shown && !answer) return 'Your pixel never comes to this line. Ruled ground: neither does any pixel there.';
    if (shown === 'times' && range && range[0] === range[1]) return `This line runs ${range[0] === 1 ? 'once' : `${count(range[0])} times`} at every pixel that comes to it, so its picture is even. Select a number in a loop that ends sooner at some pixels than at others.`;
    if (shown) return `${size > 1 && shown === 'value' ? 'Its parts are shown as red, green and blue.' : 'On the orange line the number is the same as at your pixel.'} Ruled ground: the shader never comes to this line there.`;
    if (agree === false) return 'The two differ here. A GPU may round the last digit in its own way, and what multiplies it, such as a hash made of sin, then gives another number.';
    return agree ? 'Both come to the same colour.' : '';
  };

  return (
    <>
      <dl className="trace__proof shader__proof">
        {figures().map(([label, value]) => (
          <div key={label}>
            <dt className="t-meta">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="map__key t-meta" role="status">{key()}</p>
    </>
  );
}
