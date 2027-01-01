import type { Hearing } from '@/components/decide/hearingState';
import { spell } from '@/components/decide/verdict';
import { many } from '@/ground/plural';
import { casesOf, type Ask } from '@/decide/asks';
import type { PlainNews } from '@/decide/plain.worker';

type Row = readonly [label: string, value: React.ReactNode, note: string];

/** Up to so many digits a power is written out. */
const WRITTEN = 9;

function Cases({ ask }: { ask: Ask }) {
  if (ask.kind === 'text') return '–';
  const [choices, times] = casesOf(ask);
  const all = BigInt(choices) ** BigInt(times);
  return all < 10n ** BigInt(WRITTEN) ? all.toLocaleString('en-US') : <>{choices}<sup>{spell(times)}</sup></>;
}

const seconds = (milliseconds: number) => `${(milliseconds / 1000).toFixed(milliseconds < 100 ? 3 : 1)} s`;

const Rows = ({ of, className }: { of: readonly Row[]; className: string }) => (
  <dl className={className}>
    {of.map(([label, value, note]) => (
      <div key={label}>
        <dt className="t-meta">{label}</dt>
        <dd><span>{value}</span><span className="t-meta">{note}</span></dd>
      </div>
    ))}
  </dl>
);

function endOf({ verdict, stopped }: PlainNews, { conclusion }: Hearing) {
  if (stopped) return 'stopped without an answer';
  if (verdict === 'unknown') return 'still searching';
  if (!conclusion) return `already finished: ${verdict === 'possible' ? 'yes' : 'no'}`;
  return conclusion.verdict === verdict ? 'the same answer' : 'another answer, which is a mistake of this page';
}

/** Two searches against each other, and against all there is to try. */
export function Race({ hearing, asked, plain }: { hearing: Hearing; asked: Ask | null; plain: PlainNews | null }) {
  const rows: Row[] = [
    ['Cases to try', asked ? <Cases ask={asked} /> : '–', asked?.kind === 'factors' ? `${casesOf(asked)[0] === 1 ? 'divisor' : 'divisors'}, which is quicker here` : 'one by one'],
    ['With lessons', hearing.refused ? '–' : seconds(hearing.spent), `${many(hearing.counts.conflicts, 'contradiction')}, pauses for the eye left out`],
    ['Without', plain ? seconds(plain.seconds * 1000) : '–', plain ? `${many(plain.contradictions, 'contradiction')}, ${endOf(plain, hearing)}` : 'the same search with no memory'],
  ];
  const wins = hearing.conclusion && plain && !plain.stopped && plain.verdict !== 'unknown' && plain.seconds * 1000 < hearing.spent;
  return (
    <>
      <Rows of={rows} className="figures decide-race" />
      <p className="t-meta decide-race__word">{wins && 'Here the lessons cost more than they saved. They have to be worked out, kept and looked through, and a question has to be tangled enough to pay that back.'}</p>
    </>
  );
}

/** What the search went through, and what became of its proof in the two checks. */
export function Account({ hearing: { counts, conclusion, size, checking } }: { hearing: Hearing }) {
  const rows: Row[] = [
    ['Assumed', spell(counts.decisions), `free ${counts.decisions === 1 ? 'choice' : 'choices'}, to see where they lead`],
    ['Followed', spell(counts.propagations), counts.propagations === 1 ? 'consequence of a choice' : 'consequences of those choices'],
    ['Learned', spell(counts.learned), counts.learned === 1 ? 'rule, from a contradiction' : 'rules, each from a contradiction'],
  ];
  const proof = conclusion?.verdict === 'impossible' ? conclusion : null;
  // A yes needs no proof: its example is above.
  if (conclusion?.verdict !== 'possible') rows.push(
    ['Needed for the proof', proof ? `${spell(proof.carrying)} of ${spell(proof.steps)}` : '–', 'steps that the first checker kept'],
    ['Resting on', proof && size ? `${spell(proof.needed)} of ${spell(size.clauses)}` : '–', 'clauses of the question'],
    ['Time to check', proof ? seconds(checking) : '–', proof ? (proof.proven ? 'by two programs, and both agree' : 'and the proof was refused') : 'by two programs, one after the other'],
  );
  return <Rows of={rows} className="figures decide-account" />;
}
