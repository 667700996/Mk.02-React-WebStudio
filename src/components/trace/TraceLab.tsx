'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Icon from '@/components/Icon';
import Because from '@/components/trace/Because';
import Choices from '@/components/trace/Choices';
import FoldsPanel from '@/components/trace/FoldsPanel';
import LimitsPanel, { type Horizon } from '@/components/trace/LimitsPanel';
import Listing, { scrollToLine } from '@/components/trace/Listing';
import MapPanel from '@/components/trace/MapPanel';
import PixelPanel from '@/components/trace/PixelPanel';
import Scrubber from '@/components/trace/Scrubber';
import Strip, { describe } from '@/components/trace/Strip';
import { useDerivative, useFolds } from '@/components/trace/useFolds';
import Within from '@/components/trace/Within';
import type { Trouble } from '@/components/trace/useLayer';
import { seenOf, useLimits } from '@/components/trace/useLimits';
import { bringIntoView, useFocusKept } from '@/components/trace/keepInView';
import { useValueMap } from '@/components/trace/useValueMap';
import { parseColor } from '@/lib/color';
import type { FieldApi } from '@/lib/field/backend';
import { createRenderer } from '@/lib/field/select';
import { followTheme } from '@/lib/fieldTheme';
import { arrowOf } from '@/lib/keyboard';
import { followFlowLinks, hasFlow } from '@/lib/linkedFlow';
import { motionPaused } from '@/lib/motion';
import type { Trace } from '@/lib/shader/interpret';
import { annotate, callChain, count, explain, formatPixels, lineAt, lineStarts } from '@/lib/trace/annotate';
import type { Drafts } from '@/components/trace/LawEditor';
import type { Law } from '@/lib/trace/law';
import { typeset, type Piece } from '@/lib/trace/listing';
import type { PixelEvent } from '@/lib/trace/picture';
import { createSession, PARTICLES, STEP, type Landing, type PixelReport, type PixelStage, type Session, type SessionStatus, type WatchReport } from '@/lib/trace/session';
import type { Agreement, Language } from '@/lib/trace/twin';
import type { Lookout } from '@/lib/trace/watch';

const LawEditor = dynamic(() => import('@/components/trace/LawEditor').catch(() => ({ default: () => <p className="law t-meta">The editor could not be fetched. Reload the page to try again.</p> })), {
  ssr: false,
  loading: () => <div className="law" />,
});

const WatchPanel = dynamic(() => import('@/components/trace/WatchPanel').catch(() => ({ default: () => <p className="watch t-meta">The lookout could not be fetched. Reload the page to try again.</p> })), {
  ssr: false,
  loading: () => <div className="watch" />,
});

type LabProps = { sources: Record<Language, string> };

const REDUCED = '(prefers-reduced-motion: reduce)';
const LANGUAGES = [['wgsl', 'WGSL'], ['glsl', 'GLSL']] as const;
/** What is being asked: about one particle, one pixel, one number everywhere, the flow itself, or all that could ever be. */
const SUBJECTS = [['particle', 'Particle'], ['pixel', 'Pixel'], ['map', 'Map'], ['folds', 'Folds'], ['limits', 'Limits']] as const;
type Subject = (typeof SUBJECTS)[number][0];
/** What the third button brings, what is marked on the picture, and what the listing is good for. */
const WORDS: Record<Subject, { next: [seen: string, meant: string]; marks: 'path' | 'place' | 'none'; hint: string }> = {
  particle: { next: ['Another', ' particle'], marks: 'path', hint: 'Select any number to see what it was computed from.' },
  pixel: { next: ['Another', ' pixel'], marks: 'path', hint: 'Select any number to see what it was computed from.' },
  // One orange line at a time: in these two it means something else.
  map: { next: ['Another', ' particle'], marks: 'place', hint: 'Select any number to see it everywhere at once, as if your particle stood at each place in turn.' },
  limits: { next: ['Another', ' particle'], marks: 'place', hint: 'Each strip runs from the lowest value that is possible to the highest, with a lane for each component. Grey: where particles have been. Ticks: where some of them are, yours in orange. Dots, where the limits are far away: tenfold steps.' },
  folds: { next: ['Drop a ring', ''], marks: 'none', hint: 'Nobody wrote this shader. For each function it holds a second one, which says how the result moves when the particle does.' },
};
const TROUBLE: Record<Trouble, string> = {
  offline: 'The code for this could not be fetched. Choose it again to retry.',
  unsupported: 'This browser cannot draw this: it needs WebGL2, and the folds need floating-point textures as well.',
  broken: 'The graphics driver refused this map; another value may do.',
};
const STAGES = [['update', 'What moved it'], ['vertex', 'What placed it'], ['fragment', 'What coloured it']] as const;

/** A pixel that was asked about, and the part of its making that is on show. */
type Asking = { report: PixelReport; gpu: Uint8Array | null; event: PixelEvent | null; stage: PixelStage };

/** The map's first subject is the potential, whose contours the particles follow: the flow is its curl. */
const firstMapped = (trace: Trace) =>
  trace.steps.find((step) => trace.nodes[step].op === 'return' && trace.calls[trace.call[step]].func.name === 'potential') ?? trace.steps.at(-1)!;

/** Where the source's `main` begins: the part worth seeing first. */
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
  /** What is written under the picture: another flow, or a condition to stop at. */
  const [open, setOpen] = useState<'flow' | 'stop' | null>(null);
  /** The editor begins anew when something is written into it from outside. */
  const [writings, setWritings] = useState(0);
  const [condition, setCondition] = useState('');
  const [outlook, setOutlook] = useState<WatchReport | null>(null);
  const [drafts] = useState<Drafts>({});
  const [pixel, setPixel] = useState<Asking | null>(null);
  /** Whether the field ran when a pixel stopped it, and nobody has said otherwise since. */
  const resumeRef = useRef(false);
  /** Where the arrow keys have got to, and when. */
  const cursorRef = useRef({ x: 0.5, y: 0.5, at: -Infinity });
  /** Asks about the same pixel once more: its ink is another one now. */
  const againRef = useRef(() => {});
  useFocusKept(stageRef);
  const map = useValueMap(mapRef);
  const { mapped, aim: aimMap, show: showMap, setTheme: setMapTheme, resize: resizeMap } = map;
  const folds = useFolds(foldsRef, ringRef);
  const { show: showFolds, setTheme: setFoldsTheme, resize: resizeFolds, setFlow: setFoldsFlow } = folds;
  const [horizon, setHorizon] = useState<Horizon>('86400');
  const [aspect, setAspect] = useState(0);
  /** The row of the limits that is read out, by its place among them. */
  const [row, setRow] = useState<number | null>(null);
  const written = (law?.source ?? sources)[language];
  const limits = useLimits(useMemo(() => (subject === 'limits' && aspect ? { source: written, language, seconds: Number(horizon) || null, setting: { aspect: [aspect, aspect] as const, dt: [STEP, STEP] as const, pointer: [0, 1] as const } } : null), [subject, aspect, written, language, horizon]));
  const { show: showLimits, read: readLimits, sight, answer: proven } = limits;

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
      const renderer = wanted === 'cpu' || wanted === 'wasm' ? null : await createRenderer(freshCanvas(), PARTICLES, (wanted as FieldApi | null) ?? undefined).catch(() => null);
      if (disposed) return renderer?.dispose();
      renderer?.setCount(PARTICLES);
      const first: Language = renderer?.api === 'webgl2' ? 'glsl' : 'wgsl'; // The one this GPU is running.
      setLanguage(first);

      const session = await createSession(renderer, freshCanvas, overlay, first, {
        onStatus: setStatus,
        onTrace: setTrace,
        onAgreement: (score, steps) => setAgreement(score && { score, steps }),
        onLanding: setLanding,
        onWatch(report) {
          setOutlook(report);
          if (!report.stopped) return;
          resumeRef.current = false;
          setPlaying(false);
        },
        onReading: readLimits,
        onRepaint: () => againRef.current(),
        onMoment(moment) {
          showMap(moment);
          showFolds(moment);
          showLimits(moment);
          setAspect(moment.input.aspect);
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
        // The picture was cleared, and with it whatever was known of a pixel.
        setPixel(null);
        setSubject((now) => (now === 'pixel' ? 'particle' : now));
      };
      const resizer = new ResizeObserver(resize);
      resizer.observe(host);
      resize();

      const unfollow = followTheme((theme) => {
        const style = getComputedStyle(overlay);
        setMapTheme(theme);
        setFoldsTheme(theme);
        session.setTheme(theme, {
          font: `500 12px ${style.fontFamily}`,
          paper: parseColor(style.getPropertyValue('--bg-raised')) ?? [1, 1, 1],
        });
      });

      // Under reduced motion the page opens on one finished frame; playing it is the visitor's call.
      const still = matchMedia(REDUCED).matches || motionPaused.get();
      if (still) session.warm();
      else session.step();
      session.pick();
      const linked = hasFlow() && (await import('@/lib/trace/law')).fromHash(window.location.hash);
      if (disposed) return;
      if (linked) {
        drafts[linked.language] = linked.body;
        setLanguage(linked.language);
        void session.setLanguage(linked.language);
        setOpen('flow');
      }
      setPlaying(!still);
      teardown.push(motionPaused.subscribe(() => setPlaying(!motionPaused.get())), () => {
        resizer.disconnect();
        unfollow();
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
  }, [showMap, setMapTheme, resizeMap, showFolds, setFoldsTheme, resizeFolds, showLimits, readLimits, drafts]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!playing || !stage) return;
    const observer = new IntersectionObserver((entries) => sessionRef.current?.setRunning(entries.at(-1)!.isIntersecting));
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
  const source = derivative ?? ((latest?.shader.language === language && latest.shader.source) || written);
  const lines = useMemo(() => typeset(source), [source]);
  const starts = useMemo(() => lineStarts(source), [source]);
  const trouble = map.trouble ?? folds.trouble;
  /** Of the oldest frame that is kept, nobody knows what it came from. */
  const forgotten = !!pixel?.event && !pixelTrace;
  // Between a change of language and its first trace, the old trace belongs to other text.
  const shown = subject !== 'folds' && latest?.shader.language === language ? latest : null;
  const steps = shown?.steps.length ?? 0;
  const position = Math.min(playhead ?? steps, steps);
  const notes = useMemo(() => shown && annotate(shown, starts, position), [shown, starts, position]);
  const current = shown && playhead !== null && position ? shown.steps[position - 1] : null;

  const answer = useMemo(() => (shown && asked !== null ? explain(shown, starts, asked, position) : null), [shown, asked, position, starts]);

  const lineOf = useCallback((at: number) => lineAt(starts, at), [starts]);
  const rows = subject === 'limits' && written === source ? proven?.proof.rows : undefined;
  const waiting = rows ? null : notes;
  const strips = useMemo(() => {
    if (subject !== 'limits') return undefined;
    // Where they will stand, room is kept while the proof is made.
    if (!rows) return waiting ? new Map([...waiting.keys()].map((line) => [line, [<span key="room" className="strip" />] as React.ReactNode[]])) : undefined;
    const map = new Map<number, React.ReactNode[]>();
    rows.forEach((each, at) => {
      const line = lineOf(each.end);
      map.set(line, [...(map.get(line) ?? []), <Strip key={at} row={each} at={at} sight={sight} chosen={row === at} line={line + 1} onChoose={setRow} />]);
    });
    return map;
  }, [subject, rows, waiting, row, sight, lineOf]);
  const lostAt = subject === 'limits' && proven?.loss && 'particle' in proven.loss ? proven.loss.particle : null;
  const chosenRow = rows && row !== null ? rows[row] : undefined;

  const scrollTo = useCallback((...where: [line: number, share: number, always?: boolean]) => scrollToLine(listingRef.current, ...where), []);

  // A module of two shaders opens at the one that ran.
  const opening = pixelTrace && shown ? lineAt(starts, shown.shader.entry.start) : mainLine(lines);
  useEffect(() => scrollTo(opening, 0.02), [lines, opening, scrollTo]);
  useEffect(() => {
    if (shown && current !== null) scrollTo(lineAt(starts, shown.nodes[current].end), 0.4);
  }, [shown, current, starts, scrollTo]);

  const ask = useCallback((event: number) => {
    if (!latest) return;
    if (subject === 'map') {
      bringIntoView(stageRef.current!, listingRef.current);
      return void aimMap(latest, event, lineAt(starts, latest.nodes[event].end) + 1);
    }
    resumeRef.current = false;
    setPlaying(false);
    setAsked(latest.nodes[event].start);
    scrollTo(lineAt(starts, latest.nodes[event].end), 0.4, false);
  }, [latest, starts, scrollTo, subject, aimMap]);

  /** The visitor's own word on whether the field runs. */
  const run = (on: boolean) => {
    resumeRef.current = false;
    setPlaying(on);
    if (!on) sessionRef.current?.setRunning(false);
  };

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
    if (!report) return void setPixel(null);
    const [event = null] = report.events.filter(({ particle }) => particle !== null).sort((a, b) => b.share - a.share);
    setPixel({ report, gpu: null, event, stage: 'fragment' });
    void report.gpu.then((gpu) => setPixel((current) => (current?.report === report ? { ...current, gpu } : current)));
    return report;
  };
  useEffect(() => {
    againRef.current = () => pixel && inspect(pixel.report.place);
  });

  const show = (part: Pick<Asking, 'event'> | Pick<Asking, 'stage'>) => {
    rewind();
    setPixel((current) => current && { ...current, ...part });
  };

  const choose = (next: Subject) => {
    if (next === subject && !trouble) return;
    if (next === 'pixel') resumeRef.current = playing;
    if (next !== 'particle' && open === 'stop') setOpen(null); // A lookout is for particles.
    setSubject(next);
    setRow(null);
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
    if (subject !== 'map' || mapped || pixel || !shown || map.trouble) return;
    const first = firstMapped(shown);
    const line = lineAt(starts, shown.nodes[first].end);
    void aimMap(shown, first, line + 1);
    scrollTo(line, 0.4);
  }, [subject, mapped, map.trouble, pixel, shown, starts, aimMap, scrollTo]);

  const ready = !!status;
  useEffect(() => {
    if (ready) sessionRef.current?.setMarks(WORDS[subject].marks);
  }, [subject, ready]);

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

  /** Writes a flow into the editor that has no value left of the middle. */
  const breakIt = () => {
    drafts[language] = '  return sqrt(p.x);';
    setOpen('flow');
    setWritings((times) => times + 1);
  };

  const lookOut = useCallback((lookout: Lookout | null) => {
    setOutlook(null);
    sessionRef.current?.watch(lookout);
  }, []);

  const place = (event: React.PointerEvent | React.MouseEvent) => {
    const rect = stageRef.current!.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: 1 - (event.clientY - rect.top) / rect.height };
  };

  /** What a click does at a place, by keyboard: the place moves on from the last. */
  const steer = (event: React.KeyboardEvent) => {
    const session = sessionRef.current;
    const way = arrowOf(event, subject === 'pixel' ? 10 : 4);
    if (!session || !way) return;
    event.preventDefault();
    const further = ({ x, y }: { x: number; y: number }, across: number, up: number) => ({ x: Math.max(0, Math.min(0.9999, x + way[0] * across)), y: Math.max(0, Math.min(0.9999, y + way[1] * up)) });
    if (subject === 'pixel' && pixel) {
      const { x, y, place: from } = pixel.report;
      const { clientWidth, clientHeight } = stageRef.current!;
      const pixels = Math.min(2, window.devicePixelRatio || 1);
      // A pixel without ink answers with the nearest that has some. That may be the last one again: then on.
      for (let far = 1 / pixels; far < 64; far *= 2) {
        const next = inspect(further(from, far / clientWidth, far / clientHeight));
        if (next && (next.x !== x || next.y !== y)) return;
      }
      return;
    }
    const now = performance.now();
    // A particle has moved on by the time that somebody comes back to it.
    const from = subject === 'folds' || now - cursorRef.current.at < 1500 ? cursorRef.current : session.place();
    const next = further(from, 0.03, 0.03);
    cursorRef.current = { ...next, at: now };
    if (subject === 'folds') void folds.drop(next);
    else session.pick(next);
  };

  const engine = failed ? 'Not running here' : !status ? 'Starting' : status.api === 'webgpu' ? 'WebGPU' : status.api === 'webgl2' ? 'WebGL2' : 'CPU alone';

  return (
    <div className="trace grid">
      <div className="trace__left">
        <div className="trace__head t-meta">
          <span className="trace__engine">
            {engine}
            {status && ` · frame ${count(status.frame)}`}
            {status && !pixel && subject !== 'folds' && <span className="trace__whom"> · particle {count(status.picked)}</span>}
          </span>
          <Choices label="Ask about" options={SUBJECTS} value={subject} onChoose={choose} />
        </div>
        <div
          ref={stageRef}
          className="trace__stage"
          role="application"
          aria-label={`The field. The arrow keys ${subject === 'folds' ? 'drop a ring further on' : subject === 'pixel' ? 'move the pixel that is asked about' : 'follow a particle further on'}.`}
          tabIndex={0}
          onKeyDown={steer}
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
          <canvas ref={overlayRef} aria-hidden="true" />
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><path ref={ringRef} /></svg>
          {lostAt && <span className="trace__lost t-meta" style={{ left: `${lostAt[0] * 100}%`, top: `${(1 - lostAt[1]) * 100}%` }}>lost here</span>}
        </div>

        <div className="trace__controls">
          <button type="button" className="button button--solid" disabled={!status} onClick={() => { rewind(); if (subject === 'pixel') choose('particle'); run(!playing); }}>
            <Icon name={playing ? 'pause' : 'play'} />
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="button" disabled={!status} onClick={() => { run(false); sessionRef.current?.step(); if (subject === 'pixel') inspect(pixel?.report.place ?? 'followed'); }}>
            One frame
          </button>
          <button type="button" className="button" disabled={!status} onClick={() => (subject === 'pixel' ? inspect('any') : subject === 'folds' ? void folds.drop() : sessionRef.current?.pick())}>
            {WORDS[subject].next[0]}<span className="visually-hidden">{WORDS[subject].next[1]}</span>
          </button>
          {subject === 'particle' && (
            <button type="button" className="button" disabled={!status} aria-expanded={open === 'stop'} onClick={() => setOpen(open === 'stop' ? null : 'stop')}>
              Stop when
            </button>
          )}
          <button type="button" className="button" disabled={!status} aria-expanded={open === 'flow'} onClick={() => setOpen(open === 'flow' ? null : 'flow')}>
            Edit flow
          </button>
        </div>

        {open === 'flow' && <LawEditor key={writings} language={language} law={law} drafts={drafts} onLaw={enact} />}
        {open === 'stop' && <WatchPanel text={condition} onText={setCondition} language={language} law={law} playing={playing} report={outlook} onLookout={lookOut} />}

        {pixel ? (
          <PixelPanel
            report={pixel.report}
            gpu={pixel.gpu}
            hasGpu={Boolean(status?.api)}
            chosen={pixel.event}
            onChoose={(event) => show({ event })}
            onFollow={(particle) => {
              choose('particle');
              sessionRef.current?.pick(particle);
            }}
          />
        ) : subject === 'folds' ? (
          <FoldsPanel horizon={folds.horizon} reading={folds.reading} ring={folds.ring} onHorizon={folds.setHorizon} />
        ) : subject === 'limits' ? (
          <LimitsPanel {...limits} particles={limits.count} hasGpu={Boolean(status?.api)} source={written} lineOf={lineOf} horizon={horizon} onHorizon={setHorizon} onBreak={law ? null : breakIt} />
        ) : mapped ? (
          <MapPanel mapped={mapped} reading={map.reading} first={map.first} onComponent={(component) => trace && map.draw(trace, { ...mapped, component })} />
        ) : <dl className="trace__proof">
          <div>
            <dt className="t-meta">Forecast missed by</dt>
            <dd>{landing ? formatPixels(landing.distance) : '—'}</dd>
          </div>
          <div>
            <dt className="t-meta">Half of the particles within</dt>
            <dd>{agreement ? formatPixels(agreement.score.median) : '—'}</dd>
          </div>
          <div>
            <dt className="t-meta">99% of particles within</dt>
            <dd>{agreement ? formatPixels(agreement.score.p99) : '—'}</dd>
          </div>
          <div>
            <dt className="t-meta">Frames since the same start</dt>
            <dd>{agreement ? count(agreement.steps) : '—'}</dd>
          </div>
        </dl>}
        <p className="trace__note t-meta">
          {status && !status.api && 'There is no GPU here to compare with; the picture is the CPU’s own.'}
          {trouble && TROUBLE[trouble]}
          {status?.api && status.particles < PARTICLES && `This processor keeps up with ${count(status.particles)} of the ${count(PARTICLES)} particles.${pixel ? ' Ink of the others is missing from what it draws.' : ''}`}
        </p>
      </div>

      <div className="trace__right">
        <div className="trace__head t-meta">
          {pixel?.event && pixel.event.particle !== null ? (
            <Choices label="Shader" options={STAGES} value={pixel.stage} onChoose={(stage) => show({ stage })} />
          ) : (
            <span className="trace__chain">
              {pixel?.event && 'The pass that dims the picture'}
              {subject === 'folds' && (derivative ? 'Written by the compiler' : 'The derivative is not here yet')}
              {subject === 'limits' && 'Every run there could be'}
              {!pixel && subject !== 'limits' && shown && (current !== null ? callChain(shown, current) : `${shown.shader.entry.name}, at the end of the run`)}
            </span>
          )}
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

        <Listing
          ref={listingRef}
          name={language}
          lines={lines}
          notes={subject === 'limits' ? null : notes}
          strips={strips}
          kept={answer?.kept}
          mapped={chosenRow ? lineOf(chosenRow.end) : mapped ? mapped.line - 1 : undefined}
          active={subject !== 'limits' && shown && current !== null ? lineAt(starts, shown.nodes[current].end) : null}
          verb={subject === 'map' ? 'Map' : 'Why'}
          onAsk={ask}
        />

        <div className="trace__foot">
          {subject === 'limits' ? (
            <Scrubber
              id="trace-row"
              label="Strip"
              value={(row ?? 0) + 1}
              most={rows?.length ?? 1}
              says={rows && `line ${lineOf(rows[row ?? 0].end) + 1}: ${describe(rows[row ?? 0])}`}
              onMove={(next) => {
                setRow(next - 1);
                scrollTo(lineOf(rows![next - 1].end), 0.4, false);
              }}
            />
          ) : subject !== 'folds' && (
            <Scrubber
              id="trace-step"
              label="Statement"
              value={position}
              most={steps}
              disabled={!shown}
              says={shown && current !== null ? `line ${lineAt(starts, shown.nodes[current].end) + 1}, ${callChain(shown, current)}` : undefined}
              onMove={(next) => {
                run(false);
                setPlayhead(next);
              }}
            />
          )}
          <div className="trace__why" role="status">
            {answer ? (
              <Because {...answer} />
            ) : chosenRow ? (
              <Within row={chosenRow} line={lineOf(chosenRow.end) + 1} seen={chosenRow.ranges.map((_, k) => seenOf(sight, row!, k))} />
            ) : (
              <p>{failed ? 'This browser cannot run the shader outside the GPU: it has no WebAssembly SIMD. The source above is still what the field runs.' : forgotten ? 'This frame is the oldest that is kept: where its particles came from is no longer known.' : (subject !== 'folds' || derivative) && WORDS[subject].hint}</p>
            )}
            {answer ? (
              <button type="button" className="playground__reset t-meta" onClick={() => setAsked(null)}>Show all</button>
            ) : subject !== 'folds' && subject !== 'limits' && (
              <button type="button" className="playground__reset t-meta" disabled={!shown} onClick={() => shown && ask(current ?? shown.steps.findLast((step) => shown.values[step].length)!)}>{subject === 'map' ? 'Map this value' : 'Why this value?'}</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
