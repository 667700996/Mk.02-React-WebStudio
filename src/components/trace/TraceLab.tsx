'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Icon from '@/components/Icon';
import Choices from '@/components/trace/Choices';
import FoldsPanel from '@/components/trace/FoldsPanel';
import LimitsPanel from '@/components/trace/LimitsPanel';
import Listing, { scrollToLine } from '@/components/trace/Listing';
import MapPanel from '@/components/trace/MapPanel';
import PixelPanel from '@/components/trace/PixelPanel';
import { SUBJECTS, WORDS, type Subject } from '@/components/trace/subjects';
import TraceFigures from '@/components/trace/TraceFigures';
import TraceStage, { type Layers } from '@/components/trace/TraceStage';
import TraceWhy from '@/components/trace/TraceWhy';
import { bringIntoView, useFocusKept } from '@/components/trace/keepInView';
import { useFlow } from '@/components/trace/useFlow';
import { useDerivative, useFolds } from '@/components/trace/useFolds';
import { useLatest } from '@/components/trace/useLatest';
import type { Trouble } from '@/components/trace/useLayer';
import { usePixel } from '@/components/trace/usePixel';
import { useRun } from '@/components/trace/useRun';
import { useSession } from '@/components/trace/useSession';
import { useStrips } from '@/components/trace/useStrips';
import { useValueMap } from '@/components/trace/useValueMap';
import { followFlowLinks } from '@/lib/linkedFlow';
import type { Trace } from '@/lib/shader/interpret';
import { callChain, count, lineAt, lineStarts } from '@/lib/trace/annotate';
import { typeset, type Piece } from '@/lib/trace/listing';
import { PARTICLES } from '@/lib/trace/session';
import type { Language } from '@/lib/trace/twin';
import type { Lookout } from '@/lib/trace/watch';

const LawEditor = dynamic(() => import('@/components/trace/LawEditor').catch(() => ({ default: () => <p className="law t-meta">The editor could not be fetched. Reload the page to try again.</p> })), {
  ssr: false,
  loading: () => <div className="law" />,
});

const WatchPanel = dynamic(() => import('@/components/trace/WatchPanel').catch(() => ({ default: () => <p className="watch t-meta">The lookout could not be fetched. Reload the page to try again.</p> })), {
  ssr: false,
  loading: () => <div className="watch" />,
});

const LANGUAGES = [['wgsl', 'WGSL'], ['glsl', 'GLSL']] as const;
const STAGES = [['update', 'What moved it'], ['vertex', 'What placed it'], ['fragment', 'What coloured it']] as const;
const TROUBLE: Record<Trouble, string> = {
  offline: 'The code for this could not be fetched. Choose it again to retry.',
  unsupported: 'This browser cannot draw this: it needs WebGL2, and the folds need floating-point textures as well.',
  broken: 'The graphics driver refused this map; another value may do.',
};
/** If more than this share of the particles leave at every step, they last for twenty steps on average, and ink takes longer to come. */
const SCATTERED = 1 / 20;
const NO_TWIN = 'This browser cannot run the shader outside the GPU: it has no WebAssembly SIMD. The source above is still what the field runs.';
const FORGOTTEN = 'This frame is the oldest that is kept: where its particles came from is no longer known.';

/** The map's first subject is the potential, whose contours the particles follow: the flow is its curl. */
const firstMapped = (trace: Trace) =>
  trace.steps.find((step) => trace.nodes[step].op === 'return' && trace.calls[trace.call[step]].func.name === 'potential') ?? trace.steps.at(-1)!;

/** Where the source's `main` begins: the part worth seeing first. */
const mainLine = (lines: Piece[][]) => lines.findIndex((line) => line.some((piece) => piece.kind === 'call' && piece.text === 'main'));

/** The site's own field, with every number that one of its particles or pixels came from. */
export default function TraceLab({ sources }: { sources: Record<Language, string> }) {
  const layers: Layers = { stageRef: useRef(null), mapRef: useRef(null), foldsRef: useRef(null), hostRef: useRef(null), overlayRef: useRef(null), ringRef: useRef(null) };
  const { stageRef } = layers;
  const listingRef = useRef<HTMLOListElement>(null);
  const [subject, setSubject] = useState<Subject>('particle');
  /** Statements run so far, or null for all of them, and where the statement asked about begins: that outlives any one trace. */
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [asked, setAsked] = useState<{ at: number } | null>(null);
  /** What is written under the picture: another flow, or a condition to stop at. */
  const [open, setOpen] = useState<'flow' | 'stop' | null>(null);
  const [condition, setCondition] = useState('');
  useFocusKept(stageRef);

  const map = useValueMap(layers.mapRef);
  const folds = useFolds(layers.foldsRef, layers.ringRef);
  const field = useSession(layers, {
    onMoment: (moment) => [map, folds, strips].forEach(({ show }) => show(moment)),
    onTheme: (theme) => [map, folds].forEach(({ setTheme }) => setTheme(theme)),
    onResize(...size) {
      [map, folds].forEach(({ resize }) => resize(...size));
      pixels.forget();
      setSubject((now) => (now === 'pixel' ? 'particle' : now));
    },
    onReading: (...read) => strips.limits.read(...read),
    onRepaint: () => pixel && pixels.inspect(pixel.report.place), // Its ink is another one now.
    onLinked({ language, body }) {
      flow.write(language, body);
      setOpen('flow');
    },
  });
  const { sessionRef, resumeRef, language, playing, setPlaying, status, run: play } = field;
  /** Back to the end of the run, with nothing asked. */
  const rewind = () => {
    setPlayhead(null);
    setAsked(null);
  };
  const pixels = usePixel(field, rewind);
  const { pixel, inspect } = pixels;
  const flow = useFlow(field, (law) => {
    rewind();
    map.close(); // It opens again, at the new potential.
    folds.setFlow(law.shader.glsl);
    if (!playing && !pixel) sessionRef.current?.step();
  });
  const { law } = flow;

  const written = (law?.source ?? sources)[language];
  const latest = pixel?.event ? pixels.trace : field.trace;
  // Under the folds stands what draws them: the derivative that the compiler wrote.
  const derivative = useDerivative(subject === 'folds', language, law?.shader[language]);
  const source = derivative ?? ((latest?.shader.language === language && latest.shader.source) || written);
  const lines = useMemo(() => typeset(source), [source]);
  const starts = useMemo(() => lineStarts(source), [source]);
  const lineOf = useCallback((at: number) => lineAt(starts, at), [starts]);
  // Between a change of language and its first trace, the old trace belongs to other text.
  const run = useRun(subject !== 'folds' && latest?.shader.language === language ? latest : null, starts, { playhead, asked });
  const { trace, current } = run;
  const strips = useStrips(subject === 'limits', { written, source, language, notes: run.notes, lineOf });

  const { mapped, aim } = map;
  const trouble = map.trouble ?? folds.trouble;
  const scattered = status !== null && status.leaving > SCATTERED && subject !== 'map' && subject !== 'folds';
  const scrollTo = useCallback((...where: [line: number, share: number, always?: boolean]) => scrollToLine(listingRef.current, ...where), []);

  // A module of two shaders opens at the one that ran.
  const opening = pixels.trace && trace ? lineOf(trace.shader.entry.start) : mainLine(lines);
  useEffect(() => scrollTo(opening, 0.02), [lines, opening, scrollTo]);
  useEffect(() => {
    if (trace && current !== null) scrollTo(lineOf(trace.nodes[current].end), 0.4);
  }, [trace, current, lineOf, scrollTo]);

  // A map opens at the potential, and again when the language changes under it.
  useEffect(() => {
    if (subject !== 'map' || mapped || pixel || !trace || map.trouble) return;
    const first = firstMapped(trace);
    const line = lineOf(trace.nodes[first].end);
    void aim(trace, first, line + 1);
    scrollTo(line, 0.4);
  }, [subject, mapped, map.trouble, pixel, trace, lineOf, aim, scrollTo]);

  const ready = !!status;
  useEffect(() => {
    if (ready) sessionRef.current?.setMarks(WORDS[subject].marks);
  }, [subject, ready, sessionRef]);

  useEffect(followFlowLinks, []);

  const askRef = useLatest((event: number) => {
    if (!latest) return;
    const line = lineOf(latest.nodes[event].end);
    if (subject === 'map') {
      bringIntoView(stageRef.current!, listingRef.current);
      return void aim(latest, event, line + 1);
    }
    resumeRef.current = false;
    setPlaying(false);
    setAsked({ at: latest.nodes[event].start });
    scrollTo(line, 0.4, false);
  });
  const ask = useCallback((event: number) => askRef.current(event), [askRef]); // The listing is drawn anew if this changes.

  const choose = (next: Subject) => {
    if (next === subject && !trouble) return;
    if (next === 'pixel') resumeRef.current = playing;
    if (next !== 'particle' && open === 'stop') setOpen(null); // A lookout is for particles.
    setSubject(next);
    strips.choose(null);
    map.close();
    folds.close();
    if (next === 'folds') {
      sessionRef.current?.point(0, 0, false);
      void folds.open();
    }
    inspect(next === 'pixel' ? 'followed' : null);
    if (subject === 'pixel' && resumeRef.current) setPlaying(true);
  };
  const another = () => {
    if (subject === 'pixel') inspect('any');
    else if (subject === 'folds') void folds.drop();
    else sessionRef.current?.pick();
  };

  const { setOutlook } = field;
  const lookOut = useCallback((lookout: Lookout | null) => {
    setOutlook(null);
    sessionRef.current?.watch(lookout);
  }, [setOutlook, sessionRef]);

  const panel = () => {
    if (pixel) {
      const follow = (particle: number) => {
        choose('particle');
        sessionRef.current?.pick(particle);
      };
      return <PixelPanel report={pixel.report} gpu={pixel.gpu} hasGpu={Boolean(status?.api)} chosen={pixel.event} onChoose={(event) => pixels.show({ event })} onFollow={follow} />;
    }
    if (subject === 'folds') return <FoldsPanel horizon={folds.horizon} reading={folds.reading} ring={folds.ring} onHorizon={folds.setHorizon} />;
    if (subject === 'limits') {
      const { limits, horizon, setHorizon } = strips;
      /** Writes a flow into the editor that has no value left of the middle. */
      const breakIt = () => {
        flow.write(language, '  return sqrt(p.x);');
        setOpen('flow');
      };
      return <LimitsPanel {...limits} particles={limits.count} hasGpu={Boolean(status?.api)} inSight={field.inSight} source={written} lineOf={lineOf} horizon={horizon} onHorizon={setHorizon} onBreak={law ? null : breakIt} />;
    }
    if (mapped) return <MapPanel mapped={mapped} reading={map.reading} first={map.first} onComponent={(component) => field.trace && map.draw(field.trace, { ...mapped, component })} />;
    return <TraceFigures field={field} />;
  };

  const engine = field.failed ? 'Not running here' : !status ? 'Starting' : status.api === 'webgpu' ? 'WebGPU' : status.api === 'webgl2' ? 'WebGL2' : 'CPU alone';
  const chain = pixel?.event ? 'The pass that dims the picture'
    : subject === 'folds' ? (derivative ? 'Written by the compiler' : 'The derivative is not here yet')
    : subject === 'limits' ? 'Every run there could be'
    : !pixel && trace && (current !== null ? callChain(trace, current) : `${trace.shader.entry.name}, at the end of the run`);
  const hint = field.failed ? NO_TWIN : pixels.forgotten ? FORGOTTEN : subject === 'folds' && !derivative ? '' : null;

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
        <TraceStage {...{ layers, subject, field, folds }} asked={pixels} lostAt={strips.lostAt} describedBy={scattered ? 'trace-note' : undefined} />
        <p className="trace__note t-meta" id="trace-note">
          {scattered && `At every step ${Math.round(status.leaving * 100)}% of the particles leave, before their ink shows. `}
          {status && !status.api && 'There is no GPU here to compare with; the picture is the CPU’s own. '}
          {trouble && `${TROUBLE[trouble]} `}
          {status?.api && status.particles < PARTICLES && `This processor keeps up with ${count(status.particles)} of the ${count(PARTICLES)} particles.${pixel ? ' Ink of the others is missing from what it draws.' : ''}`}
        </p>

        <div className="trace__controls">
          <button type="button" className="button button--solid" disabled={!status} onClick={() => { rewind(); if (subject === 'pixel') choose('particle'); play(!playing); }}>
            <Icon name={playing ? 'pause' : 'play'} />
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="button" disabled={!status} onClick={() => { play(false); sessionRef.current?.step(); if (subject === 'pixel') inspect(pixel?.report.place ?? 'followed'); }}>One frame</button>
          <button type="button" className="button" disabled={!status} onClick={another}>{WORDS[subject].next[0]}<span className="visually-hidden">{WORDS[subject].next[1]}</span></button>
          {subject === 'particle' && <button type="button" className="button" disabled={!status} aria-expanded={open === 'stop'} onClick={() => setOpen(open === 'stop' ? null : 'stop')}>Stop when</button>}
          <button type="button" className="button" disabled={!status} aria-expanded={open === 'flow'} onClick={() => setOpen(open === 'flow' ? null : 'flow')}>Edit flow</button>
        </div>
        {open === 'flow' && <LawEditor key={flow.writings} language={language} law={law} drafts={flow.drafts} onLaw={flow.enact} />}
        {open === 'stop' && <WatchPanel text={condition} onText={setCondition} language={language} law={law} playing={playing} report={field.outlook} onLookout={lookOut} />}
        {panel()}
      </div>

      <div className="trace__right">
        <div className="trace__head t-meta">
          {pixel?.event && pixel.event.particle !== null
            ? <Choices label="Shader" options={STAGES} value={pixel.stage} onChoose={(stage) => pixels.show({ stage })} />
            : <span className="trace__chain">{chain}</span>}
          <Choices
            label="Shader language"
            options={LANGUAGES}
            value={language}
            onChoose={(value) => {
              field.setLanguage(value);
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
          notes={subject === 'limits' ? null : run.notes}
          strips={strips.strips}
          kept={run.answer?.kept}
          mapped={strips.chosen ? lineOf(strips.chosen.end) : mapped ? mapped.line - 1 : undefined}
          active={subject !== 'limits' && current !== null ? run.lineOf(current) : null}
          verb={subject === 'map' ? 'Map' : 'Why'}
          onAsk={ask}
        />
        <TraceWhy
          {...{ subject, run, strips, lineOf, hint }}
          onSeek={(next) => { play(false); setPlayhead(next); }}
          onStrip={(row) => { strips.choose(row); scrollTo(lineOf(strips.rows![row].end), 0.4, false); }}
          onAsk={ask}
          onShowAll={() => setAsked(null)}
        />
      </div>
    </div>
  );
}
