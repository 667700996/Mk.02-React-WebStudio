/**
 * # Spring
 *
 * A damped harmonic oscillator, solved in closed form, and compiled into a CSS `linear()`
 * easing function. Motion on this site is specified physically — stiffness, damping, mass —
 * but rendered by the compositor, with no JavaScript running per frame.
 *
 * The equation of motion for displacement `x` from the target is
 *
 *     m·x″ + c·x′ + k·x = 0
 *
 * With `ω₀ = √(k/m)` (natural frequency) and `ζ = c / 2√(km)` (damping ratio) its solutions
 * fall into three regimes. Each is solved exactly, so sampling is free of integration error
 * and the curve can be evaluated at any instant without stepping through the ones before it.
 */

export type SpringConfig = {
  /** Spring constant `k` — higher is snappier. */
  stiffness: number;
  /** Damping coefficient `c` — higher settles with less overshoot. */
  damping: number;
  /** Mass `m` — heavier is slower and more momentous. */
  mass?: number;
  /** Initial velocity, in progress units per second (1 = the full distance in one second). */
  velocity?: number;
};

export type SpringSolution = {
  /** Progress at `t` seconds: 0 at rest, 1 at the target. */
  position: (t: number) => number;
  /** Rate of change of progress at `t` seconds. */
  velocity: (t: number) => number;
  /** Damping ratio: < 1 oscillates, = 1 is critical, > 1 creeps. */
  dampingRatio: number;
  /** Natural angular frequency, rad/s. */
  naturalFrequency: number;
};

/** Longest motion compiled to an easing; sampled at 1 ms, that is at most 20,000 points. */
const MAX_SECONDS = 20;

/** Below this distance from `ζ = 1` the critically damped form is used, avoiding a 0/0 in the others. */
const CRITICAL_BAND = 1e-6;

// Displacement starts at 1 (a full unit from the target) and moves toward 0;
// progress is its complement. Velocity in progress units is the negated displacement rate.

export function solveSpring({ stiffness, damping, mass = 1, velocity = 0 }: SpringConfig): SpringSolution {
  if (!(stiffness > 0) || !(mass > 0) || !(damping >= 0)) {
    throw new RangeError('A spring needs stiffness > 0, mass > 0 and damping ≥ 0.');
  }

  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const x0 = 1;
  const v0 = -velocity;

  let x: (t: number) => number;
  let dx: (t: number) => number;

  if (Math.abs(zeta - 1) < CRITICAL_BAND) {
    // Critically damped: the fastest return without overshoot.
    // x(t) = (A + B·t)·e^(−ω₀t)
    const a = x0;
    const b = v0 + w0 * x0;
    x = (t) => (a + b * t) * Math.exp(-w0 * t);
    dx = (t) => (b - w0 * (a + b * t)) * Math.exp(-w0 * t);
  } else if (zeta < 1) {
    // Underdamped: a decaying sinusoid at the damped frequency ω_d = ω₀√(1 − ζ²).
    // x(t) = e^(−ζω₀t)·(A·cos ω_d t + B·sin ω_d t)
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const decay = zeta * w0;
    const a = x0;
    const b = (v0 + decay * x0) / wd;
    x = (t) => Math.exp(-decay * t) * (a * Math.cos(wd * t) + b * Math.sin(wd * t));
    dx = (t) => {
      const e = Math.exp(-decay * t);
      const cos = Math.cos(wd * t);
      const sin = Math.sin(wd * t);
      return e * ((b * wd - decay * a) * cos - (a * wd + decay * b) * sin);
    };
  } else {
    // Overdamped: the sum of two decaying exponentials with real roots r₁, r₂ < 0.
    // x(t) = C₁·e^(r₁t) + C₂·e^(r₂t)
    const root = w0 * Math.sqrt(zeta * zeta - 1);
    // The slow root, −ζω₀ + ω₀√(ζ²−1), is a difference of nearly equal numbers when ζ is large
    // and cancels to zero. Vieta's formula (r₁·r₂ = ω₀²) gives it without the subtraction.
    const r2 = -zeta * w0 - root;
    const r1 = (w0 * w0) / r2;
    const c2 = (v0 - r1 * x0) / (r2 - r1);
    const c1 = x0 - c2;
    x = (t) => c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t);
    dx = (t) => c1 * r1 * Math.exp(r1 * t) + c2 * r2 * Math.exp(r2 * t);
  }

  return {
    position: (t) => 1 - x(t),
    velocity: (t) => -dx(t),
    dampingRatio: zeta,
    naturalFrequency: w0,
  };
}

/**
 * The first time after which the spring stays within `epsilon` of rest — in both position
 * and velocity — forever. An analytic envelope bounds the search; a scan backwards from it
 * finds the last excursion, so the answer is tight rather than merely safe.
 */
export function settlingTime(config: SpringConfig, epsilon = 1e-3): number {
  const spring = solveSpring(config);
  const { dampingRatio: zeta, naturalFrequency: w0 } = spring;

  // The slowest decay rate in the solution bounds every term.
  // Overdamped: the slow root's magnitude, ω₀(ζ − √(ζ²−1)), written as ω₀/(ζ + √(ζ²−1)) to avoid cancellation.
  const rate = zeta < 1 ? zeta * w0 : w0 / (zeta + Math.sqrt(Math.max(zeta * zeta - 1, 0)));
  if (rate <= 0) return Infinity; // An undamped spring never settles.

  const resting = (t: number) =>
    Math.abs(1 - spring.position(t)) < epsilon && Math.abs(spring.velocity(t)) < epsilon * w0;

  // Envelope: |x| ≤ M·e^(−rate·t). M depends on the initial velocity and, near critical
  // damping, on a polynomial factor; rather than bound it loosely, start from a first guess
  // and widen the horizon until the spring is provably quiet across its last quarter.
  const magnitude = 2 + Math.abs(config.velocity ?? 0) / rate;
  let horizon = Math.max(Math.log(magnitude / epsilon) / rate, 1e-3);
  for (let i = 0; i < 32 && !(resting(horizon) && resting(horizon * 0.75) && resting(horizon * 1.25)); i++) {
    horizon *= 1.5;
  }

  const step = horizon / 4096;
  for (let t = horizon; t > 0; t -= step) {
    if (!resting(t)) return Math.min(t + step, horizon);
  }
  return 0;
}

export type Point = readonly [x: number, y: number];

/**
 * Ramer–Douglas–Peucker simplification, measuring error vertically.
 *
 * An easing curve is a function of time, so the error that matters is how far the
 * interpolated value drifts at a given instant — not the perpendicular distance used for
 * map polylines. Every input sample is guaranteed to lie within `tolerance` of the output
 * polyline. Iterative, so no input is long enough to overflow the stack.
 */
export function simplify(points: readonly Point[], tolerance: number): Point[] {
  if (points.length <= 2) return points.slice();

  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];

  while (stack.length) {
    const [first, last] = stack.pop()!;
    const [x1, y1] = points[first];
    const [x2, y2] = points[last];
    const slope = (y2 - y1) / (x2 - x1 || 1);

    let worst = -1;
    let worstError = tolerance;
    for (let i = first + 1; i < last; i++) {
      const [x, y] = points[i];
      const error = Math.abs(y - (y1 + slope * (x - x1)));
      if (error > worstError) {
        worstError = error;
        worst = i;
      }
    }

    if (worst !== -1) {
      keep[worst] = 1;
      stack.push([first, worst], [worst, last]);
    }
  }

  return points.filter((_, index) => keep[index]);
}

export type SpringEasing = {
  /** A CSS `<easing-function>`, e.g. `linear(0, 0.42 12.5%, …, 1)`. */
  easing: string;
  /** Duration in milliseconds that the easing must be paired with. */
  duration: number;
  /** The simplified control points, normalised to [0, 1] in time. */
  points: Point[];
};

const trim = (value: number, digits: number) => {
  const text = value.toFixed(digits);
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
};

/**
 * Compiles a spring into a CSS `linear()` easing and its duration. The curve is sampled once
 * per millisecond, then reduced to the fewest stops that stay within `tolerance` of the true
 * motion — typically 20–40 stops for a lively spring, 3–6 for a damped one.
 */
export function springEasing(config: SpringConfig, { tolerance = 0.002, epsilon = 1e-3 } = {}): SpringEasing {
  const spring = solveSpring(config);
  const seconds = settlingTime(config, epsilon);
  if (!Number.isFinite(seconds)) throw new RangeError('An undamped spring cannot be compiled to a finite easing.');

  // A barely-damped spring can take hours to settle. Sampling it coarsely would alias its
  // oscillation into a wrong curve, and sampling it finely would exhaust memory — and no
  // interface motion should last that long anyway. Refuse it, like an undamped one.
  if (seconds > MAX_SECONDS) {
    throw new RangeError(`This spring settles in ${Math.round(seconds)} s; interface motion should settle within ${MAX_SECONDS} s.`);
  }
  const samples = Math.max(2, Math.ceil(seconds * 1000));
  const raw: Point[] = Array.from({ length: samples + 1 }, (_, i) => {
    const x = i / samples;
    return [x, i === samples ? 1 : spring.position(x * seconds)] as const;
  });
  raw[0] = [0, 0];

  const points = simplify(raw, tolerance);
  // Each stop's position must resolve the 1 ms sampling it came from, or a fast-moving stop lands
  // early or late and the curve bends: two decimals of a percent is 0.1 ms on a 1 s spring but
  // 1.8 ms on a long one. Print as many digits as the duration needs, and no more.
  const percentDigits = Math.max(2, Math.ceil(Math.log10(seconds * 1000 / 100 / 0.5)));
  const stops = points.map(([x, y], index) =>
    index === 0 || index === points.length - 1 ? trim(y, 4) : `${trim(y, 4)} ${trim(x * 100, percentDigits)}%`,
  );

  return { easing: `linear(${stops.join(', ')})`, duration: Math.round(seconds * 1000), points };
}

/** The site's named springs. Tokens are compiled from these at build time. */
export const springs = {
  /** Interface feedback: fast, a whisper of overshoot. */
  snappy: { stiffness: 420, damping: 36, mass: 1 },
  /** Panels and dialogs: settles with one soft rebound. */
  gentle: { stiffness: 170, damping: 19, mass: 1 },
  /** Expressive entrances: a visible, physical bounce. */
  bouncy: { stiffness: 260, damping: 13, mass: 1 },
} as const satisfies Record<string, SpringConfig>;

export type SpringName = keyof typeof springs;
