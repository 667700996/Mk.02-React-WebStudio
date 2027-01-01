/**
 * # Forecasts
 *
 * The twin can run ahead of the present, so the way of the followed particle is known before it is gone. One forecast at a time is pinned
 * to the picture: a mark where the particle should be two seconds from now, which the GPU then hits or misses. A forecast assumes that the
 * pointer stays where it is. When it moves, what was foreseen is dropped and not scored.
 */

import { READ_EVERY, STEP, type Present } from './clock.ts';
import type { Path } from './twin.ts';

/** Steps the twin looks ahead: eleven seconds, which outlasts any particle. */
const AHEAD = 660;
/** A prediction is judged when it is this many steps old: two seconds. */
const JUDGE_AFTER = 120;
/** How long a verdict stays on screen, in steps. */
const VERDICT_FOR = 90;
/** What following the paths may use of a frame, ms: beyond it they are followed less far. */
const LOOK_BUDGET = 6;

export type Landing = { distance: number; seconds: number };

type Foreseen = { frame: number; index: number; x: number; y: number };
/** The forecast on show, and by how much it missed once that is known. */
export type Pin = Foreseen & { missed: number | null };

/** `onLanding`: where the GPU put the particle, against where it was foreseen. Null when that can no longer be judged. */
export function createForecast(now: Readonly<Present>, onLanding: (landing: Landing | null) => void) {
  let paths: Path[] = [];
  /** How many frames ahead a path is worked out, and what that costs. */
  let ahead = AHEAD;
  let cost = 0;
  let foreseen: Foreseen[] = [];
  let pin: Pin | null = null;

  return {
    /** The ways of the followed particle and its three neighbours, and the forecast on show. */
    seen: () => ({ paths, pin }),

    look() {
      if (!now.latest) return;
      const start = performance.now();
      paths = now.twin.foresee(now.latest, now.inside, now.picked, ahead);
      cost += (performance.now() - start - cost) * 0.05;
      if (cost > LOOK_BUDGET && ahead > JUDGE_AFTER * 2) [ahead, cost] = [Math.max(JUDGE_AFTER * 2, Math.round(ahead / 2)), 0];
      const path = paths[now.picked % 4];
      const due = now.frame + JUDGE_AFTER;
      if (now.gpu && due % READ_EVERY === 0 && path.length > JUDGE_AFTER) {
        const entry = { frame: due, index: now.picked, x: path.points[JUDGE_AFTER * 2], y: path.points[JUDGE_AFTER * 2 + 1] };
        foreseen.push(entry);
        pin ??= { ...entry, missed: null };
      }
      if (pin && now.frame > pin.frame + VERDICT_FOR) pin = null;
    },

    /** Holds what was foreseen for a frame against the particles that the GPU had in it. */
    judge(state: Float32Array, at: number) {
      const promise = foreseen.find((entry) => entry.frame === at && entry.index === now.picked);
      if (promise) {
        const x = (state[now.picked * 4] - promise.x) * now.width;
        const y = (state[now.picked * 4 + 1] - promise.y) * now.height;
        const distance = Math.hypot(x, y);
        onLanding({ distance, seconds: JUDGE_AFTER * STEP });
        if (pin?.frame === at) pin.missed = distance;
      }
      foreseen = foreseen.filter((entry) => entry.frame > at);
    },

    /** Another particle is followed, or something changed that no forecast knew of. */
    forget() {
      if (foreseen.length) onLanding(null);
      foreseen = [];
      pin = null;
    },

    /** Another flow, another cost: what the last one was too slow for is tried again. */
    renew() {
      [ahead, cost] = [AHEAD, 0];
    },

    /** Of a few groups taken at random, the particle with the longest way to go: it makes the best story. */
    farthest() {
      let [longest, found] = [0, now.picked];
      for (let i = 0; i < 12 && now.latest; i++) {
        for (const { index, points, length } of now.twin.foresee(now.latest, now.inside, Math.floor(Math.random() * now.active), AHEAD)) {
          let way = 0;
          for (let step = 1; step < length; step++) {
            way += Math.hypot((points[step * 2] - points[step * 2 - 2]) * now.width, (points[step * 2 + 1] - points[step * 2 - 1]) * now.height);
          }
          if (way > longest) [longest, found] = [way, index];
        }
      }
      return found;
    },
  };
}
