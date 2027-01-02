import { type CSSProperties } from 'react';
import type { Doubt } from '@/mirror/whatif/doubt';
import type { Obstacle, Unrun } from '@/mirror/whatif/unrun';
import { inLines } from './inWords';
import type { Doubts, Plan, WhyNot } from './useWhatIf';

/** Whoever asked is taken to the answer, as the button that was pressed is gone. */
const onOpen = (panel: HTMLElement | null) => panel?.focus({ preventScroll: true });

/** What was done to a value, in words. */
const DONE: Record<string, string> = { 'it + 1': 'one more', '!it': 'the opposite', "it + '?'": 'a letter longer', 'it + 1n': 'one more' };

/** Which lines the test has an eye on. Each was changed in its turn, and where the test still passed, nobody would notice. */
export function DoubtPanel({ doubts: { count, tried }, onTry }: { doubts: Doubts; onTry: (plan: Plan) => void }) {
  const isOver = tried.length === count;
  const linesOf = (wanted: Doubt['state']) => tried.filter(({ state }) => state === wanted).map(({ spot }) => spot.line);
  const [seen, late] = [linesOf('failed'), linesOf('going')];
  const unseen = tried.filter(({ state, isTaken }) => state === 'passed' && isTaken);
  const idle = tried.filter(({ isTaken }) => !isTaken).map(({ spot }) => spot.line);
  const planOf = ({ moment, spot, text }: Doubt): Plan => ({ moment, code: spot.code, was: '', text, isAlways: true });
  if (count === 0) return <section ref={onOpen} tabIndex={-1} className="why" aria-label="What the test checks"><p className="t-body">Nothing in this file comes to a number, a text or a yes or no, so there is no small change to be tried.</p></section>;
  return (
    <section ref={onOpen} tabIndex={-1} className="why" aria-label="What the test checks" aria-busy={!isOver}>
      <p className="t-meta">Each line is made wrong by the least there is, and the test runs again. If it still passes, it has no eye on that line.</p>
      <p className={`t-meta ${isOver ? '' : 'why__wait'}`} role="status" style={{ '--progress': count ? tried.length / count : 0 } as CSSProperties}>
        {count === null ? 'Looking for something to change…' : `${tried.length} of ${count} lines tried`}
      </p>
      <dl>
        {unseen.length > 0 && (
          <div>
            <dt className="t-meta">Still passes</dt>
            <dd>
              <ul>
                {unseen.map((doubt) => (
                  <li key={doubt.spot.line}>
                    <button type="button" className="why__value" onClick={() => onTry(planOf(doubt))}>
                      <code>{doubt.spot.code}</code>
                      <span>{DONE[doubt.text]}</span>
                      <span className="t-meta">line {doubt.spot.line}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        {seen.length > 0 && <div><dt className="t-meta">Fails</dt><dd>with a change in {inLines(seen)}</dd></div>}
        {late.length > 0 && <div><dt className="t-meta">Takes far longer</dt><dd>with a change in {inLines(late)}, so it was broken off. Nobody knows whether it would still pass</dd></div>}
        {idle.length > 0 && <div><dt className="t-meta">Leaves no trace</dt><dd>a change in {inLines(idle)}: nothing else in the run is different with it</dd></div>}
      </dl>
    </section>
  );
}

const Code = ({ children }: { children: string }) => <code>{children}</code>;
/** What a line did not get past, as the end of a sentence. */
function Because({ obstacle: { kind, spot, text, times, isAlways } }: { obstacle: Obstacle }) {
  const where = <><Code>{spot.code}</Code> in line {spot.line}</>;
  const name = <>{text ? <Code>{text}</Code> : 'the function'} of line {spot.line}</>;
  switch (kind) {
    case 'uncalled':
      return <>nobody called {name}</>;
    case 'idle':
      return <>nobody asked {name} for a value</>;
    case 'unasked':
      return <>nobody asked for more after {where}</>;
    case 'calm':
      return <>nothing was thrown in the <Code>try</Code> of line {spot.line}</>;
    case 'thrown':
      return <>{where} threw <samp>{text}</samp></>;
    case 'waits':
      return <>{where} never got its answer</>;
    case 'stopped':
      return <>the run was still at {where}</>;
    default:
      return <>{kind === 'empty' && 'there was nothing to go through: '}{where}{text && <> was <samp>{text}</samp>{times > 1 && (isAlways ? ` all ${times.toLocaleString('en-US')} times` : ' the last time')}</>}</>;
  }
}

/** Why a line did not run, as far as anybody can say. */
function Reason({ line, unrun }: { line: number; unrun: Unrun | null }) {
  if (!unrun) return <>There is nothing in line {line} that comes to a value, so nobody can say what it hangs on.</>;
  const { obstacle, isOver, wish, isReached, next } = unrun;
  if (!obstacle) return <>Nobody can say why line {line} did not run.</>;
  return (
    <>
      {isOver ? 'Line' : 'So far line'} {line} did not run, because <Because obstacle={obstacle} />.
      {isReached && ' It was tried: if that had been otherwise, it would have.'}
      {wish && !isReached && <> It was tried: with only that turned round it did not run either{next && <>, because <Because obstacle={next} /></>}.</>}
      {next?.kind === 'thrown' && ' That may be so only because nothing else was made to fit.'}
    </>
  );
}
export function WhyNotPanel({ whyNot: { line, unrun, share }, onTry }: { whyNot: WhyNot; onTry: (plan: Plan) => void }) {
  const { wish, obstacle } = { wish: null, obstacle: null, ...unrun };
  const isBusy = unrun === undefined;
  return (
    <section ref={onOpen} tabIndex={-1} className="why" aria-label="Why not" aria-busy={isBusy}>
      <p className={isBusy ? 't-meta why__wait' : 't-body'} role="status" style={{ '--progress': share } as CSSProperties}>{isBusy ? `Looking for what keeps line ${line} from running…` : <Reason line={line} unrun={unrun} />}</p>
      {wish && obstacle && <button type="button" className="run-bar__more why__go" onClick={() => onTry({ ...wish, code: obstacle.spot.code, was: obstacle.text })}>See what would happen</button>}
    </section>
  );
}
