/**
 * # The hand
 *
 * Between whoever pulls at the picture and the thread that knows what gives way. It takes hold of one place at a time, sends one step
 * after the other, and always the newest: where the hand was meanwhile does not matter any more. What comes back is a text, and goes to
 * the GPU and to the listing at once.
 */

import { compileFragment } from '../shader/fragment.ts';
import type { Fragment } from '../shader/ir.ts';
import type { Place } from './edges.ts';
import type { Handle } from './handles.ts';
import { numbersIn } from './numbers.ts';
import type { Order, Reply } from './puller.ts';
import type { Studio } from './studio.ts';

export type Grasp = {
  /** `looking`: for what is there. `nothing`: all is alike there. */
  phase: 'looking' | 'nothing' | 'held';
  /** Where it is, both from 0 to 1, y up, and the way across it, in degrees, clockwise from the right. */
  place: Place;
  angle: number;
  /** An edge, or else a shade. */
  sharp: boolean;
  /** What moves it, the best first. Null while that is being tried. */
  handles: Handle[] | null;
  /** Which number is turned, by its place among all of them. */
  chosen: number | null;
  /** The text in force, and the one that was taken hold of. */
  text: string;
  first: string;
  /** Pixels of the page between the hand and what it holds, and whether the last step came to its end. Null before the first. */
  pulled: { off: number; arrived: boolean } | null;
};

/** How far beside an edge the hand may be, and how close to it the shortest number has to bring it, in pixels of the page. */
const REACH = 14;
const SLACK = 0.5;

type Hands = { send(order: Order, transfer?: Transferable[]): void; close(): void };
type Settings = {
  studio: Pick<Studio, 'picture' | 'loosen' | 'turn' | 'revise'>;
  open?: (onReply: (reply: Reply) => void) => Hands;
  onChange(grasp: Grasp | null): void;
  /** Another text is in force. */
  onText(fragment: Fragment): void;
  /** The hand rests: this is worth keeping. */
  onRest(text: string): void;
  /** It has let go, and one text has become another. */
  onLeft(first: string, text: string): void;
};

export type Hand = ReturnType<typeof createHand>;

export function createHand({ studio, open = openHands, onChange, onText, onRest, onLeft }: Settings) {
  let hands: Hands | null = null;
  let grasp: Grasp | null = null;
  let nth = 0;
  /** In pixels of the picture: its size, and how many of them are one of the page; what is held; where it is wanted. */
  let size: Place = [1, 1];
  let dense = 1;
  let at: Place = [0, 0];
  let wanted: Place | null = null;
  /** Where the hand was when it began to pull, and what it held there. */
  let grabbed: { hand: Place; at: Place } | null = null;
  /** Where the hand went while it was still being looked for what is there. */
  let moved: Place | null = null;
  let busy = false;
  /** Whether a number was chosen by name. It then stays, however far it goes. */
  let named = false;
  let resting = true;

  const change = (next: Partial<Grasp> | null) => onChange((grasp = next && { ...grasp!, ...next }));
  const literalOf = (index: number) => numbersIn(grasp!.text)[index];
  const looks = (across: Place) => (Math.atan2(-across[1], across[0]) * 180) / Math.PI;
  const placed = ([x, y]: Place): Place => [(x + 0.5) / size[0], (y + 0.5) / size[1]];

  function next() {
    const handle = grasp?.handles?.find(({ index }) => index === grasp!.chosen);
    if (busy || !handle) return;
    if (!wanted) {
      if (grabbed || resting) return;
      resting = true;
      hands!.send({ kind: 'again', nth, text: grasp!.text });
      return onRest(grasp!.text);
    }
    busy = true;
    resting = false;
    hands!.send({ kind: 'pull', nth, text: grasp!.text, handle: { index: handle.index, speed: handle.speed }, free: !named, to: wanted, slack: SLACK * dense });
    wanted = null;
  }

  function hear(reply: Reply) {
    if (reply.nth !== nth || !grasp) return;
    if (reply.kind === 'taken') {
      if (!reply.grip) return change({ phase: 'nothing' });
      at = reply.grip.place;
      if (grabbed) grabbed.at = at;
      change({ phase: 'held', place: placed(at), angle: looks(reply.grip.across), sharp: reply.grip.sharp });
      if (moved && grabbed) hand.move(...moved);
    } else if (reply.kind === 'handles') {
      // The second time only their speeds are news: the list stays as it is.
      const known = grasp.handles;
      const handles = known ? known.map((one) => ({ ...one, speed: reply.handles.find(({ index }) => index === one.index)?.speed ?? one.speed })) : reply.handles;
      change({ handles, chosen: known ? grasp.chosen : (handles[0]?.index ?? null) });
      if (!known && grasp.chosen !== null) void studio.loosen(literalOf(grasp.chosen));
      next();
    } else {
      busy = false;
      const { pulled, index } = reply;
      const other = index !== grasp.chosen;
      change({ pulled: { off: pulled.off / dense, arrived: pulled.arrived } });
      if (pulled.source !== grasp.text) {
        const fragment = compileFragment(pulled.source);
        const numbers = numbersIn(pulled.source);
        change({ text: pulled.source, chosen: index, handles: grasp.handles!.map((one) => ({ ...one, literal: numbers[one.index], speed: one.index === index ? pulled.speed : one.speed })) });
        onText(fragment);
        studio.turn(fragment, pulled.literal, ...placed(pulled.place), other);
      }
      at = pulled.place;
      change({ place: placed(at), angle: looks(pulled.across) });
      next();
    }
  }

  /** Forgets what is held, and leaves the picture alone. */
  function forget() {
    nth += 1;
    [busy, named, resting, wanted, grabbed, moved] = [false, false, true, null, null, null];
    if (grasp) change(null);
  }

  /** Puts a text in force as it stands, with no number loose. */
  function settle(text: string) {
    const fragment = compileFragment(text);
    onText(fragment);
    void studio.revise(fragment);
    onRest(text);
  }

  const hand = {
    /** Takes hold of a place of the picture. `across`: its width on the page. `reach`: how far off an edge may be, in pixels of the page. */
    async take(text: string, x: number, y: number, across: number, reach = REACH) {
      hand.letGo();
      const mine = nth;
      grabbed = { hand: [x, y], at };
      change({ phase: 'looking', place: [x, y], angle: 0, sharp: true, handles: null, chosen: null, text, first: text, pulled: null });
      const picture = await studio.picture();
      if (mine !== nth) return;
      if (!picture) return forget();
      const { moment, colours } = picture;
      size = [moment.width, moment.height];
      dense = moment.width / across;
      const place: Place = [Math.min(size[0] - 1, Math.floor(x * size[0])), Math.min(size[1] - 1, Math.floor(y * size[1]))];
      (hands ??= open(hear)).send({ kind: 'take', nth, source: text, moment, colours, place, reach: reach * dense }, [colours.buffer]);
    },
    /** Takes hold again of what is held. */
    grab(x: number, y: number) {
      grabbed = { hand: [x, y], at };
    },
    move(x: number, y: number) {
      if (!grabbed || grasp?.phase === 'nothing') return;
      const { hand: [a, b], at: [p, q] } = grabbed;
      moved = [x, y];
      if (grasp?.phase !== 'held') return; // Once it is found it catches up.
      wanted = [p + (x - a) * size[0], q + (y - b) * size[1]];
      next();
    },
    /** Pulls it by so many pixels of the page. */
    nudge(x: number, y: number) {
      if (grasp?.phase !== 'held') return;
      const [a, b] = wanted ?? at;
      wanted = [a + x * dense, b + y * dense];
      next();
    },
    release() {
      grabbed = null;
      next();
    },
    choose(index: number) {
      named = true;
      change({ chosen: index, pulled: null });
      void studio.loosen(literalOf(index));
    },
    /** Back to the text that was taken hold of, or to an earlier one. */
    putBack(first = grasp!.first) {
      forget();
      settle(first);
    },
    letGo() {
      const [last, turned] = [grasp, grasp?.chosen !== null && grasp?.phase === 'held'];
      forget();
      if (!last || !turned) return;
      settle(last.text);
      if (last.text !== last.first) onLeft(last.first, last.text);
    },
    forget,
    dispose() {
      forget();
      hands?.close();
    },
  };
  return hand;
}

/** A thread that does the work. */
function openHands(onReply: (reply: Reply) => void): Hands {
  const worker = new Worker(new URL('./handles.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Reply>) => onReply(data);
  return { send: (order, transfer = []) => worker.postMessage(order, transfer), close: () => worker.terminate() };
}
