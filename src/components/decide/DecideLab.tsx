'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import AnswerPicture from '@/components/decide/AnswerPicture';
import AskForm, { FIRST_ASK } from '@/components/decide/AskForm';
import { Account, Race } from '@/components/decide/ProofAccount';
import { useHearing } from '@/components/decide/useHearing';
import { useRace } from '@/components/decide/useRace';
import { believed, meaningOf, reasonOf, verdictOf } from '@/components/decide/verdict';
import Web, { type WebHandle } from '@/components/decide/Web';
import Icon from '@/components/Icon';
import CopyLink from '@/components/trace/CopyLink';
import { printAsk, readAsk, type Ask } from '@/decide/asks';
import type { News } from '@/decide/decide.worker';
import { followAddress, writeAddress } from '@/lib/linkedFlow';
import { motionPaused } from '@/lib/motion';
import { many } from '@/ground/plural';

const ADDRESS = '#ask=';

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A question, the search for its answer, and why the answer can be believed. */
export default function DecideLab() {
  const webRef = useRef<WebHandle>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const { hearing, ask, go, step, print } = useHearing(useCallback((news: News) => {
    if (news.kind === 'web') setEmpty(news.pairs.length === 0);
    if (news.kind === 'printed') save(news.file === 'question' ? 'question.cnf' : 'proof.drat', news.text);
    else webRef.current?.take(news);
  }, []));
  const { plain, race } = useRace(hearing.pace === 'paused' && hearing.stage === 'thinking');
  const [draft, setDraft] = useState<Ask>(FIRST_ASK);
  const [asked, setAsked] = useState<Ask | null>(null);
  /** Whether the link that led here could not be read as a question. */
  const [lost, setLost] = useState(false);
  /** Whether nothing in the question is tied to anything else. */
  const [isEmpty, setEmpty] = useState(false);

  const put = useCallback((question: Ask) => {
    setAsked(question);
    setLost(false);
    // Where nothing may move by itself the answer comes at once. Whoever wants to follow the search can step through it afterwards.
    ask(question, motionPaused.get() || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'full' : 'rising');
    race(question);
  }, [ask, race]);

  useEffect(() => {
    const open = (hash: string) => {
      const linked = hash.startsWith(ADDRESS);
      const named = linked ? readAsk(hash.slice(ADDRESS.length)) : FIRST_ASK;
      const question = named ?? FIRST_ASK;
      setDraft(question);
      put(question);
      setLost(!named);
    };
    open(window.location.hash);
    return followAddress(open);
  }, [put]);

  const edit = (question: Ask) => {
    setDraft(question);
    setLost(false);
  };
  const choose = (question: Ask) => {
    put(question);
    writeAddress(ADDRESS + printAsk(question));
  };

  const { conclusion, size } = hearing;
  const thinking = asked !== null && hearing.stage === 'thinking';
  const isPaused = hearing.pace === 'paused';
  /** There is nothing to watch, or the proof is being checked and cannot be stopped. */
  const isFixed = !asked || hearing.stage === 'checking' || hearing.refused !== null;
  const stale = asked !== null && printAsk(asked) !== printAsk(draft);
  const verdict = verdictOf(hearing);
  const aside = lost ? 'The link could not be read as a question, so this is another one.' : stale ? 'Below is still the answer to the question before.' : '';
  return (
    <div className="decide">
      <AskForm ask={draft} aside={aside} onChange={edit} onAsk={choose} />
      <p className="decide__verdict t-h2" role="status" data-stale={stale || undefined}>{verdict}</p>
      <div className="decide__reason" data-stale={stale || undefined}>
        <p className="t-body">
          {asked && conclusion && believed(hearing) && <><strong>{meaningOf(asked, conclusion.verdict)}</strong> </>}
          {reasonOf(hearing)}
        </p>
      </div>
      <div className="decide__race" data-stale={stale || undefined}><Race hearing={hearing} asked={asked} plain={plain} /></div>
      <div className="decide__stage">
        <Web ref={webRef} empty={isEmpty} says={size ? `A web of ${many(size.variables, 'variable')}, tied together by ${many(size.clauses, 'clause')}. ${verdict}` : verdict} />
        <div className="decide__controls">
          <button type="button" className="button" ref={goRef} disabled={isFixed} onClick={() => (thinking ? go(isPaused ? 'rising' : 'paused') : ask(asked!, 'rising'))}>
            <Icon name={thinking && !isPaused ? 'pause' : 'play'} /> {!thinking ? 'Watch it again' : isPaused ? 'Go on' : 'Pause'}
          </button>
          <button type="button" className="button" disabled={isFixed} onClick={() => (thinking ? step() : ask(asked!, 'paused'))}>{thinking ? 'One step' : 'Step through it'}</button>
          {thinking && hearing.pace !== 'full' && (
            <button type="button" className="button" onClick={() => {
              // This button goes away, and the keyboard must not go with it.
              goRef.current?.focus();
              go('full');
            }}>Full speed</button>
          )}
        </div>
      </div>
      <div className="decide__proof">
        {conclusion?.verdict === 'possible' && <AnswerPicture answer={conclusion.answer} />}
        <Account hearing={hearing} />
        <CopyLink key={asked ? printAsk(asked) : ''} to={asked ? `/decide${ADDRESS}${printAsk(asked)}` : null} behind={stale}>
          <button type="button" className="playground__reset t-meta" disabled={!size || hearing.stage === 'checking'} onClick={() => print('question')}>Take the clauses along</button>
          <button type="button" className="playground__reset t-meta" disabled={conclusion?.verdict !== 'impossible'} onClick={() => print('proof')}>Take the proof along</button>
        </CopyLink>
      </div>
    </div>
  );
}
