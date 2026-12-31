'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import Because from '@/components/trace/Because';
import Beginnings from '@/components/trace/Beginnings';
import Choices from '@/components/trace/Choices';
import CopyLink from '@/components/trace/CopyLink';
import DragPanel from '@/components/trace/DragPanel';
import Edges, { EdgeTags, linesOf } from '@/components/trace/Edges';
import Grip from '@/components/trace/Grip';
import Listing, { scrollToLine } from '@/components/trace/Listing';
import Scrubber from '@/components/trace/Scrubber';
import { bringIntoView, useFocusKept } from '@/components/trace/keepInView';
import { useLoupe } from '@/components/trace/useLoupe';
import ZoomPanel, { Seam, times } from '@/components/trace/ZoomPanel';
import { followTheme } from '@/lib/fieldTheme';
import { arrowOf } from '@/lib/keyboard';
import { followAddress, writeAddress } from '@/lib/linkedFlow';
import { motionPaused } from '@/lib/motion';
import { compileFragment } from '@/lib/shader/fragment';
import type { TraceNode } from '@/lib/shader/interpret';
import type { Fragment } from '@/lib/shader/ir';
import { annotate, callChain, count, describeEvent, explain, formatValue, lineAt, lineStarts, typeOf } from '@/lib/trace/annotate';
import type { Heard } from '@/lib/trace/bench';
import { digitsOf, lossesOf, MOST } from '@/lib/trace/digits';
import { eventOf, runAt, type Edge } from '@/lib/trace/edges';
import { createHand, type Grasp, type Hand } from '@/lib/trace/hand';
import type { Inquiry } from '@/lib/trace/inquiry';
import { typeset, withoutNews, type Piece } from '@/lib/trace/listing';
import { WHOLE, type Part } from '@/lib/trace/loupe';
import { TooSlow } from '@/lib/trace/screen';
import { numbersIn, spell } from '@/lib/trace/numbers';
import { canOverhear } from '@/lib/trace/overhear';
import { SAMPLES } from '@/lib/trace/samples';
import { fromShaderHash, toShaderHash } from '@/lib/trace/shaderLink';
import { COLOURS, createStudio, EDGES, SEAM, type Finding, type Look, type Studio } from '@/lib/trace/studio';

const REDUCED = '(prefers-reduced-motion: reduce)';
const SETTLE = 350;
/** How far beside an edge a click may be, in pixels of the page. */
const NEAR = 16;
/** And how far from what is held, to take hold of it again. */
const KNOB = 24;
/** How much closer a click goes, and in how many milliseconds. */
const CLOSER = 8;
const pointOf = ([x, y]: readonly [number, number]) => ({ x, y });
const JOURNEY = 900;
const SIDES = [['values', 'Values'], ['edit', 'Edit']] as const;
const PICTURES = [['colour', 'Colour'], ['value', 'This line'], ['times', 'How often'], ['edges', 'Edges'], ['drag', 'Drag'], ['zoom', 'Zoom']] as const;
type Picture = (typeof PICTURES)[number][0];
const BEGINNINGS = SAMPLES.map(({ name, source }) => ({ name, text: source }));

const numbers = (value: readonly number[]) => formatValue(value, { scalar: 'f32' });

/** Compiles the text, or says in a sentence what is wrong with it. */
function compile(text: string): Fragment | string {
  try {
    return compileFragment(text);
  } catch (error) {
    const { message, line, column } = error as { message: string; line?: number; column?: number };
    return line ? `Line ${line}, column ${column}: ${message.replace(/^\d+:\d+ /, '')}.` : 'The site’s compiler could not follow it.';
  }
}

/** The first complaint of the browser's own compiler, whose lines are the visitor's. */
const complaint = (error: unknown) => {
  const [, line, words] = /ERROR: \d+:(\d+): (.+)/.exec(String((error as Error).message)) ?? [];
  return words ? `This GPU’s own compiler refused line ${line}: ${words}.` : 'This GPU’s own compiler refused it.';
};

/** The four corners of a colour, as bytes, so that what looks the same counts as the same. */
const bytes = (value: readonly number[]) => value.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255));
const alike = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 1e-4 * Math.max(1, Math.abs(v)) || Object.is(v, b[i]));

/** A visitor's shader, run on their GPU, with every number that one of its pixels came from. */
export default function ShaderLab() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const listingRef = useRef<HTMLOListElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const studioRef = useRef<Studio | null>(null);
  /** The line asked about, also at a pixel whose run never comes to it. */
  const askedRef = useRef<TraceNode | null>(null);

  const [text, setText] = useState(SAMPLES[0].source);
  /** What the visitor wrote or brought, kept while they look at a sample. */
  const [mine, setMine] = useState<string | null>(null);
  const [fragment, setFragment] = useState<Fragment | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  /** Shaders that have been in force. */
  const [turn, setTurn] = useState(0);
  const [side, setSide] = useState<(typeof SIDES)[number][0]>('values');
  const [playing, setPlaying] = useState(false);
  const [finding, setFinding] = useState<Finding | null>(null);
  /** What the GPU said last, and of what. */
  const [answered, setAnswered] = useState<{ said: Heard; look: Look } | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const [place, setPlace] = useState({ x: 0.5, y: 0.5 });
  /** Statements run so far, or null for all of them. */
  const [playhead, setPlayhead] = useState<number | null>(null);
  /** Source offset of the statement asked about: it outlives any one trace. */
  const [asked, setAsked] = useState<number | null>(null);
  const [picture, setPicture] = useState<Picture>('colour');
  const [undrawn, setUndrawn] = useState(false);
  /** The edges of a picture that stands still, the one that is looked at, and the line whose edges count. */
  const [inquiry, setInquiry] = useState<Inquiry | null>(null);
  const [chosen, setChosen] = useState<Edge | null>(null);
  const [only, setOnly] = useState<number | null>(null);
  /** What is held in the picture, and the text that the hand has made last. */
  const [grasp, setGrasp] = useState<Grasp | null>(null);
  const handRef = useRef<Hand | null>(null);
  const madeRef = useRef<Fragment | null>(null);
  /** What the hand has made of the text, once it has let go. */
  const [left, setLeft] = useState<{ first: string; text: string } | null>(null);
  const touchRef = useRef(false);
  /** The part of the picture that is seen, how much of it is in 32 bits, and why it may be all of it. */
  const [part, setPart] = useState<Part | null>(null);
  const partRef = useRef<Part | null>(null);
  /** The part to go on with when a changed text comes into force. */
  const keptRef = useRef<Part | null>(null);
  const [split, setSplit] = useState(SEAM);
  /** Nothing is left to go closer to. */
  const [smooth, setSmooth] = useState(false);
  const [narrow, setNarrow] = useState<string | null>(null);

  useEffect(() => {
    const studio = createStudio(canvasRef.current!, {
      onFinding: (found) => {
        setFinding(found);
        // A text that the hand has made comes with the numbers that it gives.
        if (madeRef.current === found.trace.shader) setFragment(madeRef.current);
      },
      onHeard: (said, look) => setAnswered({ said, look }),
      onInquiry: (next) => {
        setInquiry(next);
        if (!next) [setChosen, setOnly].forEach((set) => set(null));
      },
      onPart: (next, place) => {
        partRef.current = next;
        setPart(next);
        setPlace(place);
        setSmooth(false);
      },
      onRange: (low, high) => setRange((now) => (now?.[0] === low && now[1] === high ? now : [low, high])),
    });
    if (!studio) return setFailed(true);
    studioRef.current = studio;
    const hand = createHand({
      studio,
      onChange: setGrasp,
      onText: (next) => {
        madeRef.current = next;
        [setMine, setText].forEach((set) => set(next.source));
      },
      onRest: (made) => writeAddress(toShaderHash(made)),
      onLeft: (first, text) => setLeft((last) => ({ first: last?.text === first ? last.first : first, text })),
    });
    handRef.current = hand;
    const bring = (hash: string) => {
      const linked = fromShaderHash(hash);
      if (linked) [setMine, setText].forEach((set) => set(linked));
      else if (!hash) setText(SAMPLES[0].source);
    };
    bring(window.location.hash);

    const stage = stageRef.current!;
    const resizer = new ResizeObserver(() => studio.resize(stage.clientWidth, stage.clientHeight, Math.min(2, window.devicePixelRatio || 1)));
    resizer.observe(stage);
    const seen = new IntersectionObserver((entries) => studio.setVisible(entries.at(-1)!.isIntersecting)); // Several may come at once.
    seen.observe(stage);
    const unfollow = followTheme((theme) => studio.setTheme(theme));
    // Under reduced motion the page opens on one frame; playing it is the visitor's call.
    setPlaying(!matchMedia(REDUCED).matches && !motionPaused.get());
    const unsubscribe = motionPaused.subscribe(() => setPlaying(!motionPaused.get()));
    const unlink = followAddress(bring);
    return () => {
      unlink();
      unsubscribe();
      unfollow();
      seen.disconnect();
      resizer.disconnect();
      hand.dispose();
      studio.dispose();
      studioRef.current = null;
    };
  }, []);

  useEffect(() => studioRef.current?.setPlaying(playing), [playing]);
  // What is held is held in one moment of one picture.
  useEffect(() => {
    if (playing || picture !== 'drag') handRef.current?.letGo();
  }, [playing, picture]);

  // Whatever is written is tried once the writing has settled. The last one that worked goes on until then.
  const inForce = fragment?.source;
  useEffect(() => {
    if (text === inForce || text === madeRef.current?.source) return setRefused(null);
    let overtaken = false;
    const refuse = (why: string) => {
      setRefused(why);
      // Somebody who followed a link should not have to look for the reason.
      if (inForce === undefined) setSide('edit');
    };
    const timer = setTimeout(async () => {
      const next = compile(text);
      const seen = partRef.current;
      if (typeof next === 'string') return refuse(next);
      try {
        if (!(await studioRef.current?.take(next))) return;
        keptRef.current = SAMPLES.some(({ source }) => source === text) ? null : seen;
        handRef.current?.forget();
        madeRef.current = null;
      } catch (error) {
        return overtaken ? undefined : refuse(complaint(error));
      }
      setRefused(null);
      setFragment(next);
      setTurn((now) => now + 1);
      setFinding(null);
      setPlayhead(null);
      setAsked(null);
      setPicture((now) => (now === 'drag' || now === 'zoom' ? now : 'colour'));
      writeAddress(text === SAMPLES[0].source ? '' : toShaderHash(text));
    }, inForce === undefined ? 0 : SETTLE);
    return () => {
      overtaken = true;
      clearTimeout(timer);
      studioRef.current?.cancel();
    };
  }, [text, inForce]);

  const source = fragment?.source ?? text;
  const dragging = picture === 'drag';
  const movers = grasp?.handles ?? [];
  const turned = grasp?.chosen ?? null;
  const mover = movers.find(({ index }) => index === turned)?.literal;
  const first = useMemo(() => (grasp && turned !== null ? numbersIn(grasp.first)[turned] : null), [grasp?.first, turned]); // eslint-disable-line react-hooks/exhaustive-deps
  const held = useMemo(() => (turned === null ? undefined : numbersIn(source)[turned]), [source, turned]);
  const typesetRef = useRef<Piece[][]>([]);
  const lines = useMemo(() => (typesetRef.current = withoutNews(typeset(source, held), typesetRef.current)), [source, held]);
  const starts = useMemo(() => lineStarts(source), [source]);
  const edging = picture === 'edges';
  const literals = useMemo(() => numbersIn(source).length, [source]);
  const lineOf = (offset: number) => lineAt(starts, offset) + 1;
  const heldLine = mover ? lineOf(mover.start) - 1 : null;
  useEffect(() => {
    if (heldLine !== null) scrollToLine(listingRef.current, heldLine, 0.4, false);
  }, [heldLine, side]);
  const pulledAway = !!grasp && grasp.text !== grasp.first;
  const back = pulledAway || left?.text === source;
  /** The lines that make the edge that is looked at, or all of them. */
  const makers = !edging ? [] : chosen ? linesOf(chosen, lineOf) : [...new Set(inquiry?.edges.flatMap((edge) => linesOf(edge, lineOf)))];
  const culprits = movers.length ? new Set(movers.map(({ literal }) => lineOf(literal.start) - 1)) : makers.length ? new Set((only !== null && !chosen ? [only] : makers).map((line) => line - 1)) : undefined;
  // Between two pixels, on this side of the edge: there the run is another one than at the pixel.
  const beside = useMemo(() => (fragment && inquiry && chosen ? runAt(fragment, inquiry.moment, chosen.place).trace : null), [fragment, inquiry, chosen]);
  const trace = beside ?? (finding?.trace.shader === fragment ? (finding?.trace ?? null) : null);
  const steps = trace?.steps.length ?? 0;
  const position = Math.min(playhead ?? steps, steps);
  const notes = useMemo(() => trace && annotate(trace, starts, position), [trace, starts, position]);
  const current = trace && playhead !== null && position ? trace.steps[position - 1] : null;
  const answer = useMemo(() => (trace && asked !== null ? explain(trace, starts, asked, position) : null), [trace, starts, asked, position]);

  /** Where among the steps the line asked about ran: once, or many times in a loop. */
  const rounds = useMemo(() => (trace && asked !== null ? trace.steps.flatMap((step, i) => (trace.nodes[step].start === asked ? [i + 1] : [])) : []), [trace, asked]);
  const round = playhead === null ? null : Math.max(0, rounds.filter((at) => at <= position).length - 1);

  // The picture follows whatever is asked, wherever the pixel goes.
  const node = useMemo(() => {
    if (!trace || asked === null) return null;
    const step = trace.steps.find((each) => trace.nodes[each].start === asked);
    return step === undefined ? (askedRef.current?.start === asked ? askedRef.current : null) : (askedRef.current = trace.nodes[step]);
  }, [trace, asked]);
  const drawable = !!fragment && !!node && canOverhear(fragment, node);
  const size = answer && trace ? Math.min(4, trace.values[answer.event].length) : node ? Math.min(4, typeOf(node).size) : 1;
  const look = useMemo<Look>(() => (picture === 'edges' ? EDGES : picture === 'colour' || picture === 'drag' || picture === 'zoom' || !drawable ? COLOURS : { ask: picture, round, size, node }), [picture, drawable, node, round, size]);
  useEffect(() => {
    let overtaken = false;
    setUndrawn(false);
    studioRef.current?.look(look).catch(() => !overtaken && setUndrawn(true));
    return () => void (overtaken = true);
  }, [look]);
  const zooming = picture === 'zoom';
  useEffect(() => {
    let overtaken = false;
    setNarrow(null);
    if (zooming) {
      studioRef.current?.magnify(keptRef.current ?? WHOLE).catch((error: Error) => !overtaken && setNarrow(error instanceof TooSlow ? 'Your browser draws without a GPU, and with two floats for one it would take minutes.' : error.message.startsWith('The shader') ? 'Your GPU’s compiler refused the shader with two floats for one.' : `${error.message.replace(/^\d+:\d+ /, '')}, and that has no longer form here.`));
    } else {
      setSplit(SEAM);
      void studioRef.current?.magnify(null);
    }
    keptRef.current = null;
    return () => void (overtaken = true);
  }, [zooming, turn]);
  useFocusKept(stageRef);
  const dragged = useLoupe(stageRef, partRef, (next) => studioRef.current?.show(next));
  /** Goes closer, to a place of the picture if there is one, or back. */
  const journey = () => (matchMedia(REDUCED).matches ? 0 : JOURNEY);
  const approach = (by: number, to?: { x: number; y: number }) => studioRef.current?.approach(by, journey(), to);
  // Of another line, or another round, it says nothing about this one.
  const heard = answered?.look === look ? answered.said : undefined;

  const opening = lines.findIndex((line) => line.some((piece) => piece.kind === 'call' && /^main(Image)?$/.test(piece.text)));
  useEffect(() => scrollToLine(listingRef.current, opening, 0.02), [turn, opening, side]);

  const show = useCallback((next: Picture) => {
    setPicture(next);
    if (next === 'edges' || next === 'drag' || next === 'zoom') {
      setPlaying(false);
      setAsked(null);
      setPlayhead(null);
    } else if (chosen) {
      studioRef.current?.pick(place.x, place.y); // Whoever leaves an edge stays at its pixel.
    }
  }, [chosen, place]);
  const ask = useCallback((event: number) => {
    if (!trace) return;
    setPlaying(false);
    setAsked(trace.nodes[event].start);
    show(picture === 'times' ? picture : 'value');
    scrollToLine(listingRef.current, lineAt(starts, trace.nodes[event].end), 0.4, false);
    bringIntoView(stageRef.current!, listingRef.current);
  }, [trace, starts, picture, show]);
  const forget = () => {
    setAsked(null);
    setPicture('colour');
  };
  const move = (x: number, y: number) => {
    const next = { x: Math.max(0, Math.min(0.9999, x)), y: Math.max(0, Math.min(0.9999, y)) };
    setPlace(next);
    studioRef.current?.pick(next.x, next.y);
  };
  /** Looks at one edge: the listing then shows the run on this side of it, up to the decision. */
  const lookAt = (edge: Edge, { width, height }: { width: number; height: number }) => {
    setChosen(edge);
    setPlace({ x: (edge.place[0] + 0.5) / width, y: (edge.place[1] + 0.5) / height });
    const [cause] = edge.causes;
    const run = cause && fragment && inquiry && runAt(fragment, inquiry.moment, edge.place).trace;
    const event = run ? eventOf(run, cause) : -1;
    setPlayhead(run && event >= 0 ? run.steps.findIndex((step) => step >= event) + 1 || null : null);
    if (cause) scrollToLine(listingRef.current, lineAt(starts, cause.start), 0.4, false);
  };
  /** Goes on to another edge, of the chosen line if there is one. */
  const turnTo = (by: number, line = only) => {
    const all = inquiry?.edges.filter((edge) => line === null || linesOf(edge, lineOf).includes(line)) ?? [];
    if (inquiry && all.length) lookAt(all[(all.indexOf(chosen!) + (by < 0 && !all.includes(chosen!) ? 0 : by) + all.length) % all.length], inquiry.moment);
  };
  const pickEdge = async (x: number, y: number) => {
    if (!inquiry) return;
    const { width, height } = inquiry.moment;
    const box = stageRef.current!;
    const far = ({ place: [a, b] }: Edge) => Math.hypot(((a + 0.5) / width - x) * box.clientWidth, ((b + 0.5) / height - y) * box.clientHeight);
    const nearest = inquiry.edges.reduce<Edge | null>((best, edge) => (far(edge) < Math.min(NEAR, best ? far(best) : NEAR) ? edge : best), null);
    const edge = nearest ?? (await studioRef.current?.probe(x, y));
    if (!edge) return setChosen(null); // The whole picture again.
    if (only !== null && !linesOf(edge, lineOf).includes(only)) setOnly(null);
    lookAt(edge, inquiry.moment);
  };
  const at = (event: React.PointerEvent | React.MouseEvent) => {
    const box = stageRef.current!.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width, 1 - (event.clientY - box.top) / box.height] as const;
  };
  /** Takes hold of what is at a place, and follows that pixel. */
  const take = (x: number, y: number, reach?: number) => {
    studioRef.current?.setPlaying(false); // Now, and not with the next drawing of the page.
    setPlaying(false);
    move(x, y);
    void handRef.current?.take(source, x, y, stageRef.current!.clientWidth, reach);
  };
  /** Whether a place is on the knob of what is held. */
  const onKnob = ([x, y]: readonly [number, number]) => grasp?.phase === 'held' && Math.hypot((x - grasp.place[0]) * stageRef.current!.clientWidth, (y - grasp.place[1]) * stageRef.current!.clientHeight) < KNOB;
  const press = (event: React.PointerEvent) => {
    touchRef.current = event.pointerType === 'touch';
    if (!dragging || event.button) return;
    const place = at(event);
    const again = onKnob(place);
    if (touchRef.current && !again) return; // A finger beside the knob may want to scroll. If it only taps, that is a click.
    event.currentTarget.setPointerCapture(event.pointerId);
    if (again) handRef.current?.grab(...place);
    else take(...place);
  };
  const output = trace?.shader.interface.find(({ space }) => space === 'output');
  const last = trace && trace.steps.findLast((step) => { const each = trace.nodes[step]; return each.op === 'set' && each.variable === output; });
  const losses = useMemo(() => (zooming && fragment && finding?.exact && finding.trace.shader === fragment && last != null ? lossesOf(finding.trace, finding.exact.trace, last, (offset) => lineAt(starts, offset)) : null), [zooming, fragment, finding, starts, last]);
  /** Opens the editor with everything selected, so that the next thing pasted takes its place. */
  const paste = () => {
    setSide('edit');
    requestAnimationFrame(() => {
      textRef.current?.focus();
      textRef.current?.select();
    });
  };

  // What both say about the pixel, for whatever is on the picture.
  const line = picture !== 'colour' && !edging && !dragging && !zooming && drawable && !undrawn;
  const colourOf = (run: typeof trace) => (!run || last === undefined || last === null ? null : [...(run.nodes[last] === trace?.nodes[last] ? run.values[last] : run.values[run.steps.findLast((step) => run.nodes[step] === trace?.nodes[last])!])]);
  const full = finding?.exact ? colourOf(finding.exact.trace) : null;
  const here = !trace ? null : !line ? colourOf(trace) : picture === 'times' ? [rounds.length] : answer && [...trace.values[answer.event]].slice(0, 4);
  const there = heard === undefined ? undefined : heard && heard.slice(0, here?.length ?? 1);
  const agree = here && there ? (line ? alike(here, there) : bytes(here).every((v, i) => Object.is(v, bytes(there)[i]))) : null;
  const shown = (value: number[] | null | undefined) => (value === undefined ? '—' : value === null ? 'never computed' : line && picture === 'value' && trace && answer ? (size === 1 ? describeEvent({ ...trace, values: { ...trace.values, [answer.event]: value } }, answer.event) : numbers(value)) : numbers(line ? value : value.slice(0, 3)));
  /** How many edges came out in some way. */
  const tried = (which: (edge: Edge) => boolean) => (inquiry ? String(inquiry.edges.filter(which).length) : '—');
  const right = zooming && full ? [there, finding?.exact?.wide].map((found) => (found ? digitsOf(found.slice(0, full.length), full) : null)) : [];
  const figures = edging ? [
    ['Edges tried', inquiry ? `${inquiry.edges.length}${inquiry.left ? ` of ${inquiry.edges.length + inquiry.left}` : ''}` : '—'],
    ['Explained', tried(({ kind }) => kind === 'found')],
    ['Fast, but steady', tried(({ kind }) => kind === 'steady')],
    ['Not explained', tried(({ kind }) => kind === 'unknown' || kind === 'unseen')],
  ] : dragging ? [
    ['Numbers in the text', String(literals)],
    ['Of them, move it', grasp?.handles ? String(grasp.handles.length) : '—'],
    ['It was, and is now', grasp?.pulled && mover && first ? `${spell(first.value, first)} → ${spell(mover.value, mover)}` : '—'],
    ['Left to your hand', grasp?.pulled ? `${grasp.pulled.off.toFixed(2)} px` : '—'],
  ] : zooming ? [
    ['Digits right in 32 and 48 bits', full ? `${right.map((digits) => digits?.toFixed(1) ?? '—').join(' and ')} of ${MOST.toFixed(1)}` : '—'],
    ['Pixel in 32 bits, on your GPU', shown(there)],
    ['Pixel in 48 bits, on your GPU', finding?.exact ? shown(finding.exact.wide) : '—'],
    ['Pixel in 64 bits, on the CPU', full ? shown(full) : '—'],
  ] : [
    ...(line
      ? [['Lowest on the picture', range ? numbers([range[0]]) : '—'], ['Highest on the picture', range ? numbers([range[1]]) : '—']]
      : [['Pixel', finding ? finding.pixel.join(', ') : '—'], ['Values computed for it', trace ? count(trace.nodes.length) : '—']]),
    ['Pixel, on the CPU', trace ? shown(here) : '—'],
    ['Pixel, on your GPU', shown(there)],
  ];

  return (
    <div className="trace shader grid">
      <div className="trace__left">
        <div className="trace__head t-meta">
          <span className="trace__engine">
            {failed ? 'Not running here' : !finding ? (refused ? 'Nothing to run yet' : 'Starting') : `WebGL2 · ${finding.size.join(' × ')} · ${finding.time.toFixed(2)} s${part && part.scale < 1 ? ` · ${times(part.scale)}` : ''}`}
          </span>
          <Choices label="Picture" options={PICTURES} value={picture} onChoose={(next) => {
            // Without a line there is nothing to draw but the colour, so the last one is taken.
            if ((next === 'value' || next === 'times') && asked === null && trace) setAsked(trace.nodes[trace.steps.at(-1)!].start);
            show(next);
          }} />
        </div>
        <div
          ref={stageRef}
          className="trace__stage"
          role="application"
          data-zoom={zooming || undefined}
          data-grasp={dragging ? (grasp?.phase ?? 'none') : undefined}
          aria-label={dragging ? 'The picture, to be pulled at. Enter takes hold of it at the marked pixel. Then the arrow keys pull, and Escape lets go.' : edging ? 'The picture, with its edges. The arrow keys go from edge to edge.' : zooming ? 'The picture, in 32 bits on the left and in 48 on the right. The arrow keys move the pixel that is followed, Enter goes closer to it, and Escape back.' : 'The picture. The arrow keys move the pixel that is followed.'}
          tabIndex={0}
          onPointerDown={press}
          onPointerUp={() => handRef.current?.release()}
          onPointerCancel={() => handRef.current?.release()}
          onClick={(event) => {
            if (edging) return void pickEdge(...at(event));
            if (zooming && part) return dragged.current ? undefined : approach(CLOSER, pointOf(at(event)));
            if (!dragging) return move(...at(event));
            if (touchRef.current && !onKnob(at(event))) take(...at(event));
          }}
          onPointerMove={(event) => (dragging ? handRef.current?.move(...at(event)) : studioRef.current?.point(...at(event)))}
          onKeyDown={(event) => {
            if (edging && event.key === 'Escape') return setChosen(null);
            if (dragging && event.key === 'Escape') return handRef.current?.letGo();
            if (dragging && event.key === 'Enter') return take(place.x, place.y, 3 * KNOB); // Keys aim less well.
            if (zooming && event.key === 'Enter') return approach(CLOSER, place);
            if (zooming && event.key === 'Escape') return approach(1 / CLOSER);
            const way = arrowOf(event, 10);
            if (!finding || !way) return;
            event.preventDefault();
            if (edging) return turnTo(way[0] - way[1] > 0 ? 1 : -1);
            if (grasp?.phase === 'held') return handRef.current?.nudge(...way);
            move((finding.pixel[0] + 0.5 + way[0]) / finding.size[0], (finding.pixel[1] + 0.5 + way[1]) / finding.size[1]);
          }}
        >
          <canvas ref={canvasRef} aria-hidden="true" />
          {edging && <EdgeTags {...{ inquiry, chosen, only, lineOf }} />}
          {dragging && grasp && <Grip grasp={grasp} />}
          {zooming && part && <Seam split={split} />}
          <i className="shader__pixel" hidden={edging || (dragging && grasp !== null)} style={{ left: `${place.x * 100}%`, top: `${(1 - place.y) * 100}%` }} />
        </div>

        <div className="trace__controls">
          <button type="button" className="button button--solid" disabled={!finding} onClick={() => { if (!playing) setPlayhead(null); setPlaying(!playing); }}>
            <Icon name={playing ? 'pause' : 'play'} />
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="button" disabled={!finding} onClick={() => { setPlaying(false); studioRef.current?.step(); }}>One frame</button>
          <button type="button" className="button" disabled={!finding} onClick={() => { if (dragging) handRef.current?.letGo(); if (edging) turnTo(1); else move(Math.random(), Math.random()); }}>Another<span className="visually-hidden"> {edging ? 'edge' : 'pixel'}</span></button>
          <button type="button" className="button" onClick={paste}>Paste yours</button>
        </div>
        {edging && <Edges {...{ inquiry, chosen, only, lineOf, source, playing }} onOnly={(next) => { setOnly(next); if (next !== null) turnTo(1, next); }} />}
        {dragging && <DragPanel {...{ grasp, lineOf, back }} numbers={literals} changing={heldLine === null ? undefined : lines[heldLine]} onChoose={(index) => handRef.current?.choose(index)} onPutBack={() => (pulledAway ? handRef.current?.putBack() : handRef.current?.putBack(left!.first))} onLetGo={() => handRef.current?.letGo()} />}
        {zooming && <ZoomPanel {...{ part, losses, split, lineOf }} harmless={(right[0] ?? 0) > MOST - 1} refused={narrow} width={finding?.size[0] ?? 0} onShow={(next) => studioRef.current?.show(next)} onSplit={(share) => { setSplit(share); studioRef.current?.split(share); }} smooth={smooth} onDive={() => void studioRef.current?.dive(CLOSER, journey()).then((found) => setSmooth(!found))} onBack={() => approach(1 / CLOSER)} onLine={(at) => { setSide('values'); scrollToLine(listingRef.current, lineAt(starts, at), 0.4, false); }} />}
        <Beginnings of={BEGINNINGS} mine={mine} onChoose={setText} />

        <dl className="trace__proof shader__proof">
          {figures.map(([label, value]) => (
            <div key={label}>
              <dt className="t-meta">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="map__key t-meta">
          {failed ? 'This browser has no WebGL2, which runs these shaders.'
            : zooming ? 'A click goes eight times as close, and a drag moves the picture. The colour at your pixel is worked out three times over. Where 48 bits and 64 differ, a decision hangs on the last digit, or 48 have run out too.'
            : dragging ? 'What is held stays under your hand as long as the number allows. A number moves an edge only across itself, so along it you slide.'
            : edging ? 'The strongest edge in each part of the picture is tried, so a line can be missing. Click any other edge to try it. A dot: the colour changes fast there, but without a leap. A question mark: not explained.'
            : asked !== null && picture !== 'colour' && trace && (!drawable || undrawn) ? 'Of this line there can be no picture: it stands in a macro, or is handed back by a call. Choose the line after it.'
            : line && !answer ? 'Your pixel never comes to this line. Ruled ground: neither does any pixel there.'
            : line ? `${size > 1 && picture === 'value' ? 'Its parts are shown as red, green and blue.' : 'On the orange line the number is the same as at your pixel.'} Ruled ground: the shader never comes to this line there.`
            : agree === false ? 'The two differ here. A GPU may round the last digit in its own way, and what multiplies it, such as a hash made of sin, then gives another number.' : agree ? 'Both come to the same colour.' : ''}
        </p>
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
            notes={notes}
            kept={zooming ? (losses?.losses.length ? new Set(losses.losses.map(({ start }) => lineAt(starts, start))) : undefined) : edging || dragging ? culprits : answer?.kept}
            mapped={dragging ? ((heldLine ?? undefined)) : line && node ? lineAt(starts, node.end) : edging && chosen?.causes.length ? lineAt(starts, chosen.causes[0].start) : undefined}
            active={!edging && trace && current !== null ? lineAt(starts, trace.nodes[current].end) : null}
            verb="Map"
            onAsk={ask}
          />
        ) : (
          <textarea
            ref={textRef}
            className="law__text shader__text"
            aria-label="The shader, in GLSL"
            aria-describedby="shader-verdict"
            aria-invalid={refused !== null}
            value={text}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(event) => [setMine, setText].forEach((set) => set(event.target.value))}
          />
        )}
        <div className="trace__foot">
          {side === 'values' ? (
            <>
              {([
                ['Statement', position, steps, setPlayhead],
                ['Round', rounds.length ? (round ?? rounds.length - 1) + 1 : 0, rounds.length, (value: number) => setPlayhead(rounds[value - 1])],
              ] as const).slice(0, edging ? 1 : 2).map(([label, value, most, set]) => (
                <Scrubber
                  key={label}
                  id={`shader-${label}`}
                  label={label}
                  value={value}
                  most={most}
                  idle={label === 'Round' && most < 2}
                  says={trace && current !== null ? `line ${lineAt(starts, trace.nodes[current].end) + 1}, ${callChain(trace, current)}` : undefined}
                  onMove={(next) => {
                    setPlaying(false);
                    set(next);
                    const step = trace && trace.steps[(label === 'Round' ? rounds[next - 1] : next) - 1];
                    if (trace && step !== null) scrollToLine(listingRef.current, lineAt(starts, trace.nodes[step].end), 0.4, false);
                  }}
                />
              ))}
              {edging ? <p className="trace__why">{chosen ? 'The numbers are those of this side of the edge, up to its first decision.' : 'The numbers are those of the pixel that was followed last.'}</p> : (
              /* While it plays the numbers change all the time. Nobody wants that read out. */
              <div className="trace__why" aria-live={playing ? 'off' : 'polite'}>
                {answer ? (
                  <Because {...answer} />
                ) : asked !== null ? (
                  <p>Your pixel never comes to this line, so it has no value here.</p>
                ) : (
                  <p>Select any number: the picture turns into that line, for every pixel at once.</p>
                )}
                {asked !== null ? (
                  <button type="button" className="playground__reset t-meta" onClick={forget}>Show all</button>
                ) : (
                  <button type="button" className="playground__reset t-meta" disabled={!trace} onClick={() => trace && ask(current ?? trace.steps.at(-1)!)}>Map this value</button>
                )}
              </div>
              )}
            </>
          ) : (
            <>
              <p className="law__verdict" id="shader-verdict" role="status">
                {refused ? <><strong>Not yet.</strong> {refused} {fragment ? 'The last one that worked goes on.' : 'Until it compiles, nothing runs.'}</> : <><strong>In force.</strong> Every loop ends, so the page can follow any pixel of it.</>}
              </p>
              <CopyLink key={text} to={fragment && `/shader${toShaderHash(source)}`} behind={refused !== null} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
