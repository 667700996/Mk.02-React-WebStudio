import { useEffect, useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { many } from '@/ground/plural';
import type { Because, Reason } from '@/mirror/trial/inquiry';
import type { Spot } from '@/mirror/trial/lines';
import { listed, nameOf } from './inWords';
import type { Asked, Inquiry } from './useTrial';

const [BECAUSE, CALL] = ['Because', 'In the call'];
/** When a loop ends there is nothing that came. */
const NEEDS_NO_VALUE = new Set([BECAUSE, CALL]);
/** The values that an answer tells of, by what they have to do with it. */
const groupsOf = ({ values, places, because, call }: Because): [title: string, reasons: Reason[]][] => [
  ['Made from', values],
  ['Found by', places],
  [BECAUSE, because],
  [CALL, call ? [call] : []],
];

/**
 * Where a value is from: the place at which it was worked out, and what went into it there. Each of these is a value too, so whoever
 * presses one asks the same about it, and so comes back step by step to where it all began.
 */
export default function WhyPanel({ inquiry, path, here, onAsk, onBack }: {
  inquiry: Inquiry;
  /** The file of this page. */
  path: string;
  /** What the bar shows. */
  here: Spot & { path: string; text?: string };
  onAsk: (asked: Asked, before: Asked[]) => void;
  onBack: () => void;
}) {
  const { question, moment, reason: asked, because, words, isTold, share, before } = inquiry;
  const title = useRef<HTMLParagraphElement>(null);
  // Whoever has pressed one of the values finds it gone, and goes on from the beginning of the next answer.
  useEffect(() => void (because && document.activeElement === document.body && title.current?.focus({ preventScroll: true })), [because]);

  const whereOf = (reason: Reason) => (reason.path === path ? `line ${reason.line}` : `${nameOf(reason.path)}, line ${reason.line}`);
  const textOf = ({ id }: Reason) => words.get(id) ?? (because?.root.id === id && !before.length ? here.text : undefined);

  /** A value that can be asked about, with the code that made it. */
  const told = (reason: Reason, isPlaced = true) => {
    const text = textOf(reason);
    return (
      <button type="button" className="why__value" onClick={() => onAsk({ question: { id: reason.way }, moment: reason.near, reason: reason.moment === null ? reason : null }, [...before, { question, moment, reason: asked }])}>
        <code>{reason.code}</code>
        {text !== undefined && text !== reason.code && <><span aria-hidden="true">→</span><samp>{text}</samp></>}
        {isPlaced && <span className="t-meta">{reason.alike > 0 && `and ${reason.alike.toLocaleString('en-US')} more like it, `}{whereOf(reason)}</span>}
      </button>
    );
  };

  // What has no value was only on the way, unless it did something. That is known as soon as the values have come.
  const shownOf = (reasons: Reason[]) => reasons.filter(({ id, isDeed }) => isDeed || !isTold || words.has(id));

  /** The answer in a sentence or two, for those who hear the page. */
  const madeIn = ({ isWritten, isLeftOut }: Because) => (isLeftOut ? 'The call had nothing for it' : isWritten ? 'It is written' : 'Worked out');
  const said = (known: Because) => {
    const { root, values: all } = known;
    const values = shownOf(all);
    const valueOf = (reason: Reason) => [reason.code, textOf(reason)].filter((part) => part !== undefined).join(' is ');
    return `${valueOf(root)}. ${madeIn(known)} in ${whereOf(root)}.${values.length ? ` Made from ${listed(values.map(valueOf))}.` : ''}`;
  };

  function answer(known: Because) {
    const { root, isWritten, through, lines, files, behind, total, isWhole, more } = known;
    const came = listed([...new Set(through.filter((each) => each.path === root.path && each.line !== root.line).map(({ line }) => line))].sort((a, b) => a - b).map(String));
    const groups = groupsOf(known).map(([name, reasons]) => [name, NEEDS_NO_VALUE.has(name) ? reasons : shownOf(reasons)] as const);
    const isShown = root.path === here.path && root.line === here.line && root.from === here.from && root.to === here.to;
    return (
      <>
        <p ref={title} className="why__root t-meta" tabIndex={-1}>
          {madeIn(known)} {isShown && root.path === path ? 'right here' : <>in {root.path !== path && root.slug ? <Link href={`/source/${root.slug}#L${root.line}`} prefetch={false}>{whereOf(root)}</Link> : whereOf(root)}</>}{came && `, and came through ${came.includes('and') ? 'lines' : 'line'} ${came}`}
        </p>
        {/* The bar shows it already, if that is where it stands. */}
        {!isShown && told(root, false)}
        <dl>
          {groups.filter(([, reasons]) => reasons.length).map(([name, reasons]) => (
            <div key={name}>
              <dt className="t-meta">{name}</dt>
              <dd>
                <ul>
                  {reasons.map((reason) => <li key={reason.way}>{told(reason)}</li>)}
                </ul>
              </dd>
            </div>
          ))}
        </dl>
        {isWritten && <p className="t-body">Nobody worked it out. It stands in the code as it is, so this is where it begins.</p>}
        <p className="t-meta">
          {behind.toLocaleString('en-US')} of the {many(total, 'event')} until then lead here, in {listed([...(lines.length || !files.length ? [`${many(lines.length, 'line')} of this file`] : []), ...(files.length ? [many(files.length, lines.length ? 'other file' : 'file') ] : [])])}.
          {more > 0 && ` ${many(more, 'more reason')} ${more > 1 ? 'are' : 'is'} not listed.`}
          {!isWhole && ' What is older than the last two million is not counted.'}
        </p>
      </>
    );
  }

  return (
    <section className="why" aria-label="Why" aria-busy={because === undefined}>
      {before.length > 0 && <button type="button" className="why__back" onClick={onBack}><Icon name="arrow-left" /> Back to what it led to</button>}
      {because === undefined && <p className="t-meta why__wait" role="status" style={{ '--progress': share } as CSSProperties}>Going through the run again to follow it…</p>}
      {because === null && <p className="t-body" role="status">This came from outside the program, so there is nothing more to tell.</p>}
      <p className="visually-hidden" role="status">{because && isTold ? said(because) : ''}</p>
      {because && answer(because)}
    </section>
  );
}
