'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import Beginnings from '@/components/trace/Beginnings';
import Choices from '@/components/trace/Choices';
import DragPanel from '@/components/trace/DragPanel';
import Edges from '@/components/trace/Edges';
import Listing, { scrollToLine } from '@/components/trace/Listing';
import ShaderFigures from '@/components/trace/ShaderFigures';
import ShaderStage from '@/components/trace/ShaderStage';
import ShaderSteps from '@/components/trace/ShaderSteps';
import { ShaderText, ShaderVerdict } from '@/components/trace/ShaderText';
import { bringIntoView, useFocusKept } from '@/components/trace/keepInView';
import { useEdges } from '@/components/trace/useEdges';
import { useHand } from '@/components/trace/useHand';
import { useLatest } from '@/components/trace/useLatest';
import { useLine } from '@/components/trace/useLine';
import { PICTURES, useQuestion, type Picture } from '@/components/trace/useQuestion';
import { useRun } from '@/components/trace/useRun';
import { useShaderText } from '@/components/trace/useShaderText';
import { useStudio } from '@/components/trace/useStudio';
import { useZoom } from '@/components/trace/useZoom';
import ZoomPanel, { times } from '@/components/trace/ZoomPanel';
import { callChain, lineAt, lineStarts } from '@/lib/trace/annotate';
import { typeset, withoutNews, type Piece } from '@/lib/trace/listing';
import { SAMPLES } from '@/lib/trace/samples';
import { tellingLine } from '@/lib/trace/telling';

const SIDES = [['values', 'Values'], ['edit', 'Edit']] as const;
const BEGINNINGS = SAMPLES.map(({ name, source }) => ({ name, text: source }));

/** A visitor's shader, run on their GPU, with every number that one of its pixels came from. */
export default function ShaderLab() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const listingRef = useRef<HTMLOListElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [side, setSide] = useState<(typeof SIDES)[number][0]>('values');
  useFocusKept(stageRef);

  const studio = useStudio(stageRef, canvasRef, ({ trace }) => written.adopt(trace.shader));
  const { finding, playing, setPlaying, halt } = studio;
  const question = useQuestion();
  const { picture, asked, edging, dragging, zooming } = question;
  const written = useShaderText(studio, {
    onTaken(seen) {
      zoom.keep(seen);
      hand.handRef.current?.forget();
      studio.setFinding(null);
      question.show(dragging || zooming ? picture : 'colour');
    },
    onStuck: () => setSide('edit'),
  });
  const { fragment, source, turn } = written;
  const starts = useMemo(() => lineStarts(source), [source]);
  const lineOf = useCallback((at: number) => lineAt(starts, at) + 1, [starts]);
  /** Brings a line into sight, counted from 0. */
  const reveal = (line: number) => scrollToLine(listingRef.current, line, 0.4, false);

  const edges = useEdges(studio, fragment, question, lineOf, stageRef, (at) => reveal(lineOf(at) - 1));
  const hand = useHand(studio, written, dragging, stageRef);
  const zoom = useZoom(studio, written, zooming, stageRef, lineOf);
  const run = useRun(edges.beside ?? (finding?.trace.shader === fragment ? (finding?.trace ?? null) : null), starts, question);
  const { trace, current } = run;
  const line = useLine(studio, fragment, question, run);

  const { held, mover } = hand;
  const typesetRef = useRef<Piece[][]>([]);
  const lines = useMemo(() => (typesetRef.current = withoutNews(typeset(source, held), typesetRef.current)), [source, held]);
  const heldLine = mover ? lineOf(mover.start) - 1 : null;
  useEffect(() => {
    if (heldLine !== null) scrollToLine(listingRef.current, heldLine, 0.4, false);
  }, [heldLine, side]);
  const opening = lines.findIndex((pieces) => pieces.some((piece) => piece.kind === 'call' && /^main(Image)?$/.test(piece.text)));
  useEffect(() => scrollToLine(listingRef.current, opening, 0.02), [turn, opening, side]);

  /** Another picture. If it is one of a line and nobody has chosen any, a line is taken that has something to show. */
  const choose = (next: Picture) => {
    if (edges.chosen) studio.move(studio.place.x, studio.place.y); // Whoever leaves an edge stays at its pixel.
    if (next !== 'value' && next !== 'times') {
      if (next !== 'colour') halt();
      return question.show(next, next === 'colour');
    }
    if (asked?.own) return question.ask(next, asked);
    if (!fragment || !finding) return;
    const found = tellingLine(fragment, finding.moment, next);
    if (typeof found === 'string') return question.ask(next, found);
    question.ask(next, { at: found.start, own: false });
    reveal(lineOf(found.end) - 1);
  };
  const askRef = useLatest((event: number) => {
    if (!trace) return;
    setPlaying(false);
    if (edges.chosen) studio.move(studio.place.x, studio.place.y);
    question.ask(picture === 'times' ? picture : 'value', { at: trace.nodes[event].start, own: true });
    reveal(run.lineOf(event));
    bringIntoView(stageRef.current!, listingRef.current);
  });
  const ask = useCallback((event: number) => askRef.current(event), [askRef]); // The listing is drawn anew if this changes.
  const seek = (next: number) => {
    setPlaying(false);
    question.seek(next);
    if (trace && next) reveal(run.lineOf(trace.steps[next - 1]));
  };
  /** Opens the editor with everything selected, so that the next thing pasted takes its place. */
  const paste = () => {
    setSide('edit');
    requestAnimationFrame(() => {
      textRef.current?.focus();
      textRef.current?.select();
    });
  };

  /** The lines that have a part in what is on the picture, from 0. */
  const counted = zooming ? zoom.losses?.losses.map(({ start }) => lineOf(start)) : edging ? edges.makers : dragging ? hand.grasp?.handles?.map(({ literal }) => lineOf(literal.start)) : undefined;
  const parts = edging || dragging || zooming ? (counted?.length ? new Set(counted.map((each) => each - 1)) : undefined) : run.answer?.kept;
  const mapped = dragging ? heldLine : line.shown && line.node ? lineOf(line.node.end) - 1 : edging && edges.chosen?.causes.length ? lineOf(edges.chosen.causes[0].start) - 1 : null;
  const engine = studio.failed ? 'Not running here' : !finding ? (written.refused ? 'Nothing to run yet' : 'Starting')
    : `WebGL2 · ${finding.size.join(' × ')} · ${finding.moment.time.toFixed(2)} s${zoom.part && zoom.part.scale < 1 ? ` · ${times(zoom.part.scale)}` : ''}`;

  return (
    <div className="trace shader grid">
      <div className="trace__left">
        <div className="trace__head t-meta">
          <span className="trace__engine">{engine}</span>
          <Choices label="Picture" options={PICTURES} value={picture} onChoose={choose} />
        </div>
        <ShaderStage {...{ stageRef, canvasRef, picture, studio, edges, hand, zoom, lineOf }} />

        <div className="trace__controls">
          <button type="button" className="button button--solid" disabled={!finding} onClick={() => { if (!playing) question.seek(null); setPlaying(!playing); }}>
            <Icon name={playing ? 'pause' : 'play'} />
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="button" disabled={!finding} onClick={() => { setPlaying(false); studio.studioRef.current?.step(); }}>One frame</button>
          <button type="button" className="button" disabled={!finding} onClick={() => { if (dragging) hand.handRef.current?.letGo(); if (edging) edges.turnTo(1); else studio.move(Math.random(), Math.random()); }}>Another<span className="visually-hidden"> {edging ? 'edge' : 'pixel'}</span></button>
          <button type="button" className="button" onClick={paste}>Paste yours</button>
        </div>
        {edging && <Edges {...edges} {...{ lineOf, source, playing }} onOnly={edges.setOnly} />}
        {dragging && <DragPanel hand={hand} lineOf={lineOf} changing={heldLine === null ? undefined : lines[heldLine]} />}
        {zooming && <ZoomPanel zoom={zoom} lineOf={lineOf} width={finding?.size[0] ?? 0} heard={line.heard} onLine={(at) => { setSide('values'); reveal(lineOf(at) - 1); }} />}
        <Beginnings of={BEGINNINGS} mine={written.mine} onChoose={written.begin} />
        <ShaderFigures {...{ studio, question, run, line, edges, hand, zoom }} />
      </div>

      <div className="trace__right">
        <div className="trace__head t-meta">
          <Choices label="Shader" options={SIDES} value={side} onChoose={setSide} />
          <span className="trace__chain">{side === 'values' && trace && (current !== null ? callChain(trace, current) : `${trace.shader.entry.name}, at the end of the run`)}</span>
        </div>
        {side === 'values' ? (
          <Listing
            ref={listingRef}
            name={String(turn)}
            lines={lines}
            notes={run.notes}
            kept={parts}
            mapped={mapped ?? undefined}
            active={!edging && trace && current !== null ? run.lineOf(current) : null}
            verb="Map"
            onAsk={ask}
          />
        ) : <ShaderText textRef={textRef} written={written} />}
        <div className="trace__foot">
          {side === 'values' ? <ShaderSteps {...{ run, question, playing }} beside={edges.beside !== null} onSeek={seek} onAsk={ask} /> : <ShaderVerdict written={written} />}
        </div>
      </div>
    </div>
  );
}
