import assert from 'node:assert/strict';
import test from 'node:test';
import { settlingTime, simplify, solveSpring, springEasing, springs, type Point, type SpringConfig } from '../src/lib/spring.ts';
import { forAll, gen } from './support/property.ts';

/** Any physically sensible spring, spanning all three damping regimes. */
const anySpring = gen.record<Required<SpringConfig>>({
  stiffness: gen.logFloat(20, 2000),
  mass: gen.logFloat(0.2, 5),
  damping: gen.logFloat(2, 300),
  velocity: gen.float(-8, 8),
});

/** Classical fourth-order Runge–Kutta on the equation of motion, as an independent oracle. */
function integrate({ stiffness: k, damping: c, mass: m = 1, velocity = 0 }: SpringConfig, until: number, dt = 1e-4) {
  let x = 1;
  let v = -velocity;
  const accel = (x: number, v: number) => (-k * x - c * v) / m;
  for (let t = 0; t < until - 1e-12; t += dt) {
    const h = Math.min(dt, until - t);
    const k1x = v, k1v = accel(x, v);
    const k2x = v + (h / 2) * k1v, k2v = accel(x + (h / 2) * k1x, v + (h / 2) * k1v);
    const k3x = v + (h / 2) * k2v, k3v = accel(x + (h / 2) * k2x, v + (h / 2) * k2v);
    const k4x = v + h * k3v, k4v = accel(x + h * k3x, v + h * k3v);
    x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  }
  return { position: 1 - x, velocity: -v };
}

test('the closed form agrees with numerical integration in every damping regime', () => {
  forAll(gen.record({ spring: anySpring, t: gen.float(0, 0.6) }), ({ spring, t }) => {
    const exact = solveSpring(spring);
    const numeric = integrate(spring, t);
    assert.ok(Math.abs(exact.position(t) - numeric.position) < 1e-6, `position ${exact.position(t)} vs ${numeric.position}`);
    assert.ok(Math.abs(exact.velocity(t) - numeric.velocity) < 1e-4, `velocity ${exact.velocity(t)} vs ${numeric.velocity}`);
  }, { runs: 60 });
});

test('initial conditions hold exactly, including at critical damping', () => {
  const critical = { stiffness: 100, mass: 1, damping: 20, velocity: 3 };
  assert.equal(solveSpring(critical).dampingRatio, 1);
  forAll((random) => (random() < 0.2 ? critical : anySpring(random)), (spring) => {
    const solution = solveSpring(spring);
    assert.ok(Math.abs(solution.position(0)) < 1e-12);
    assert.ok(Math.abs(solution.velocity(0) - (spring.velocity ?? 0)) < 1e-9);
  });
});

test('only underdamped springs overshoot from rest', () => {
  forAll(anySpring, (spring) => {
    const solution = solveSpring({ ...spring, velocity: 0 });
    const peak = Math.max(...Array.from({ length: 400 }, (_, i) => solution.position((i / 400) * 3)));
    if (solution.dampingRatio >= 1) assert.ok(peak <= 1 + 1e-9, `ζ=${solution.dampingRatio} peaked at ${peak}`);
    else if (solution.dampingRatio < 0.7) assert.ok(peak > 1, `ζ=${solution.dampingRatio} never overshot`);
  });
});

test('after its settling time a spring never leaves the rest band', () => {
  forAll(anySpring, (spring) => {
    const epsilon = 1e-3;
    const solution = solveSpring(spring);
    const settled = settlingTime(spring, epsilon);
    assert.ok(Number.isFinite(settled) && settled > 0);
    for (let i = 0; i <= 200; i++) {
      const t = settled * (1 + i / 50);
      assert.ok(Math.abs(1 - solution.position(t)) < epsilon * 1.0001, `left the band at t=${t}`);
    }
  }, { runs: 80 });
});

test('simplification keeps every sample within tolerance and preserves the endpoints', () => {
  const curve = gen.record({
    samples: gen.array(gen.float(-1, 2), 2, 400),
    tolerance: gen.logFloat(1e-4, 0.1),
  });
  forAll(curve, ({ samples, tolerance }) => {
    const points: Point[] = samples.map((y, i) => [i / Math.max(samples.length - 1, 1), y]);
    const kept = simplify(points, tolerance);
    assert.deepEqual(kept[0], points[0]);
    assert.deepEqual(kept.at(-1), points.at(-1));
    let segment = 0;
    for (const [x, y] of points) {
      while (segment < kept.length - 2 && x > kept[segment + 1][0]) segment++;
      const [x1, y1] = kept[segment];
      const [x2, y2] = kept[Math.min(segment + 1, kept.length - 1)];
      const interpolated = x2 === x1 ? y1 : y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
      assert.ok(Math.abs(interpolated - y) <= tolerance + 1e-12, `sample at ${x} off by ${Math.abs(interpolated - y)}`);
    }
  });
});

test('compiled easings are valid CSS linear() functions', () => {
  for (const [name, config] of Object.entries(springs)) {
    const { easing, duration, points } = springEasing(config);
    assert.match(easing, /^linear\(0, .+, 1\)$/, name);
    assert.ok(duration > 100 && duration < 2000, `${name}: ${duration}ms`);
    const stops = [...easing.matchAll(/ ([\d.]+)%/g)].map((match) => Number(match[1]));
    stops.forEach((stop, i) => assert.ok(stop > (stops[i - 1] ?? 0) && stop < 100, `${name}: stops out of order`));
    assert.equal(stops.length, points.length - 2);
    assert.ok(points.length < 64, `${name}: ${points.length} stops is too many`);
  }
});

test('invalid and undamped springs are rejected', () => {
  assert.throws(() => solveSpring({ stiffness: 0, damping: 10 }), RangeError);
  assert.throws(() => solveSpring({ stiffness: 100, damping: -1 }), RangeError);
  assert.throws(() => springEasing({ stiffness: 100, damping: 0 }), RangeError);
});

/** A reference implementation of CSS linear(): piecewise-linear interpolation between stops. */
function evaluateLinear(easing: string, x: number) {
  const stops = easing
    .slice('linear('.length, -1)
    .split(', ')
    .map((stop, i, all) => {
      const [value, at] = stop.split(' ');
      return [at ? Number(at.slice(0, -1)) / 100 : i / (all.length - 1), Number(value)] as const;
    });
  const j = stops.findIndex(([at]) => at >= x);
  if (j <= 0) return stops[0][1];
  const [x1, y1] = stops[j - 1];
  const [x2, y2] = stops[j];
  return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
}

test('the compiled CSS, as a browser would evaluate it, tracks the true motion', () => {
  forAll(anySpring, (spring) => {
    const tolerance = 0.002;
    // Motion longer than 20 s is refused, never approximated.
    if (settlingTime(spring) > 20) return void assert.throws(() => springEasing(spring), RangeError);
    const { easing, duration } = springEasing(spring, { tolerance });
    const truth = solveSpring(spring);
    for (let i = 0; i <= 500; i++) {
      const x = i / 500;
      const expected = i === 500 ? 1 : truth.position(x * (duration / 1000));
      // Stops are printed to 4 decimals and durations rounded to the millisecond: allow for both.
      const slack = tolerance + 1e-3 + Math.abs(truth.velocity(x * duration / 1000)) * 0.0005;
      const actual = evaluateLinear(easing, x);
      assert.ok(Math.abs(actual - expected) < slack, `at ${x}: ${actual} vs ${expected}`);
    }
  }, { runs: 40 });
});

test('extreme springs stay finite: heavy overdamping and near-zero damping', () => {
  // ζ ≈ 1e8: the naive slow root cancels to exactly zero and the spring would never move.
  const heavy = { stiffness: 1, damping: 2e8, mass: 1 };
  const syrup = solveSpring(heavy);
  // Slow rate ω₀/2ζ = 5e-9 /s, so x(t) ≈ 1 − e^(−t·5e-9): exactly 1 − e^(−½) at t = 1e8 s.
  assert.ok(Math.abs(syrup.position(1e8) - (1 - Math.exp(-0.5))) < 1e-6, String(syrup.position(1e8)));
  assert.ok(Number.isFinite(settlingTime(heavy)));

  // ζ ≈ 0.0003: rings for about 40 minutes. Rejected with a reason, not an out-of-memory.
  assert.throws(() => springEasing({ stiffness: 100, damping: 0.006, mass: 1 }), /settles in \d+ s/);
});
