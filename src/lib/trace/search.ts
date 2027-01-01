/**
 * # The search for a stop
 *
 * A lookout runs ahead of the twin for a condition of the visitor's (see `watch.ts`). This is its timetable. It gets a few milliseconds of
 * every frame, and more while the field stands still. It is never overtaken: whatever happens in a frame is known before the frame is
 * played. And when the pointer moves or the twin is set right, it starts again from the present.
 */

import type { FieldReading } from '../field/read.ts';
import { upcoming, type Present } from './clock.ts';
import type { StepInput } from './twin.ts';
import { holdsFor, HORIZON, type Lookout, type Sighting } from './watch.ts';

/** What looking ahead may use of a frame, ms, and what it may use while the field stands still. */
const BUDGET = { running: 3, still: 9 };
/** What asking a condition in one frame may cost, ms, before it is asked of fewer particles. */
const QUESTION_BUDGET = 6;

export type WatchReport = {
  /** For how many particles the condition holds now. */
  holding: number;
  /** How many are looked out for: a condition may be too much work to ask it of all. */
  asked: number;
  /** How far ahead has been looked, in frames, and what was found there. */
  ahead: number;
  next: Sighting | null;
  /** The field has just stopped at one: how long before it was known, in frames, and whether it holds on the GPU's own numbers. */
  stopped: { at: Sighting; foretold: number; reborn: boolean; gpu: Promise<boolean | null> } | null;
};

type Told = {
  onReport(report: WatchReport): void;
  /** Whoever it will be, their way there is worth seeing. */
  onFound(index: number): void;
  /** The picture has to say something else. */
  onNews(): void;
};

export function createSearch(now: Readonly<Present>, read: () => Promise<FieldReading | null>, { onReport, onFound, onNews }: Told) {
  let lookout: Lookout | null = null;
  /** What the lookout assumed no longer holds, so it has to start again from the present. */
  let astray = false;
  /** The frame at which the next stop was found. */
  let foundAt = 0;
  let handle = 0;
  /** Of how many particles the condition is asked, and what that costs, ms. */
  let asked = now.active;
  let cost = 0;

  /** One look, and what it cost. If that is too much, fewer particles are looked out for from the next time on. */
  function ask(look: () => void) {
    const start = performance.now();
    look();
    // One long pause may have been anybody's.
    cost += (Math.min(performance.now() - start, QUESTION_BUDGET * 4) - cost) * 0.1;
    if (cost > QUESTION_BUDGET && asked > 256) [asked, cost, astray] = [asked / 2, 0, true];
  }

  /** Starts the lookout from a state and the input that leads to the frame after it. */
  function begin(state: Float32Array, input: StepInput) {
    [astray, foundAt] = [false, 0];
    ask(() => lookout!.start(state, input, now.inside, Math.min(asked, now.active)));
  }

  /** Looks ahead for a while, and says so when there is something to say. */
  function search(budget: number) {
    if (!lookout) return;
    const until = performance.now() + budget;
    if (astray) {
      // For whom it holds in the frame on show, if that is not known yet. Then on from the present.
      if (now.latest?.frame === now.frame && !lookout.at(now.frame)) begin(now.before, now.latest);
      begin(now.twin.state, upcoming(now));
    }
    while (!astray && !lookout.next && lookout.reach - now.frame < HORIZON && performance.now() < until) ask(() => lookout!.advance());
    lookout.forget(now.frame - 1);
    if (!lookout.next || foundAt) return;
    foundAt = now.frame;
    if (lookout.next.index !== now.picked) onFound(lookout.next.index);
  }

  /** `stop`: what the field has just stopped at. */
  function report(stop?: Omit<NonNullable<WatchReport['stopped']>, 'foretold'>) {
    if (!lookout) return;
    const stopped = stop ? { ...stop, foretold: now.frame - foundAt } : null;
    const holding = lookout.at(now.frame)?.reduce((sum, each) => sum + each, 0) ?? 0;
    onReport({ holding, asked: Math.min(asked, now.active), ahead: lookout.reach - now.frame, next: lookout.next, stopped });
  }

  /** While the field stands still there is more time to look, and nobody else to ask for it. */
  function goOn() {
    cancelAnimationFrame(handle);
    if (now.running || now.disposed || !lookout) return;
    search(BUDGET.still);
    onNews();
    report();
    if (astray || (!lookout.next && lookout.reach - now.frame < HORIZON)) goOnLater();
  }

  /** Once a frame, however often it is asked for. */
  function goOnLater() {
    cancelAnimationFrame(handle);
    if (!now.running && !now.disposed && lookout) handle = requestAnimationFrame(goOn);
  }

  return {
    current: () => lookout,
    goOn,
    report,

    /** Another condition to look out for, or none. */
    watch(next: Lookout | null) {
      lookout = next;
      [astray, foundAt, asked, cost] = [true, 0, now.before.length / 4, 0];
    },

    /** Something was not as foreseen, but what was found may stand until the next look. */
    mistrust() {
      astray = true;
    },

    /** The same, and there may be nobody else to ask for that look. */
    startAgain() {
      astray = true;
      goOnLater();
    },

    /** Nothing foreseen applies any more. Stopped at a find, there is time: what comes after it is looked for when the field goes on. */
    upset() {
      astray = true;
      if (!lookout || lookout.next?.frame === now.frame) return;
      [lookout.next, foundAt] = [null, 0];
      goOnLater();
    },

    /** The field goes on from the find it had stopped at, if it had. */
    leave() {
      if (!lookout?.next || lookout.next.frame > now.frame) return false;
      [lookout.next, foundAt] = [null, 0];
      return true;
    },

    /** Before a frame is played: what will happen in it. If the field will stop there, comes the GPU's own opinion of that. */
    foresee(input: StepInput): Promise<boolean | null> | null {
      if (!lookout) return null;
      if (astray) begin(now.before, input);
      else if (!lookout.next && lookout.reach < now.frame) ask(() => lookout!.advance());
      const { watch, next } = lookout;
      if (next?.frame !== now.frame) return null;
      // Its particles as they are before that frame, on which its answer rests.
      const answer = now.gpu ? read().catch(() => null) : Promise.resolve(null);
      return answer.then((given) => (given?.frame === input.frame - 1 ? holdsFor(watch, input, given.state, next.index) : null));
    },

    /** After it: looks further, and gives the find if this is its frame. */
    met(): Sighting | null {
      search(now.running ? BUDGET.running : 0);
      return lookout?.next?.frame === now.frame ? lookout.next : null;
    },

    dispose: () => cancelAnimationFrame(handle),
  };
}
