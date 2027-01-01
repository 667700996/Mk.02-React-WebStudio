'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Loupe from '@/components/exact/Loupe';
import Plane from '@/components/exact/Plane';
import type { ViewName } from '@/components/exact/plotScene';
import { usePlot, type Size } from '@/components/exact/usePlot';
import { useWhole } from '@/components/exact/useWhole';
import WholePlane from '@/components/exact/WholePlane';
import Icon from '@/components/Icon';
import Choices from '@/components/trace/Choices';
import CopyLink from '@/components/trace/CopyLink';
import { placeOf, printPlot, readPlot, type Place } from '@/exact/address';
import { nearly, placeIn, roomFor, type Spot } from '@/exact/curve/tell';
import { EXAMPLES, HOME, type Example } from '@/exact/examples';
import { FormulaError, parse } from '@/exact/formula/parse';
import { compare, fraction, fractionOf, over } from '@/exact/numbers/fraction';
import { roughly } from '@/exact/plot/account';
import { frameAround, moved, widthOf, zoomed } from '@/exact/plot/frames';
import type { Frame } from '@/exact/plot/machine';
import { OPEN, PART } from '@/exact/plot/settle';
import { answerTo, isDrawn, settledIn } from '@/exact/progress';
import { many } from '@/ground/plural';
import { followAddress, writeAddress } from '@/lib/linkedFlow';

const ADDRESS = '#plot=';
const OWN = 'Your own';
const LONGEST = 240;
const VIEW_NAMES: ReadonlyArray<readonly [ViewName, string]> = [['proven', 'Proven'], ['usual', 'The usual way']];
/** What the colours of either picture say. */
const KEY: Record<ViewName, ReadonlyArray<readonly [kind: string, says: string]>> = {
  proven: [['part', 'There is a point in it'], ['all', 'All of it is true'], ['wrong', 'The usual way is wrong here'], ['open', 'Not settled'], ['waiting', 'Not looked at yet']],
  usual: [['part', 'Drawn'], ['all', 'Drawn, and all of it is true'], ['wrong', 'Drawn by mistake'], ['gone', 'Left out by mistake']],
};
/** Pixels of the page around a finger in which a line is looked for. */
const REACH = 14;
/** The fall: how much closer each time, how long each window is seen, and the width of a pixel at which it ends. */
const FALL = 8;
/** How much closer to a point with a name, each time. */
const NEARER = 8n;
/** Closer without a movement in between, where a pixel still fits into the window. */
const LEAP = 256;
const LINGER = 160;
const BOTTOM = fraction(1n, 10n ** 40n);

/** What there is to say about a formula: what is wrong with it, or how it is read. The algebra is left to the workers, for it can take long. */
function looked(text: string): { wrong: FormulaError | null; remarks: readonly string[] } {
  try {
    return { wrong: null, remarks: parse(text, true).remarks };
  } catch (error) {
    return { wrong: error instanceof FormulaError ? error : new FormulaError('This cannot be worked out, and that is a mistake of this page.', 0, text.length), remarks: [] };
  }
}

const shown = ({ view: { x, y, span } }: Pick<Example, 'view'>, { width, height }: Size) => frameAround(x, y, over(span, fraction(BigInt(Math.min(width, height)))), width, height);
/** Shows what can be said of the whole plane, for whoever looks at a formula of which nothing can. */
const SAMPLE = EXAMPLES.find(({ name }) => name === 'Four ovals')!;
const seconds = (milliseconds: number) => milliseconds < 1 ? 'under a millisecond' : `${(milliseconds / 1000).toFixed(milliseconds < 95 ? 3 : 1)} s`;

/** Per cent, with as many digits as it takes to tell that some are missing. */
function shareOf(settled: number, all: number): string {
  if (settled === all) return all ? '100' : '0';
  const digits = Math.max(1, Math.min(5, Math.ceil(-Math.log10((all - settled) / all)) - 1));
  return (Math.floor((settled / all) * 10 ** (digits + 2)) / 10 ** digits).toFixed(digits);
}

/** A formula, its proven picture, and the proof of each pixel. */
export default function ExactLab() {
  const id = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { progress, size, still, draw, ask, look, nearest } = usePlot(canvasRef);
  const [text, setText] = useState(EXAMPLES[0].text);
  const [lost, setLost] = useState(false);
  const [view, setView] = useState<ViewName>('proven');
  /** The formula that is drawn, and the window that it is drawn in. */
  const [plot, setPlot] = useState<{ text: string; frame: Frame } | null>(null);
  const [chosen, setChosen] = useState<readonly [number, number] | null>(null);
  const [isFalling, setFalling] = useState(false);
  /** A window for a formula of one's own, as soon as its points are known. */
  const [fitted, setFitted] = useState<{ text: string; view: Example['view'] } | null>(null);
  const viewOf = useCallback((of: string) => EXAMPLES.find((one) => one.text === of) ?? (fitted?.text === of ? fitted : { view: HOME }), [fitted]);
  const { wrong, remarks } = useMemo(() => looked(text), [text]);

  const show = useCallback((of: string, frame: Frame, glides: boolean) => {
    setPlot({ text: of, frame });
    setChosen(null);
    draw(of, frame, glides);
  }, [draw]);

  // What is to be drawn next, for whoever comes first: the size of the page or the formula.
  const wantedRef = useRef<{ text: string; place: Place | null }>({ text: '', place: null });
  const sizeRef = useRef<Size | null>(null);
  const viewRef = useRef(viewOf);
  useEffect(() => {
    viewRef.current = viewOf;
  });
  const go = useCallback((of: string, place: Place | null) => {
    if (looked(of).wrong) return;
    wantedRef.current = { text: of, place };
    const room = sizeRef.current;
    if (!room) return;
    show(of, place ? frameAround(place.x, place.y, over(place.pixel, fractionOf(room.ratio)), room.width, room.height) : shown(viewRef.current(of), room), false);
  }, [show]);
  useEffect(() => {
    if (!size) return;
    sizeRef.current = size;
    go(wantedRef.current.text, wantedRef.current.place);
  }, [size, go]);

  useEffect(() => {
    const open = (hash: string) => {
      const linked = hash.startsWith(ADDRESS) ? readPlot(hash.slice(ADDRESS.length)) : null;
      const found = linked ?? { text: EXAMPLES[0].text, place: null };
      setLost(!linked && hash.startsWith(ADDRESS));
      setText(found.text);
      setFalling(false);
      go(found.text, found.place);
    };
    open(window.location.hash);
    return followAddress(open);
  }, [go]);

  /** The window as the visitor has moved it, or null while it is the one that belongs to the formula. */
  const own = useMemo(() => {
    if (!plot || !size) return null;
    const home = shown(viewOf(plot.text), size);
    return (['digits', 'power', 'column', 'row'] as const).every((part) => home[part] === plot.frame[part]) ? null : plot.frame;
  }, [plot, size, viewOf]);
  const address = plot && ADDRESS + printPlot(plot.text, own, size?.ratio ?? 1);
  const touchedRef = useRef(false);
  useEffect(() => {
    if (!address || !touchedRef.current) return;
    // Browsers refuse to write it for every step of a hand.
    const timer = setTimeout(() => writeAddress(address === ADDRESS + printPlot(EXAMPLES[0].text, null, 1) ? '' : address), 250);
    return () => clearTimeout(timer);
  }, [address]);

  const write = (next: string) => {
    touchedRef.current = true;
    setText(next);
    setLost(false);
    setFalling(false);
    if (next !== plot?.text) go(next, null);
  };
  const turnTo = useCallback((frame: Frame, glides: boolean) => {
    const { text: of } = wantedRef.current;
    touchedRef.current = true;
    wantedRef.current = { text: of, place: placeOf(frame, sizeRef.current!.ratio) };
    show(of, frame, glides);
  }, [show]);
  const stop = <T extends unknown[]>(by: (...args: T) => void) => (...args: T) => {
    setFalling(false);
    by(...args);
  };

  /** Whether the pixel was chosen by the page. Then the page may choose a better one. */
  const isByPage = useRef(false);
  const choose = useCallback((x: number, y: number) => {
    isByPage.current = false;
    setChosen([x, y]);
    ask(x, y);
  }, [ask]);
  // As soon as the picture is there, the proof of one pixel is shown without asking: of one near the middle.
  const isReady = isDrawn(progress) && progress.threads > 0;
  useEffect(() => {
    if (!isReady || !plot || chosen) return;
    const { width, height } = plot.frame;
    choose(...nearest(Math.floor(width / 2), Math.floor(height / 2), Math.floor(Math.min(width, height) / 2) - 1));
    isByPage.current = true;
  }, [isReady, plot, chosen, choose, nearest]);

  // The fall goes on when a window has been proven and seen.
  useEffect(() => {
    if (!isFalling || !isReady || !chosen || !plot) return;
    if (compare(widthOf(plot.frame), BOTTOM) < 0) return setFalling(false);
    const [x, y] = [chosen[0] + 0.5, chosen[1] + 0.5];
    const closer = zoomed(plot.frame, still ? LEAP : FALL, x, y);
    // The pixel moves towards the middle, for at the edge what runs through it might soon be out of sight.
    const toward = still ? 1 : 0.5;
    const timer = setTimeout(() => turnTo(moved(closer, toward * (closer.width / 2 - x), toward * (closer.height / 2 - y)), !still), LINGER);
    return () => clearTimeout(timer);
  }, [isFalling, isReady, chosen, plot, still, turnTo]);

  const whole = useWhole(plot && plot.text);
  const [spot, setSpot] = useState<Spot | null>(null);
  const spots = useMemo(() => (typeof whole === 'object' && 'finding' in whole && 'spots' in whole.finding ? whole.finding.spots : []), [whole]);
  const marks = useMemo(() => (plot ? spots.flatMap((one) => { const at = placeIn(plot.frame, one); return at ? [at] : []; }) : []), [plot, spots]);
  // A ring that half covers a point with a name belongs around that point.
  useEffect(() => {
    if (!isByPage.current || !chosen || !size) return;
    const near = marks.find(([x, y]) => Math.hypot(x - chosen[0], y - chosen[1]) < REACH * size.ratio);
    if (!near) return;
    choose(Math.floor(near[0]), Math.floor(near[1]));
  }, [marks, chosen, size, choose]);
  // Nobody knows where to look for a curve of one's own. Its points do.
  useEffect(() => {
    const { text: of, place } = wantedRef.current;
    if (!size || !spots.length || place || plot?.text !== of || fitted?.text === of || EXAMPLES.some((one) => one.text === of)) return;
    const view = roomFor(spots);
    if (!view) return;
    setFitted({ text: of, view });
    show(of, shown({ view }, size), !still);
  }, [spots, plot, size, fitted, show, still]);
  const isBeyond = typeof whole === 'object' && 'finding' in whole && whole.finding.kind === 'none';
  const sample = useWhole(isBeyond ? SAMPLE.text : null);
  const goTo = stop((to: Spot, isCloser: boolean) => {
    if (!plot) return;
    const pixel = isCloser ? over(widthOf(plot.frame), fraction(NEARER)) : widthOf(plot.frame);
    // As exactly as the smaller pixels need it.
    const [x, y] = [to.x, to.y].map((root) => nearly(root, { power: plot.frame.power - 4 }));
    turnTo(frameAround(x, y, pixel, plot.frame.width, plot.frame.height), !still);
  });
  const point = (to: Spot) => {
    setSpot(to);
    const at = plot && placeIn(plot.frame, to);
    if (at && at[0] < plot.frame.width && at[1] < plot.frame.height) choose(Math.floor(at[0]), Math.floor(at[1]));
    else goTo(to, false);
  };

  const example = EXAMPLES.find((one) => one.text === text);
  const { answer, words } = answerTo(progress);
  const { account, compared } = progress;
  /** The proof on the page is that of a pixel chosen before. */
  const isWaiting = chosen !== null && (account?.x !== chosen[0] || account.y !== chosen[1]);
  return (
    <div className="exact">
      <div className="exact__ask">
        <Choices
          label="Formulas to begin with"
          options={[...EXAMPLES.map(({ name }) => [name, name] as const), ...(example ? [] : [[OWN, OWN] as const])]}
          value={example?.name ?? OWN}
          onChoose={(name) => write(EXAMPLES.find((one) => one.name === name)?.text ?? text)}
        />
        <label className="visually-hidden" htmlFor={`${id}-text`}>Formula in x and y</label>
        {/* The box grows with a copy of what is in it, so that a long formula is seen as a whole on a phone. */}
        <div className="exact__formula" data-copy={text}>
          <textarea
            id={`${id}-text`}
            rows={1}
            value={text}
            maxLength={LONGEST}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            aria-invalid={wrong ? true : undefined}
            aria-describedby={`${id}-about`}
            onChange={(event) => write(event.target.value.replace(/\s*\n\s*/g, ' '))}
            onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
          />
        </div>
        <p className="t-body exact__about" id={`${id}-about`} role="status">
          {lost ? 'The link could not be read, so this is another formula.' : wrong ? <><strong>{wrong.message}</strong> {plot ? 'The picture is still that of the formula before.' : 'Until it can be read there is no picture.'}</> : [example?.about ?? 'The address holds your formula now, so a link to it can be shared.', ...remarks].join(' ')}
        </p>
      </div>

      <div className="exact__plane" data-stale={wrong ? true : undefined} data-empty={plot ? undefined : true}>
        <Plane
          canvasRef={canvasRef}
          frame={plot?.frame ?? null}
          ratio={size?.ratio ?? 1}
          says={`${plot?.text ?? text}. ${answer} ${words}`}
          chosen={chosen}
          marks={marks}
          onMove={stop((across, down, glides) => plot && turnTo(moved(plot.frame, across, down), glides && !still))}
          onZoom={stop((factor, x, y, glides) => plot && turnTo(zoomed(plot.frame, factor, x, y), glides && !still))}
          onChoose={stop((x, y, byHand) => {
            if (!plot) return;
            choose(...nearest(x, y, byHand ? REACH * size!.ratio : 0));
          })}
        />
      </div>

      <div className="exact__key t-meta">
        <ul aria-label="What the picture shows">{KEY[view].map(([kind, says]) => <li key={kind} data-kind={kind}>{says}</li>)}{marks.length > 0 && <li data-kind="named">A point with a name</li>}</ul>
        <p>Drag to move, pinch <span className="exact__wheel">or scroll with Ctrl </span>to zoom, press a pixel for its proof.</p>
      </div>

      <div className="exact__bar">
        <Choices label="Picture" options={VIEW_NAMES} value={view} onChoose={(next) => {
          setView(next);
          look(next);
        }} />
        <button type="button" className="button" disabled={!plot || (!isFalling && !chosen)} onClick={() => setFalling(!isFalling)}>
          <Icon name={isFalling ? 'pause' : 'play'} /> {isFalling ? 'Stop falling' : 'Fall into this pixel'}
        </button>
        <button type="button" className="button" disabled={!own} onClick={stop(() => plot && turnTo(shown(viewOf(plot.text), size!), !still))}>Start over</button>
        <p className="t-meta exact__scale">One pixel is {plot ? roughly(widthOf(plot.frame)) : '–'} wide</p>
        <CopyLink key={address} to={address && `/exact${address}`} behind={!!wrong} />
      </div>

      <div className="exact__result">
        <p className="t-h2" role="status" aria-live={isFalling ? 'off' : 'polite'}>{answer}</p>
        <p className="t-body">{words}</p>
        <dl className="figures">
          <div><dt className="t-meta">Settled</dt><dd>{shareOf(settledIn(progress), progress.pixels)}% <span className="t-meta">{isReady ? `in ${seconds(progress.milliseconds)} by ${many(progress.threads, 'thread')}` : 'of the pixels so far'}</span></dd></div>
          <div><dt className="t-meta">Checked again</dt><dd>{progress.proofs ? progress.checked.toLocaleString('en-US') : '–'} <span className="t-meta">{progress.refused ? `${progress.refused} refused` : !progress.proofs ? 'as soon as it is drawn' : `${isDrawn(progress) && progress.checked === progress.proofs ? 'proofs, by whole numbers alone' : `of ${many(progress.proofs, 'proof')}`}, none refused`}</span></dd></div>
          <div><dt className="t-meta">Usual mistakes</dt><dd>{compared ? (compared.extra + compared.missed).toLocaleString('en-US') : '–'} <span className="t-meta">pixels, by more than one place</span></dd></div>
        </dl>
      </div>

      <div className="exact__proof" aria-live={isFalling ? 'off' : 'polite'} aria-busy={isWaiting} data-waiting={isWaiting || undefined}>
        {isWaiting && <p className="t-body exact__wait">Working out why this pixel is as it is.</p>}
        {account && chosen ? (
          <>
            <Loupe account={account} />
            <div className="exact__account">
              <h2 className="t-h3">{account.answer}</h2>
              <p className="t-body">{account.words}</p>
              <table className="exact__bounds">
                <tbody>
                  {account.bounds.slice(0, 4).map(({ term, where, low, high }, i) => (
                    <tr key={i}>
                      <th scope="row"><code>{term}</code><span className="t-meta">{where}</span></th>
                      <td>{low}{low !== high && <><span className="t-meta"> to </span><br />{high}</>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="t-meta">Around x = {account.place.x}, y = {account.place.y}. {account.verdict === PART || account.verdict === OPEN ? account.inside ? 'Inside, the same question is asked for 4,096 smaller pixels.' : 'The same question is being asked for 4,096 smaller pixels inside.' : ''}</p>
            </div>
          </>
        ) : !chosen && <p className="t-body exact__hint">Choose a pixel, and see why it is as it is.</p>}
      </div>

      <WholePlane answer={whole} sample={{ ...SAMPLE, answer: sample }} chosen={spot} onChoose={point} onGo={(to) => {
        goTo(to, true);
        // The picture is further up, and a button of which nothing is seen seems to do nothing.
        canvasRef.current?.scrollIntoView({ block: 'center', behavior: still ? 'instant' : 'smooth' });
      }} onTry={(of) => {
        write(of);
        canvasRef.current?.scrollIntoView({ block: 'center', behavior: still ? 'instant' : 'smooth' });
      }} />
    </div>
  );
}
