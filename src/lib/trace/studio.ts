/**
 * # The studio
 *
 * Keeps the moment of a visitor's shader: its time, its pointer and the one pixel that is followed. Each moment goes to the GPU for the
 * whole picture, and to the interpreter for that pixel. Both get the same numbers, down to the size of the picture, so what they say can
 * be compared.
 *
 * A picture that stands still can also be asked for its edges. While they are shown the pointer does not reach the shader: what it
 * changes would be gone before anyone could choose an edge.
 */

import type { FieldTheme } from '../field/protocol.ts';
import { givenBy, invocationFor, type Moment } from '../shader/fragment.ts';
import { interpret, type Trace, type TraceNode } from '../shader/interpret.ts';
import type { Fragment } from '../shader/ir.ts';
import { unrounded } from '../shader/rounding.ts';
import { createBench, type Heard, type View } from './bench.ts';
import type { Edge } from './edges.ts';
import { createInquiry, openCourt, type Inquiry } from './inquiry.ts';
import { busiest } from './busiest.ts';
import { around, closer, invocationThrough, onTheWay, pictured, seenAt, type Part } from './loupe.ts';
import type { Literal } from './numbers.ts';
import { pause } from './screen.ts';

/** What one pixel was found to be, by both. */
export type Finding = {
  trace: Trace<Fragment>;
  pixel: [x: number, y: number];
  size: [width: number, height: number];
  /** When it was, for a picture of that size. */
  moment: Moment;
  /** Under the loupe: the same run in 64 bits, and what the GPU makes of the pixel in 48. */
  exact?: { trace: Trace<Fragment>; wide: Heard };
};

/** What is on the picture: the colours, or a line of the shader. */
export type Look = View & { node: TraceNode | null };
export const COLOURS: Look = { ask: 'colour', round: null, size: 4, node: null };
export const EDGES: Look = { ...COLOURS, ask: 'edges' };

export type Studio = {
  /** Puts a shader in force. False if it was overtaken or called off. Rejects with the driver's words if it will not have it. */
  take(fragment: Fragment): Promise<boolean>;
  cancel(): void;
  look(look: Look): Promise<void>;
  /** Follows the pixel at a place, both from 0 to 1, y up. */
  pick(x: number, y: number): void;
  /** Tries the edge nearest to a place of a picture whose edges are being tried, and adds it to them. Null if there is none. */
  probe(x: number, y: number): Promise<Edge | null>;
  point(x: number, y: number): void;
  /** The colours of the picture, once it stands still and has all its pixels, and what it is a picture of. */
  picture(): Promise<{ moment: Moment; colours: Float32Array } | null>;
  /** Lets a number of the shader loose. */
  loosen(literal: Literal): Promise<void>;
  /** Puts in force a text that differs in that number only, and follows the pixel at a place of it. `other`: it is another number than the one that is loose. */
  turn(fragment: Fragment, literal: Literal, x: number, y: number, other?: boolean): void;
  /** Puts in force a text that differs a little: whatever is on the picture stays there. */
  revise(fragment: Fragment): Promise<void>;
  /** Takes up the loupe over a part, or lays it down. Rejects if this shader has no form in 48 bits, or the driver will not have it. */
  magnify(over: Part | null): Promise<void>;
  /** Goes so many times as close, and brings a place of the canvas to the middle if one is given. `ms`: how long that takes. */
  approach(by: number, ms: number, place?: { x: number; y: number }): void;
  /** Goes to where most is to be seen. False if nothing is. */
  dive(by: number, ms: number): Promise<boolean>;
  /** Shows a part at once. */
  show(part: Part): void;
  /** How much of the canvas shows 32 bits. */
  split(share: number): void;
  setPlaying(on: boolean): void;
  setVisible(on: boolean): void;
  /** One frame further. */
  step(): void;
  setTheme(theme: FieldTheme): void;
  resize(width: number, height: number, dpr: number): void;
  dispose(): void;
};

type Listener = {
  onFinding(finding: Finding): void;
  /** What the GPU says about the followed pixel, for what is on the picture: another look may be on its way. */
  onHeard(heard: Heard, look: Look): void;
  onRange(low: number, high: number): void;
  /** Null as soon as the picture is another one. */
  onInquiry(inquiry: Inquiry | null): void;
  /** The part of the picture under the loupe, or null without one, and where the followed pixel is seen there. */
  onPart(part: Part | null, place: { x: number; y: number }): void;
};

/** Milliseconds between two looks at the followed pixel while the picture moves, and how much longer than a look takes. */
const LOOK_EVERY = 160;
const PATIENCE = 6;
/** How far apart the edges are that are tried, in pixels of the page. */
const SPREAD = 52;
/** How far beside an edge a click may be. */
const REACH = 14;
/** How much of the canvas shows 32 bits at first. */
export const SEAM = 0.35;

export function createStudio(canvas: HTMLCanvasElement, { onFinding, onHeard, onRange, onInquiry, onPart }: Listener): Studio | null {
  const bench = createBench(canvas, onRange, () => refresh());
  if (!bench) return null;
  let fragment: Fragment | null = null;
  let look = COLOURS;
  let looking = 0;
  let magnifying = 0;
  let diving = 0;
  const moment = { time: 2.5, frame: 0, pointer: { x: 0.5, y: 0.5 } }; // Not 0: many shaders begin with nothing to see.
  const place = { x: 0.5, y: 0.5 };
  let playing = false;
  let visible = true;
  let disposed = false;
  let stale = true;
  let last = 0;
  let next = 0;
  let request = 0;
  /** Pictures so far, and the last one whose edges were looked for. */
  let state = 0;
  let asked = -1;
  let dense = 1;
  let loupe: { part: Part; split: number } | null = null;
  /** On the way to another part: from where, when it began, and for how long. */
  let journey: { from: Part; to: Part; since: number; ms: number } | null = null;
  /** The point of the picture that is followed under the loupe, whatever part is seen. */
  let followed = { x: 0.5, y: 0.5 };
  const inquiry = createInquiry(openCourt, onInquiry);

  /** This moment, with the pointer where it is on the whole picture. */
  const given = () => (loupe ? { ...moment, pointer: pictured(loupe.part, moment.pointer.x, moment.pointer.y) } : moment);
  /** The same for a picture of so many pixels. */
  const now = (): Moment => {
    const [width, height] = bench!.size;
    const { time, frame, pointer: { x, y } } = given();
    return { time, frame, width, height, pointer: { x: x * width, y: y * height } };
  };

  /** Looks for the edges of the picture and has them tried. */
  async function inquire() {
    const mine = (asked = state);
    const colours = await bench!.whole();
    if (mine !== state || disposed || !fragment || !colours) return;
    const [across, down] = [canvas.width, canvas.height].map((length) => Math.max(1, Math.round(length / dense / SPREAD)));
    void inquiry.start(fragment.source, now(), colours, across, down);
  }

  /** What is on the picture, or on the part of it that is under the loupe. */
  const view = (): Look => (loupe ? { ...COLOURS, loupe } : look);

  /** Holds the loupe over a part. The followed point stays the same as long as it is in sight. */
  function hold(part: Part) {
    loupe!.part = part;
    const seen = seenAt(part, followed);
    if (seen.x < 0 || seen.x >= 1 || seen.y < 0 || seen.y >= 1) followed = pictured(part, 0.5, 0.5);
    Object.assign(place, seenAt(part, followed));
    onPart(part, { ...place });
  }

  /** Goes on with the journey. */
  function travel(at: number) {
    if (!journey || !loupe) return;
    const { from, to, since, ms } = journey;
    const t = ms ? Math.min(1, Math.max(0, (at - since) / ms)) : 1;
    if (t === 1) journey = null;
    hold(onTheWay(from, to, t * t * (3 - 2 * t)));
    stale = true;
    state += 1;
  }

  /** Runs the followed pixel on both sides. */
  function examine() {
    if (!fragment) return;
    const started = performance.now();
    const [width, height] = bench!.size;
    const pixel: [number, number] = [Math.min(width - 1, Math.floor(place.x * width)), Math.min(height - 1, Math.floor(place.y * height))];
    const through = (exact: boolean) => interpret(fragment!, loupe ? invocationThrough(fragment!, now(), loupe.part, pixel, exact) : invocationFor(fragment!, now(), ...pixel)).trace;
    const exact = loupe ? { trace: unrounded(() => through(true)), wide: bench!.read(given(), ...pixel, view(), true) } : undefined;
    onFinding({ trace: through(false), pixel, size: [width, height], moment: now(), exact });
    const heard = bench!.read(given(), ...pixel, view());
    bench!.mark(heard && look.node && (look.ask === 'times' || look.size === 1) ? heard[0] : null);
    onHeard(heard, look);
    next = started + Math.max(LOOK_EVERY, PATIENCE * (performance.now() - started));
  }

  function tick(at: number) {
    request = 0;
    if (disposed || !visible || !fragment) return;
    const ready = bench!.settled(!playing && !journey);
    if (ready) travel(at);
    if (ready && (playing || stale || bench!.coarse())) {
      if (playing) {
        moment.time += Math.min(0.1, Math.max(0, at - last) / 1000);
        moment.frame += 1;
      }
      last = at;
      if (bench!.draw(given(), view()) && !journey && (!playing || at >= next)) {
        examine();
        bench!.show();
      }
      stale = false;
    }
    // A picture that stands still is done once it has all the pixels that it can have.
    if (playing || stale || journey || bench!.busy() || bench!.coarse()) wake();
    else if (!loupe && look.ask === 'edges' && asked !== state) void inquire();
  }
  const wake = () => void (request ||= requestAnimationFrame(tick));
  const refresh = () => {
    stale = true;
    inquiry.stop();
    state += 1;
    wake();
  };

  return {
    async take(next) {
      if (!(await bench.take(next)) || disposed) return false;
      [fragment, look, loupe, journey] = [next, COLOURS, null, null];
      looking += 1;
      onPart(null, { ...place });
      refresh();
      return true;
    },
    cancel: bench.cancel,
    async look(wanted) {
      const mine = ++looking;
      if (wanted.node && wanted.node !== look.node) await bench.listen(wanted.node);
      if (mine !== looking || disposed) return;
      look = wanted;
      refresh();
    },
    pick(x, y) {
      Object.assign(place, { x, y });
      if (loupe) followed = pictured(loupe.part, x, y);
      next = 0;
      refresh();
    },
    probe(x, y) {
      const [width, height] = bench.size;
      return inquiry.probe(x * width, y * height, (REACH * width * dense) / canvas.width);
    },
    point(x, y) {
      if (look.ask === 'edges' && !playing) return;
      Object.assign(moment.pointer, { x, y });
      if (fragment?.uniforms.some(({ name }) => givenBy(name) === 'pointer')) refresh();
    },
    async picture() {
      for (;;) {
        while (!disposed && (playing || stale || request)) await pause(8);
        const [moment, mine] = [now(), state];
        const colours = disposed ? null : await bench.whole();
        if (mine === state) return colours && { moment, colours };
      }
    },
    loosen: bench.loosen,
    turn(next, literal, x, y, other = false) {
      fragment = next;
      Object.assign(place, { x, y });
      void (other ? bench.loosen(literal, next) : bench.turn(next, literal)).then(refresh, () => {});
    },
    async revise(next) {
      if (!(await bench.take(next, true)) || disposed) return;
      fragment = next;
      refresh();
    },
    async magnify(over) {
      const mine = ++magnifying;
      diving += 1;
      if (over) await bench.magnify(moment);
      if (mine !== magnifying || disposed || (!over && !loupe)) return;
      [loupe, journey] = [over && { part: over, split: loupe?.split ?? SEAM }, null];
      if (over) followed = pictured(over, place.x, place.y);
      if (over) hold(over);
      else onPart(null, { ...Object.assign(place, followed) });
      refresh();
    },
    approach(by, ms, to) {
      if (!loupe) return;
      diving += 1;
      // Of several in a row, each goes on from where the last one leads.
      const end = journey?.to ?? loupe.part;
      const part = to ? around(loupe.part, end.scale / by, to.x, to.y) : closer(end, by);
      if (to) followed = pictured(loupe.part, to.x, to.y);
      journey = { from: loupe.part, to: part, since: performance.now(), ms };
      refresh();
    },
    async dive(by, ms) {
      const mine = ++diving;
      const colours = playing ? await bench.whole() : (await this.picture())?.colours;
      if (mine !== diving || !loupe || !colours || colours.length !== bench.size[0] * bench.size[1] * 4) return true;
      // What 32 bits make up is no detail. So only the other side counts, if there is one to speak of.
      const from = loupe.split < 0.9 ? Math.round(loupe.split * bench.size[0]) : 0;
      const place = busiest(colours, bench.size[0], bench.size[1], from, Math.ceil(bench.size[0] / by));
      if (place) this.approach(by, ms, place);
      return !!place;
    },
    show(part) {
      if (!loupe) return;
      diving += 1;
      journey = null;
      hold(closer(part, 1));
      refresh();
    },
    split(share) {
      if (!loupe) return;
      loupe.split = share;
      refresh();
    },
    setPlaying(on) {
      diving += 1;
      playing = on;
      last = performance.now();
      refresh();
    },
    setVisible(on) {
      visible = on;
      last = performance.now();
      if (on) wake();
    },
    step() {
      moment.time += 1 / 60;
      moment.frame += 1;
      refresh();
    },
    setTheme: bench.setTheme,
    resize(width, height, dpr) {
      dense = dpr;
      bench.resize(width, height, dpr);
      refresh();
    },
    dispose() {
      disposed = true;
      inquiry.dispose();
      cancelAnimationFrame(request);
      bench.dispose();
    },
  };
}
