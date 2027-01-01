import { createTurntable, type Scene } from '@/components/stage/turntable';
import type { Theme } from '@/ground/stage/light';
import type { Dots, Links } from '@/ground/stage/stage';
import type { Drawing } from '@/silicon/logic/drawing';
import type { Run } from '@/silicon/logic/run';

/** How far one tick stands behind the next. The picture of a tick is four wide and two high. */
const APART = 0.8;
/** More dots than this are not drawn: of a large chip only the last ticks are. */
const MOST = 48_000;
/** The corners of a sheet are dots that nobody sees, and its edges are links between them. */
const CORNERS = [[-2.12, -1.1], [2.12, -1.1], [2.12, 1.1], [-2.12, 1.1]] as const;
/** So many links in a sheet can be drawn at full strength. More of them share the light. */
const PLENTY = 420;
/** Seconds that a change takes from one side of the chip to the other. */
const CROSSING = 0.4;

export type Moment = {
  run: Run;
  tick: number;
  /** The nodes that explain what was asked, tick by tick. */
  story: ReadonlyArray<ReadonlySet<number>> | null;
  /** Whether the next tick follows by itself. */
  playing: boolean;
};
export type GateScene = Scene & {
  /** Null as long as nobody knows where the gates stand. */
  take(drawing: Drawing | null): void;
  show(moment: Moment, still: boolean): void;
  /** Lets gates of the tick in front light up for a moment. */
  point(nodes: ReadonlySet<number>): void;
  /** The dot that comes so many gates after another one in the sheet in front, round and round. */
  walk(dot: number, by: number): number;
  nodeAt(dot: number): { node: number; tick: number } | null;
};

/** The gates of a chip, one sheet for every tick. The last one stands in front, and what led to it goes back into the depth. */
export function assembleGates(canvas: HTMLCanvasElement, onRestored: () => void): GateScene | null {
  const table = createTurntable(canvas, onRestored, { turned: (clock) => -0.52 + 0.1 * Math.sin(clock * 0.21), tilted: 0.3, haze: 0.75, blur: 4 });
  if (!table) return null;
  const { stage, view } = table;
  let drawing: Drawing | null = null;
  let dots: Dots;
  let links: Links;
  let sheets = 1;
  let step = 1;
  let each = 1;
  /** Wires bend a little, so that two between the same rows can be told apart. Frames are straight. */
  let bows = new Float32Array();
  /** The tick of the sheet that stands at the back. */
  let first = 0;
  let shown = -1;
  let theme: Theme | null = null;
  let telling = false;
  /** Orange stands for reasons alone. As long as none are told, what changes flares up in the colour of the page's ink. */
  const dress = () => theme && table.dress(telling ? theme : { ...theme, accent: theme.ink });

  function take(next: Drawing | null) {
    stage.clear();
    drawing = next;
    shown = -1;
    if (!next) return;
    const { nodes, wires, crossings } = next;
    step = nodes.length + CORNERS.length;
    each = (wires.length + crossings.length) / 2 + CORNERS.length;
    sheets = Math.max(1, Math.min(64, Math.floor(MOST / step)));
    dots = stage.dots(sheets * step);
    links = stage.links(sheets * each, dots);
    bows = Float32Array.from({ length: sheets * each }, (_, link) => (link % each < each - CORNERS.length ? 0.06 : 0));
    links.travel = 0.3;
  }

  function lay(count: number) {
    const { nodes, places, wires, crossings } = drawing!;
    const size = nodes.length;
    const [across, up] = [0, 1].map((axis) => Float32Array.from([...places.filter((_, i) => i % 2 === axis), ...CORNERS.map((corner) => corner[axis])]));
    const [from, to] = [[0], [0]].map(() => new Int32Array(count * each));
    for (let sheet = 0; sheet < count; sheet++) {
      const at = sheet * step;
      dots.move(at, step, across, up, (first + sheet) * APART);
      for (let i = 0; i < wires.length / 2; i++) {
        from[sheet * each + i] = at + wires[2 * i];
        to[sheet * each + i] = at + wires[2 * i + 1];
      }
      // What a register takes over comes from the sheet behind. The one at the back has none, and ties each to itself.
      for (let i = 0; i < crossings.length / 2; i++) {
        const link = sheet * each + wires.length / 2 + i;
        to[link] = at + crossings[2 * i + 1];
        from[link] = sheet ? at - step + crossings[2 * i] : to[link];
      }
      CORNERS.forEach((_, i) => {
        const link = (sheet + 1) * each - CORNERS.length + i;
        from[link] = at + size + i;
        to[link] = at + size + ((i + 1) % CORNERS.length);
      });
    }
    links.join(0, count * each, from, to);
    dots.count = count * step;
    links.count = count * each;
  }

  function show({ run, tick, story, playing }: Moment, still: boolean) {
    telling = story !== null;
    dress();
    if (!drawing) return;
    const { nodes, places, wires, crossings } = drawing;
    const size = nodes.length;
    const count = Math.min(sheets, tick + 1);
    const stepped = tick === shown + 1 && !still;
    first = tick + 1 - count;
    lay(count);
    const radius = Math.min(0.034, 0.3 / Math.sqrt(size));
    const thin = Math.min(1, PLENTY / each) ** 0.7;
    const now = table!.clock();
    const [look, weights, hues] = [dots.look, new Float32Array(count * each), new Float32Array(count * each)];
    dots.style(0, dots.count, radius, 0, 0);
    for (let sheet = 0; sheet < count; sheet++) {
      const at = first + sheet;
      const front = at === tick;
      const told = story?.[at];
      /** The farther back a reason lies, the fainter it is, or the last tick would drown in all that led to it. */
      const fresh = 0.72 ** (tick - at);
      const values = run.history[at];
      for (let i = 0; i < size; i++) {
        const dot = sheet * step + i;
        const high = values[nodes[i]] === 1;
        const part = told?.has(nodes[i]) ?? false;
        look[4 * dot] = story ? (part ? 0.12 + 0.88 * fresh : front ? 0.14 : 0.02) : high ? (front ? 0.95 : 0.4) : front ? 0.2 : 0.07;
        look[4 * dot + 1] = part ? 1 : 0;
        if (stepped && front && !story && tick && values[nodes[i]] !== run.history[at - 1][nodes[i]]) dots.flare(dot, now + ((places[2 * i] + 2) / 4) * CROSSING, high ? 1.2 : 0.3);
      }
      // The frame says where one tick ends and the next begins.
      weights.fill(0.03 + 0.17 * fresh, (sheet + 1) * each - CORNERS.length, (sheet + 1) * each);
      for (let i = 0; i < each - CORNERS.length; i++) {
        const link = sheet * each + i;
        const across = i >= wires.length / 2;
        const k = across ? i - wires.length / 2 : i;
        const [from, to] = across ? [crossings[2 * k], crossings[2 * k + 1]] : [wires[2 * k], wires[2 * k + 1]];
        const source = across ? at - 1 : at;
        if (across && !sheet) continue;
        const part = !!story && !!told?.has(nodes[to]) && !!story[source]?.has(nodes[from]);
        const high = run.history[source][nodes[from]] === 1;
        weights[link] = thin * (story ? (part ? 0.02 + 0.45 * fresh ** 3.2 : front ? 0.03 : 0.003) : across ? (high ? 0.1 : 0.015) : high ? (front ? 0.3 : 0.09) : front ? 0.05 : 0.012);
        hues[link] = part ? 1 : 0;
      }
    }
    dots.touch(0, dots.count);
    links.style(0, links.count, weights, hues, 1, bows.subarray(0, links.count));
    shown = tick;
    // Set to what is in front, a little back, so that the way behind it is in the picture too.
    // While it plays the view is one sheet ahead, or the next one would come closer than the edge of the picture.
    const z = (tick + (playing ? 1 : 0)) * APART;
    const deep = Math.min(count - 1, 4) * APART;
    view.fit({ min: [-1.5, -1.15, z - deep], max: [1.5, 1.15, z] }, 0);
    if (still || (!stepped && count === 1)) view.settle();
  }

  return {
    ...table,
    dress(next) {
      theme = next;
      dress();
    },
    take,
    show,
    point(nodes) {
      if (!drawing || shown < 0) return;
      const from = (shown - first) * step;
      drawing.nodes.forEach((node, i) => nodes.has(node) && dots.flare(from + i, table.clock(), 2));
    },
    walk(dot, by) {
      if (!drawing || shown < 0) return -1;
      const size = drawing.nodes.length;
      const front = (shown - first) * step;
      return front + ((dot < front ? (by > 0 ? -1 : 0) : dot - front) + by + size) % size;
    },
    nodeAt(dot) {
      if (!drawing || dot < 0) return null;
      const node = drawing.nodes[dot % step];
      return node === undefined ? null : { node, tick: first + Math.floor(dot / step) };
    },
    draw: (seconds, still) => table.draw(seconds, still, () => {}),
    dotAt: (x, y) => (drawing && shown >= 0 ? table.dotAt(dots, x, y) : -1),
    placeOf: (dot) => (drawing && dot >= 0 && dot < dots.count ? table.placeOf(dots, dot) : null),
  };
}
