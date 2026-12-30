'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Icon from '@/components/Icon';
import Choices from '@/components/trace/Choices';
import FoldsPanel from '@/components/trace/FoldsPanel';
import Listing from '@/components/trace/Listing';
import MapPanel from '@/components/trace/MapPanel';
import PixelPanel from '@/components/trace/PixelPanel';
import { useDerivative, useFolds } from '@/components/trace/useFolds';
import { useValueMap } from '@/components/trace/useValueMap';
import { parseColor } from '@/lib/color';
import type { FieldApi } from '@/lib/field/backend';
import type { FieldTheme } from '@/lib/field/protocol';
import { createRenderer } from '@/lib/field/select';
import { followFlowLinks, hasFlow } from '@/lib/linkedFlow';
import { motionPaused } from '@/lib/motion';
import type { Trace } from '@/lib/shader/interpret';
import { slice } from '@/lib/shader/slice';
import { annotate, callChain, describeEvent, describeInput, formatPixels, inputsOf, inputsReached, lineAt, lineStarts } from '@/lib/trace/annotate';
import type { Drafts } from '@/components/trace/LawEditor';
import type { Law } from '@/lib/trace/law';
import { typeset, type Piece } from '@/lib/trace/listing';
import type { PixelEvent } from '@/lib/trace/picture';
import { createSession, PARTICLES, type Landing, type PixelReport, type PixelStage, type Session, type SessionStatus } from '@/lib/trace/session';
import type { Agreement, Language } from '@/lib/trace/twin';

const LawEditor = dynamic(() => import('@/components/trace/LawEditor'), { ssr: false, loading: () => <div className="law" /> });

type LabProps = { sources: Record<Language, string> };

const REDUCED = '(prefers-reduced-motion: reduce)';
const LANGUAGES = [['wgsl', 'WGSL'], ['glsl', 'GLSL']] as const;
/** What is being asked: about one particle, one pixel, one number everywhere, or the flow itself. */
const SUBJECTS = [['particle', 'Particle'], ['pixel', 'Pixel'], ['map', 'Map'], ['folds', 'Folds']] as const;
type Subject = (typeof SUBJECTS)[number][0];
const STAGES = [['update', 'What moved it'], ['vertex', 'What placed it'], ['fragment', 'What coloured it']] as const;

/** A pixel that was asked about, and the part of its making that is on show. */
type Asking = { report: PixelReport; gpu: Uint8Array | null; event: PixelEvent | null; stage: PixelStage };
const count = (value: number) => value.toLocaleString('en-US');

const Names = ({ of }: { of: string[] }) => of.map((name, i) => <Fragment key={name}>{i ? ', ' : ''}<code>{name}</code></Fragment>);

/** The map's first subject is the potential, whose contours the particles follow: the flow is its curl. */
const firstMapped = (trace: Trace) =>
  trace.steps.find((step) => trace.nodes[step].op === 'return' && trace.calls[trace.call[step]].func.name === 'potential') ?? trace.steps.at(-1)!;

/** The end of the source's `main`: the part worth seeing first. */
const mainLine = (lines: Piece[][]) => lines.findIndex((line) => line.some((piece) => piece.kind === 'call' && piece.text === 'main'));

export default function TraceLab({ sources }: LabProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const foldsRef = useRef<HTMLCanvasElement>(null);
  const ringRef = useRef<SVGPathElement>(null);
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
  /** The flow in force, if it is not the site's own, and whether it is being written. */
  const [law, setLaw] = useState<Law | null>(null);
  const [writing, setWriting] = useState(false);
  const [drafts] = useState<Drafts>({});
  const [pixel, setPixel] = useState<Asking | null>(null);
  /** Whether the field ran when a pixel stopped it. */
  const resumeRef = useRef(false);
  const map = useValueMap(mapRef);
  const { mapped, aim: aimMap, show: showMap, setTheme: setMapTheme, resize: resizeMap } = map;
  const folds = useFolds(foldsRef, ringRef);
  const { show: showFolds, setTheme: setFoldsTheme, resize: resizeFolds, setFlow: setFoldsFlow } = folds;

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
        onMoment(moment) {
          showMap(moment);
          showFolds(moment);
        },
      }).catch((error: unknown) => {
        renderer?.dispose();
        throw error;
      });
      if (disposed) return session.dispose();
      sessionRef.current = session;

      const resize = () => {
        const size = [host.clientWidth, host.clientHeight, Math.min(2, window.devicePixelRatio || 1)] as const;
        session.resize(...size);
        resizeMap(...size);
        resizeFolds(...size);
        setPixel(null); // Its picture was cleared.
      };
      const resizer = new ResizeObserver(resize);
      resizer.observe(host);
      resize();

      const paint = () => {
        const style = getComputedStyle(document.documentElement);
        const theme: FieldTheme = {
          ink: parseColor(style.getPropertyValue('--fg')) ?? [0.07, 0.07, 0.07],
          accent: parseColor(style.getPropertyValue('--accent')) ?? [1, 0.31, 0],
        };
        setMapTheme(theme);
        setFoldsTheme(theme);
        session.setTheme(theme, {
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
      const linked = hasFlow() && (await import('@/lib/trace/law')).fromHash(window.location.hash);
      if (disposed) return;
      if (linked) {
        drafts[linked.language] = linked.body;
        setLanguage(linked.language);
        void session.setLanguage(linked.language);
        setWriting(true);
      }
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
  }, [showMap, setMapTheme, resizeMap, showFolds, setFoldsTheme, resizeFolds, drafts]);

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
  // Under the folds stands what draws them: the derivative that the compiler wrote.
  const derivative = useDerivative(subject === 'folds', language, law?.shader[language]);
  const source = derivative ?? ((latest?.shader.language === language && latest.shader.source) || (law?.source ?? sources)[language]);
  const lines = useMemo(() => typeset(source), [source]);
  const starts = useMemo(() => lineStarts(source), [source]);
  // Between a change of language and its first trace, the old trace belongs to other text.
  const shown = subject !== 'folds' && latest?.shader.language === language ? latest : null;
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
    if (subject === 'map') return aimMap(latest, event, lineAt(starts, latest.nodes[event].end) + 1);
    setPlaying(false);
    setAsked(latest.nodes[event].start);
    scrollTo(lineAt(starts, latest.nodes[event].end), 0.4, false);
  }, [latest, starts, scrollTo, subject, aimMap]);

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
    if (next === subject) return;
    if (next === 'pixel') resumeRef.current = playing;
    setSubject(next);
    map.close();
    folds.close();
    if (next === 'folds') {
      sessionRef.current?.point(0, 0, false);
      void folds.open();
    }
    inspect(next === 'pixel' ? 'followed' : null);
    if (subject === 'pixel' && resumeRef.current) setPlaying(true);
  };

  // A map opens at the potential, and again when the language changes under it.
  useEffect(() => {
    if (subject !== 'map' || mapped || pixel || !shown) return;
    const first = firstMapped(shown);
    const line = lineAt(starts, shown.nodes[first].end);
    aimMap(shown, first, line + 1);
    scrollTo(line, 0.4);
  }, [subject, mapped, pixel, shown, starts, aimMap, scrollTo]);

  useEffect(followFlowLinks, []);

  /** Puts a flow in force everywhere at once: the GPU, its twin, the map and the folds. */
  const enact = async (next: Law) => {
    const session = sessionRef.current;
    if (!session || !(await session.enact(next))) return false;
    setLaw(next);
    rewind();
    map.close(); // It opens again, at the new potential.
    setFoldsFlow(next.shader.glsl);
    if (!playing && !pixel) session.step();
    return true;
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
            {status && !pixel && subject !== 'folds' && ` · particle ${count(status.picked)}`}
          </span>
          <Choices label="Ask about" options={SUBJECTS} value={subject} onChoose={choose} />
        </div>
        <div
          ref={stageRef}
          className="trace__stage"
          onPointerMove={(event) => {
            const { x, y } = place(event);
            // Under the folds the pointer pulls at nothing: they are a forecast, and it would spoil it.
            if (event.pointerType !== 'touch' && subject !== 'folds') sessionRef.current?.point(x, y, true);
          }}
          onPointerLeave={(event) => {
            const { x, y } = place(event);
            sessionRef.current?.point(x, y, false);
          }}
          data-subject={subject}
          onClick={(event) => (subject === 'pixel' ? inspect(place(event)) : subject === 'folds' ? void folds.drop(place(event)) : sessionRef.current?.pick(place(event)))}
        >
          <canvas ref={mapRef} aria-hidden="true" />
          <canvas ref={foldsRef} aria-hidden="true" />
          <div ref={canvasHostRef} className="trace__gpu" aria-hidden="true" />
          <canvas ref={overlayRef} className="trace__marks" aria-hidden="true" />
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><path ref={ringRef} /></svg>
        </div>

        <div className="trace__controls">
          <button type="button" className="button button--solid" disabled={!status} onClick={() => { rewind(); if (pixel) inspect(null); setPlaying(!playing); }}>
            <Icon name={playing ? 'pause' : 'play'} />
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="button" disabled={!status} onClick={() => { setPlaying(false); sessionRef.current?.setRunning(false); sessionRef.current?.step(); if (subject === 'pixel') inspect(pixel?.report.place ?? 'followed'); }}>
            One frame
          </button>
          <button type="button" className="button" disabled={!status} onClick={() => (subject === 'pixel' ? inspect('any') : subject === 'folds' ? void folds.drop() : sessionRef.current?.pick())}>
            {subject === 'pixel' ? 'Another pixel' : subject === 'folds' ? 'Drop a ring' : 'Another particle'}
          </button>
          <button type="button" className="button" disabled={!status} aria-expanded={writing} onClick={() => setWriting(!writing)}>
            Edit flow
          </button>
        </div>

        {writing && <LawEditor language={language} law={law} drafts={drafts} onLaw={enact} />}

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
        ) : subject === 'folds' ? (
          <FoldsPanel horizon={folds.horizon} reading={folds.reading} ring={folds.ring} onHorizon={folds.setHorizon} />
        ) : mapped ? (
          <MapPanel mapped={mapped} reading={map.reading} first={map.first} onComponent={(component) => trace && map.draw(trace, { ...mapped, component })} />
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
          {folds.failed && 'This browser cannot draw the folds: they need WebGL2 with floating-point textures.'}
          {map.failed && (map.failed === 'unsupported' ? 'This browser cannot draw the map: it needs WebGL2.' : 'The graphics driver refused this map; another value may do.')}
          {status?.api && status.particles < PARTICLES && `This processor keeps up with ${count(status.particles)} of the ${count(PARTICLES)} particles.${pixel ? ' Ink of the others is missing from what it draws.' : ''}`}
        </p>
      </div>

      <div className="trace__right">
        <div className="trace__head t-meta">
          <span className="trace__chain">{subject === 'folds' && 'The derivative, written by the compiler'}{shown && (current !== null ? callChain(shown, current) : `${shown.shader.entry.name}, at the end of ${pixel ? 'its run' : 'the frame'}`)}</span>
          <Choices
            label="Shader language"
            options={LANGUAGES}
            value={language}
            onChoose={(value) => {
              setLanguage(value);
              rewind();
              map.close();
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

        <Listing
          ref={listingRef}
          name={language}
          lines={lines}
          notes={notes}
          kept={answer?.kept}
          mapped={mapped ? mapped.line - 1 : undefined}
          active={shown && current !== null ? lineAt(starts, shown.nodes[current].end) : null}
          verb={subject === 'map' ? 'Map' : 'Why'}
          onAsk={ask}
        />

        <div className="trace__foot">
          {subject !== 'folds' && <div className="control trace__scrub">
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
          </div>}
          <div className="trace__why" role="status">
            {answer ? (
              <p>
                <strong>Line {answer.line} is {answer.text}</strong> because of {count(answer.size)} of the {count(answer.total)} values computed.
                It uses {answer.used.length ? <Names of={answer.used} /> : 'no input'}
                {answer.unused.length > 0 && <>, and not <Names of={answer.unused} /></>}.
              </p>
            ) : (
              <p>{failed ? 'This browser cannot run the shader outside the GPU: it has no WebAssembly SIMD. The source above is still what the field runs.' : subject === 'map' ? 'Select any number to see it everywhere at once, as if your particle stood at each place in turn.' : subject === 'folds' ? 'Nobody wrote this shader. For each function it holds a second one, which says how the result moves when the particle does.' : 'Select any number to see what it was computed from.'}</p>
            )}
            {answer ? (
              <button type="button" className="playground__reset t-meta" onClick={() => setAsked(null)}>Show all</button>
            ) : subject !== 'folds' && (
              <button type="button" className="playground__reset t-meta" disabled={!shown} onClick={() => shown && ask(current ?? shown.steps.findLast((step) => shown.values[step].length)!)}>{subject === 'map' ? 'Map this value' : 'Why this value?'}</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
