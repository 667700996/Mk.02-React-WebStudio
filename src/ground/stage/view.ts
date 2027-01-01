/**
 * # A hand on the camera
 *
 * Drags, wheels and pinches go in as plain numbers, and a camera comes out that moves as if it had weight. Each part of the view hangs on
 * a critically damped spring, the quickest return that never swings past. It is solved in closed form, so three long steps of a slow
 * machine lead along the same path as thirty.
 *
 * What a hand holds follows the hand exactly, with no spring between. When it lets go at speed v, the goal is set v / stiffness ahead.
 * For that one distance the solution loses its straight term and becomes a pure exponential glide that starts at exactly the speed of the
 * hand. A wheel zooms about the pointer, and the point below it is itself what the spring holds, so it stays there during the whole
 * movement.
 */

import { flat, orbit, type Matrix, type Point } from './camera.ts';
import type { Bounds } from './pick.ts';

type ViewOptions = {
  kind: 'flat' | 'orbit';
  /** Angle from the top of the screen to its bottom, for an orbit. */
  fov?: number;
  /** How many times smaller and larger things can be made than when the last box that was asked for fits. */
  limits?: readonly [least: number, most: number];
};

export type View = {
  /** The size of the screen in CSS pixels. All places below are in the same, from the top left. */
  resize(width: number, height: number): void;
  /** Takes hold: whatever moved stands still. */
  grab(time: number, x: number, y: number): void;
  /** Drags along: a sheet moves, an orbit turns, or its target moves if `pan` is set. Times are in seconds. */
  move(time: number, x: number, y: number, pan?: boolean): void;
  release(time: number): void;
  wheel(delta: number, x: number, y: number): void;
  /** The factor is by how much two fingers have spread since the last time. */
  pinch(factor: number, x: number, y: number): void;
  /** Heads for a view in which the whole box can be seen, with a margin in pixels. */
  fit(bounds: Bounds, margin?: number): void;
  /** Moves on by some seconds. True while there is still a way to go. */
  step(seconds: number): boolean;
  /** Goes to the end at once, for readers who want no motion. */
  settle(): void;
  /** Where the camera is now. The same object every time. */
  readonly pose: Readonly<Pose>;
  /** The matrix for the pose. The same array every time. */
  camera(): Matrix;
};

type Pose = {
  x: number;
  y: number;
  z: number;
  /** Pixels per unit, at the target. */
  scale: number;
  distance: number;
  yaw: number;
  pitch: number;
};

const [X, Y, Z, ZOOM, YAW, PITCH, PARTS] = [0, 1, 2, 3, 4, 5, 6];
/** How hard the springs pull, per second: after a fifth of a second a third of the way is left. */
const PULL = 11;
/** Over how many seconds the speed of a hand is averaged. */
const MEMORY = 0.04;
const RADIANS_PER_PIXEL = 0.005;
const ZOOM_PER_PIXEL = 0.0018;
const STEEPEST = 1.5;
/** Closer than this to its goal, in pixels, a part has arrived. */
const ARRIVED = 0.004;
/** Pixels that one unit of angle or of zoom counts for. */
const ANGULAR = 1000;

const between = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function createView({ kind, fov = 0.7, limits = [1 / 8, 64] }: ViewOptions): View {
  const now = new Float64Array(PARTS);
  const speed = new Float64Array(PARTS);
  const goal = new Float64Array(PARTS);
  const change = new Float64Array(PARTS);
  const matrix = new Float32Array(16);
  const target: Point = [0, 0, 0];
  const pose: Pose = { x: 0, y: 0, z: 0, scale: 1, distance: 1, yaw: 0, pitch: 0 };
  const circling = { target, distance: 1, yaw: 0, pitch: 0, fov };
  const [lowest, highest] = limits.map(Math.log);
  /** The zoom at which the last box that was asked for is all in view. */
  let fitted = 0;
  const lens = 1 / Math.tan(fov / 2);
  let width = 1;
  let height = 1;
  // X and Y of a sheet are the point of the world held this many pixels from the middle of the screen.
  let heldX = 0;
  let heldY = 0;
  // The hand: where and when it was last, and its speed in pixels per second.
  let hand = { time: 0, x: 0, y: 0, across: 0, down: 0, pan: false };
  const scaleOf = (zoom: number) => Math.exp(zoom) * (kind === 'flat' ? 1 : (lens * height) / 2);

  function refresh() {
    pose.scale = scaleOf(now[ZOOM]);
    pose.distance = circling.distance = kind === 'flat' ? 1 : Math.exp(-now[ZOOM]);
    pose.x = target[0] = now[X] - heldX / pose.scale;
    pose.y = target[1] = now[Y] - heldY / pose.scale;
    pose.z = target[2] = now[Z];
    pose.yaw = circling.yaw = now[YAW];
    pose.pitch = circling.pitch = now[PITCH];
  }

  /** Holds another point of the sheet from now on, without moving anything: place, goal and speed all stay as they are. */
  function hold(x: number, y: number) {
    const scale = scaleOf(now[ZOOM]);
    const later = scaleOf(goal[ZOOM]);
    for (const [part, by] of [[X, x - heldX], [Y, y - heldY]]) {
      now[part] += by / scale;
      goal[part] += by / later;
      speed[part] -= (by * speed[ZOOM]) / scale;
    }
    heldX = x;
    heldY = y;
  }

  /** What a movement of the hand on the screen changes in the view, as if the reader held the thing itself. */
  function follow(across: number, down: number) {
    change.fill(0);
    if (kind === 'flat') {
      change[X] = -across / pose.scale;
      change[Y] = -down / pose.scale;
    } else if (hand.pan) {
      const [turn, tilt] = [now[YAW], now[PITCH]];
      change[X] = (-across * Math.cos(turn) - down * Math.sin(turn) * Math.sin(tilt)) / pose.scale;
      change[Y] = (-down * Math.cos(tilt)) / pose.scale;
      change[Z] = (across * Math.sin(turn) - down * Math.cos(turn) * Math.sin(tilt)) / pose.scale;
    } else {
      change[YAW] = -across * RADIANS_PER_PIXEL;
      change[PITCH] = down * RADIANS_PER_PIXEL;
    }
  }

  function stop() {
    goal.set(now);
    speed.fill(0);
  }

  /** Heads for a zoom at which something fits. The limits go with it. */
  function frame(zoom: number) {
    fitted = goal[ZOOM] = zoom;
  }

  function aim(zoom: number) {
    // What is outside the limits already, because another box was asked for on the way, may stay but go no farther.
    goal[ZOOM] = between(zoom, Math.min(goal[ZOOM], fitted + lowest), Math.max(goal[ZOOM], fitted + highest));
  }

  /** Where a movement under the pointer has its middle. An orbit always turns about its target. */
  function under(x: number, y: number) {
    if (kind === 'flat') hold(x - width / 2, y - height / 2);
  }

  refresh();
  return {
    pose,
    resize(nextWidth, nextHeight) {
      width = Math.max(1, nextWidth);
      height = Math.max(1, nextHeight);
      refresh();
    },
    grab(time, x, y) {
      stop();
      hand = { time, x, y, across: 0, down: 0, pan: false };
    },
    move(time, x, y, pan = false) {
      const [across, down] = [x - hand.x, y - hand.y];
      hand.pan = pan;
      follow(across, down);
      for (let part = 0; part < PARTS; part++) goal[part] = now[part] += change[part];
      goal[PITCH] = now[PITCH] = between(now[PITCH], -STEEPEST, STEEPEST);
      const seconds = Math.max(1e-3, time - hand.time);
      const kept = Math.exp(-seconds / MEMORY);
      hand.across = hand.across * kept + (across / seconds) * (1 - kept);
      hand.down = hand.down * kept + (down / seconds) * (1 - kept);
      [hand.time, hand.x, hand.y] = [time, x, y];
      refresh();
    },
    release(time) {
      // A hand that rested before it let go throws nothing.
      const kept = Math.exp(-Math.max(0, time - hand.time) / MEMORY);
      follow(hand.across * kept, hand.down * kept);
      for (let part = 0; part < PARTS; part++) goal[part] += change[part] / PULL;
      goal[PITCH] = between(goal[PITCH], -STEEPEST, STEEPEST);
      for (let part = 0; part < PARTS; part++) if (change[part]) speed[part] = (goal[part] - now[part]) * PULL;
      hand.across = hand.down = 0;
    },
    wheel(delta, x, y) {
      under(x, y);
      aim(goal[ZOOM] - delta * ZOOM_PER_PIXEL);
    },
    pinch(factor, x, y) {
      under(x, y);
      stop();
      aim(now[ZOOM] + Math.log(factor));
      now[ZOOM] = goal[ZOOM];
      refresh();
    },
    fit({ min, max }, margin = 48) {
      const middle = min.map((low, axis) => (low + max[axis]) / 2);
      const room = Math.min(width, height) * 0.45;
      const free = (side: number) => side - 2 * Math.min(margin, room);
      if (kind === 'orbit') {
        const radius = Math.hypot(...min.map((low, axis) => (max[axis] - low) / 2));
        const half = Math.atan((free(Math.min(width, height)) / height) * Math.tan(fov / 2));
        frame(-Math.log(Math.max(radius, 1e-9) / Math.sin(half)));
        goal.set(middle, X);
        return;
      }
      frame(Math.log(Math.min(free(width) / Math.max(max[0] - min[0], 1e-9), free(height) / Math.max(max[1] - min[1], 1e-9))));
      const scale = scaleOf(goal[ZOOM]);
      // One point of the screen shows the same thing before and after. Held there, the whole way is a single zoom.
      const spread = 1 / pose.scale - 1 / scale;
      const still = [(middle[0] - pose.x) / spread, (middle[1] - pose.y) / spread];
      if (Math.hypot(...still) < 8 * (width + height)) hold(still[0], still[1]);
      goal[X] = middle[0] + heldX / scale;
      goal[Y] = middle[1] + heldY / scale;
    },
    step(seconds) {
      const decay = Math.exp(-PULL * seconds);
      let moving = false;
      for (let part = 0; part < PARTS; part++) {
        const away = now[part] - goal[part];
        const push = speed[part] + PULL * away;
        now[part] = goal[part] + (away + push * seconds) * decay;
        speed[part] = (speed[part] - PULL * push * seconds) * decay;
        const pixels = part < ZOOM ? pose.scale : ANGULAR;
        moving ||= (Math.abs(now[part] - goal[part]) + Math.abs(speed[part]) / PULL) * pixels > ARRIVED;
      }
      if (!moving) {
        now.set(goal);
        speed.fill(0);
      }
      refresh();
      return moving;
    },
    settle() {
      now.set(goal);
      speed.fill(0);
      refresh();
    },
    camera: () => (kind === 'flat' ? flat(pose, width, height, matrix) : orbit(circling, width, height, matrix)),
  };
}
