'use client';

import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import Choices from '@/components/trace/Choices';
import PixelPanel from '@/components/trace/PixelPanel';
import { parseColor } from '@/lib/color';
import type { FieldApi } from '@/lib/field/backend';
import { createRenderer } from '@/lib/field/select';
import { motionPaused } from '@/lib/motion';
import type { Trace } from '@/lib/shader/interpret';
import { slice } from '@/lib/shader/slice';
import { annotate, describeEvent, describeInput, formatPixels, inputsOf, inputsReached, lineAt, lineStarts, type Note } from '@/lib/trace/annotate';
import { typeset, type Piece } from '@/lib/trace/listing';
import type { PixelEvent } from '@/lib/trace/picture';
import { createSession, PARTICLES, type Landing, type PixelReport, type PixelStage, type Session, type SessionStatus } from '@/lib/trace/session';
import type { Agreement, Language } from '@/lib/trace/twin';

type LabProps = { sources: Record<Language, string> };

const REDUCED = '(prefers-reduced-motion: reduce)';
const LANGUAGES = [['wgsl', 'WGSL'], ['glsl', 'GLSL']] as const;
/** What a click on the picture asks about. */
const SUBJECTS = [['particle', 'Particle'], ['pixel', 'Pixel']] as const;
type Subject = (typeof SUBJECTS)[number][0];
const STAGES = [['update', 'What moved it'], ['vertex', 'What placed it'], ['fragment', 'What coloured it']] as const;

/** A pixel that was asked about, and the part of its making that is on show. */
type Asking = { report: PixelReport; gpu: Uint8Array | null; event: PixelEvent | null; stage: PixelStage };
const count = (value: number) => value.toLocaleString('en-US');

type LineProps = { index: number; pieces: Piece[]; notes: Note[] | undefined; faded: boolean; active: boolean; onAsk: (event: number) => void };

const sameNotes = (a: Note[] | undefined, b: Note[] | undefined) =>
  a === b || (a?.length === b?.length && !!a?.every((note, i) => note.text === b![i].text && note.event === b![i].event));

/** One line of source and the values it last produced. Redrawn only when one of them changes. */
const Line = memo(function Line({ index, pieces, notes, faded, active, onAsk }: LineProps) {
  return (
    <li className="listing__line" data-faded={faded || undefined} data-active={active || undefined}>
      <code>
        {pieces.map((piece, i) => (piece.kind === 'space' ? piece.text : <span key={i} data-kind={piece.kind}>{piece.text}</span>))}
      </code>
      {notes && (
        <span className="listing__notes">
          {notes.map((note) => (
            // Reachable by keyboard through the step slider and its “Why this value?” button.
            <button key={note.event} type="button" tabIndex={-1} onClick={() => onAsk(note.event)} aria-label={`Why ${note.text} on line ${index + 1}?`}>
              {note.text}
            </button>
          ))}
        </span>
      )}
    </li>
  );
}, (a, b) => a.pieces === b.pieces && a.faded === b.faded && a.active === b.active && a.onAsk === b.onAsk && sameNotes(a.notes, b.notes));

const Names = ({ of }: { of: string[] }) => of.map((name, i) => <Fragment key={name}>{i ? ', ' : ''}<code>{name}</code></Fragment>);

/** The chain of calls a step belongs to: `main › curl › potential 3/4 › snoise 1/2`. */
function callChain(trace: Trace, event: number) {
  const chain: string[] = [];
  for (let call = trace.call[event]; call >= 0; call = trace.calls[call].parent) {
    const { func, parent } = trace.calls[call];
    const siblings = trace.calls.flatMap((other, i) => (other.func === func && other.parent === parent ? [i] : []));
    chain.unshift(siblings.length > 1 ? `${func.name} ${siblings.indexOf(call) + 1}/${siblings.length}` : func.name);
  }
  return chain.join(' › ');
}

/** The end of the source's `main`: the part worth seeing first. */
const mainLine = (lines: Piece[][]) => lines.findIndex((line) => line.some((piece) => piece.kind === 'call' && piece.text === 'main'));

export default function TraceLab({ sources }: LabProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const listingRef = useRef<HTMLOListElement>(null);
  const sessionRef = useRef<Session | null>(null);

  const [language, setLanguage] = useState<Language>('wgsl');
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState<SessionStatus | null>(null);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [agreement, setAgreement] = useState<{ score: Agreement; steps: number } | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  /** Statements run so far, or null for all of them. */
  const [playhead, setPlayhead] = useState<number | null>(null);
  /** Source offset of the statement asked about: it outlives any one trace. */
  const [asked, setAsked] = useState<number | null>(null);
  const [subject, setSubject] = useState<Subject>('particle');
  const [pixel, setPixel] = useState<Asking | null>(null);

  useEffect(() => {
    const host = canvasHostRef.current!;
    const overlay = overlayRef.current!;
    let disposed = false;
    const teardown: Array<() => void> = [];

    const start = async () => {
      const wanted = new URLSearchParams(window.location.search).get('field');
      const freshCanvas = () => {
        const canvas = document.createElement('canvas');
        host.replaceChildren(canvas);
        return canvas;
      };
      const renderer = wanted === 'cpu' ? null : await createRenderer(freshCanvas(), PARTICLES, (wanted as FieldApi | null) ?? undefined).catch(() => null);
      if (disposed) return renderer?.dispose();
      renderer?.setCount(PARTICLES);
      const first: Language = renderer?.api === 'webgl2' ? 'glsl' : 'wgsl'; // The one this GPU is running.
      setLanguage(first);

      const session = await createSession(renderer, freshCanvas, overlay, first, {
        onStatus: setStatus,
        onTrace: setTrace,
        onAgreement: (score, steps) => setAgreement({ score, steps }),
        onLanding: setLanding,
      }).catch((error: unknown) => {
        renderer?.dispose();
        throw error;
      });
      if (disposed) return session.dispose();
      sessionRef.current = session;

      const resize = () => {
        session.resize(host.clientWidth, host.clientHeight, Math.min(2, window.devicePixelRatio || 1));
        setPixel(null); // Its picture was cleared.
      };
      const resizer = new ResizeObserver(resize);
      resizer.observe(host);
      resize();

      const paint = () => {
        const style = getComputedStyle(document.documentElement);
        session.setTheme({
          ink: parseColor(style.getPropertyValue('--fg')) ?? [0.07, 0.07, 0.07],
          accent: parseColor(style.getPropertyValue('--accent')) ?? [1, 0.31, 0],
        }, {
          font: `500 12px ${getComputedStyle(overlay).fontFamily}`,
          paper: parseColor(style.getPropertyValue('--bg-raised')) ?? [1, 1, 1],
        });
      };
      const themes = new MutationObserver(paint);
      themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      const dark = matchMedia('(prefers-color-scheme: dark)');
      dark.addEventListener('change', paint);
      paint();

      // Under reduced motion the page opens on one finished frame; playing it is the visitor's call.
      const still = matchMedia(REDUCED).matches || motionPaused.get();
      session.step();
      session.pick();
      setPlaying(!still);
      teardown.push(motionPaused.subscribe(() => setPlaying(!motionPaused.get())), () => {
        resizer.disconnect();
        themes.disconnect();
        dark.removeEventListener('change', paint);
        session.dispose();
        sessionRef.current = null;
      });
    };

    start().catch(() => !disposed && setFailed(true));
    return () => {
      disposed = true;
      teardown.forEach((run) => run());
      host.replaceChildren();
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!playing || !stage) return;
    const observer = new IntersectionObserver(([entry]) => sessionRef.current?.setRunning(entry.isIntersecting));
    observer.observe(stage);
    return () => {
      observer.disconnect();
      sessionRef.current?.setRunning(false);
    };
  }, [playing]);

  const pixelTrace = useMemo(() => (pixel?.event ? pixel.report.trace(pixel.event, pixel.stage) : null), [pixel?.report, pixel?.event, pixel?.stage]);
  const latest = pixel?.event ? pixelTrace : trace;
  const source = (latest?.shader.language === language && latest.shader.source) || sources[language];
  const lines = useMemo(() => typeset(source), [source]);
  const starts = useMemo(() => lineStarts(source), [source]);
  // Between a change of language and its first trace, the old trace belongs to other text.
  const shown = latest?.shader.language === language ? latest : null;
  const steps = shown?.steps.length ?? 0;
  const position = Math.min(playhead ?? steps, steps);
  const notes = useMemo(() => shown && annotate(shown, starts, position), [shown, starts, position]);
  const current = shown && playhead !== null && position ? shown.steps[position - 1] : null;

  const answer = useMemo(() => {
    if (!shown || asked === null) return null;
    const event = shown.steps.slice(0, position).findLast((step) => shown.nodes[step].start === asked);
    if (event === undefined) return null;
    const needed = slice(shown, event);
    const reached = inputsReached(shown, needed);
    const kept = new Set<number>();
    for (const step of shown.steps) if (needed[step]) kept.add(lineAt(starts, shown.nodes[step].end));
    return {
      text: describeEvent(shown, event),
      line: lineAt(starts, shown.nodes[event].end) + 1,
      kept,
      size: needed.reduce((sum, mask) => sum + (mask ? 1 : 0), 0),
      total: shown.nodes.length,
      used: inputsOf(shown.shader).flatMap(({ name, size }) => (reached.has(name) ? [describeInput(name, reached.get(name)!, size)] : [])),
      unused: inputsOf(shown.shader).flatMap(({ name }) => (reached.has(name) ? [] : [name])),
    };
  }, [shown, asked, position, starts]);

  /** Brings a line to a height in the listing: always, or only if it is out of sight. */
  const scrollTo = useCallback((line: number, share: number, always = true) => {
    const listing = listingRef.current;
    const row = listing?.children[line] as HTMLElement | undefined;
    if (!listing || !row) return;
    const top = row.offsetTop - listing.scrollTop;
    if (always || top < 0 || top + row.offsetHeight > listing.clientHeight) listing.scrollTop = row.offsetTop - listing.clientHeight * share;
  }, []);

  // A module of two shaders opens at the one that ran.
  const opening = pixelTrace && shown ? lineAt(starts, shown.shader.entry.start) : mainLine(lines);
  useEffect(() => scrollTo(opening, 0.02), [lines, opening, scrollTo]);
  useEffect(() => {
    if (shown && current !== null) scrollTo(lineAt(starts, shown.nodes[current].end), 0.4);
  }, [shown, current, starts, scrollTo]);

  const ask = useCallback((event: number) => {
    if (!latest) return;
    setPlaying(false);
    setAsked(latest.nodes[event].start);
    scrollTo(lineAt(starts, latest.nodes[event].end), 0.4, false);
  }, [latest, starts, scrollTo]);

  /** Back to the end of the run, with nothing asked. */
  const rewind = () => {
    setPlayhead(null);
    setAsked(null);
  };

  /** Asks about a pixel. Its history is of one moment, so the field stops there. */
  const inspect = (at: Parameters<Session['inspect']>[0]) => {
    const session = sessionRef.current;
    if (!session) return;
    rewind();
    if (at) {
      setPlaying(false);
      session.setRunning(false);
    }
    const report = session.inspect(at);
    if (!report) return setPixel(null);
    const [event = null] = report.events.filter(({ particle }) => particle !== null).sort((a, b) => b.share - a.share);
    setPixel({ report, gpu: null, event, stage: 'fragment' });
    void report.gpu.then((gpu) => setPixel((current) => (current?.report === report ? { ...current, gpu } : current)));
  };

  const show = (part: Pick<Asking, 'event'> | Pick<Asking, 'stage'>) => {
    rewind();
    setPixel((current) => current && { ...current, ...part });
  };

  const choose = (next: Subject) => {
    setSubject(next);
    inspect(next === 'pixel' ? 'followed' : null);
  };

  const place = (event: React.PointerEvent | React.MouseEvent) => {
    const rect = stageRef.current!.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: 1 - (event.clientY - rect.top) / rect.height };
  };

  const engine = failed ? 'Not running here' : !status ? 'Starting' : status.api === 'webgpu' ? 'WebGPU' : status.api === 'webgl2' ? 'WebGL2' : 'CPU alone';

  return (
    <div className="trace grid">
      <div className="trace__left">
        <div className="trace__head t-meta">
          <span className="trace__engine">
            {engine}
            {status && ` · frame ${count(status.frame)}`}
            {status && !pixel && ` · particle ${count(status.picked)}`}
          </span>
          <Choices label="A click asks about a" options={SUBJECTS} value={subject} onChoose={choose} />
        </div>
        <div
          ref={stageRef}
          className="trace__stage"
          onPointerMove={(event) => {
            const { x, y } = place(event);
            if (event.pointerType !== 'touch') sessionRef.current?.point(x, y, true);
          }}
          onPointerLeave={(event) => {
            const { x, y } = place(event);
            sessionRef.current?.point(x, y, false);
          }}
          onClick={(event) => (subject === 'pixel' ? inspect(place(event)) : sessionRef.current?.pick(place(event)))}
        >
          <div ref={canvasHostRef} className="trace__gpu" aria-hidden="true" />
          <canvas ref={overlayRef} aria-hidden="true" />
        </div>

        <div className="trace__controls">
          <button type="button" className="button button--solid" disabled={!status} onClick={() => { rewind(); if (pixel) inspect(null); setPlaying(!playing); }}>
            <Icon name={playing ? 'pause' : 'play'} />
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="button" disabled={!status} onClick={() => { setPlaying(false); sessionRef.current?.setRunning(false); sessionRef.current?.step(); if (subject === 'pixel') inspect(pixel?.report.place ?? 'followed'); }}>
            One frame
          </button>
          <button type="button" className="button" disabled={!status} onClick={() => (subject === 'pixel' ? inspect('any') : sessionRef.current?.pick())}>
            {subject === 'pixel' ? 'Another pixel' : 'Another particle'}
          </button>
        </div>

        {pixel ? (
          <PixelPanel
            report={pixel.report}
            gpu={pixel.gpu}
            hasGpu={Boolean(status?.api)}
            chosen={pixel.event}
            onChoose={(event) => show({ event })}
            onFollow={(particle) => {
              setSubject('particle');
              inspect(null);
              sessionRef.current?.pick(particle);
            }}
          />
        ) : <dl className="trace__proof">
          <div>
            <dt className="t-meta">Forecast missed by</dt>
            <dd>{landing ? formatPixels(landing.distance) : '—'}</dd>
          </div>
          <div>
            <dt className="t-meta">CPU against GPU, median</dt>
            <dd>{agreement ? formatPixels(agreement.score.median) : '—'}</dd>
          </div>
          <div>
            <dt className="t-meta">99% of particles within</dt>
            <dd>{agreement ? formatPixels(agreement.score.p99) : '—'}</dd>
          </div>
          <div>
            <dt className="t-meta">Frames since last sync</dt>
            <dd>{agreement ? count(agreement.steps) : '—'}</dd>
          </div>
        </dl>}
        <p className="trace__note t-meta">
          {status && !status.api && 'There is no GPU here to compare with; the picture is the CPU’s own.'}
          {status?.api && status.particles < PARTICLES && `This processor keeps up with ${count(status.particles)} of the ${count(PARTICLES)} particles.${pixel ? ' Ink of the others is missing from what it draws.' : ''}`}
        </p>
      </div>

      <div className="trace__right">
        <div className="trace__head t-meta">
          <span className="trace__chain">{shown && (current !== null ? callChain(shown, current) : `${shown.shader.entry.name}, at the end of ${pixel ? 'its run' : 'the frame'}`)}</span>
          <Choices
            label="Shader language"
            options={LANGUAGES}
            value={language}
            onChoose={(value) => {
              setLanguage(value);
              rewind();
              const at = pixel?.report.place;
              void sessionRef.current?.setLanguage(value).then(() => at && inspect(at));
            }}
          />
        </div>
        {pixel?.event && (
          <div className="trace__stages">
            {pixel.event.particle === null
              ? <span className="t-meta">The pass that dims the picture</span>
              : <Choices label="Shader" options={STAGES} value={pixel.stage} onChoose={(stage) => show({ stage })} />}
          </div>
        )}

        <ol ref={listingRef} className="listing" data-asked={!!answer || undefined} tabIndex={0} aria-label="Shader source with the values it computed">
          {lines.map((pieces, index) => (
            <Line
              key={`${language}-${index}`}
              index={index}
              pieces={pieces}
              notes={notes?.get(index)}
              faded={!!answer && !answer.kept.has(index)}
              active={current !== null && !!shown && lineAt(starts, shown.nodes[current].end) === index}
              onAsk={ask}
            />
          ))}
        </ol>

        <div className="trace__foot">
          <div className="control trace__scrub">
            <label htmlFor="trace-step" className="t-meta">Statement</label>
            <input
              id="trace-step"
              type="range"
              min={1}
              max={Math.max(1, steps)}
              value={position}
              disabled={!shown}
              aria-valuetext={shown && current !== null ? `${position} of ${steps}, line ${lineAt(starts, shown.nodes[current].end) + 1}, ${callChain(shown, current)}` : `${position} of ${steps}`}
              style={{ '--progress': `${steps ? ((position - 1) / Math.max(1, steps - 1)) * 100 : 0}%` } as React.CSSProperties}
              onChange={(event) => {
                setPlaying(false);
                setPlayhead(Number(event.target.value));
              }}
            />
            <output htmlFor="trace-step" className="t-meta">{position} / {steps}</output>
          </div>
          <div className="trace__why" role="status">
            {answer ? (
              <p>
                <strong>Line {answer.line} is {answer.text}</strong> because of {count(answer.size)} of the {count(answer.total)} values computed.
                It uses {answer.used.length ? <Names of={answer.used} /> : 'no input'}
                {answer.unused.length > 0 && <>, and not <Names of={answer.unused} /></>}.
              </p>
            ) : (
              <p>{failed ? 'This browser cannot run the shader outside the GPU: it has no WebAssembly SIMD. The source above is still what the field runs.' : 'Select any number to see what it was computed from.'}</p>
            )}
            {answer ? (
              <button type="button" className="playground__reset t-meta" onClick={() => setAsked(null)}>Show all</button>
            ) : (
              <button type="button" className="playground__reset t-meta" disabled={!shown} onClick={() => shown && ask(current ?? shown.steps.findLast((step) => shown.values[step].length)!)}>Why this value?</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
