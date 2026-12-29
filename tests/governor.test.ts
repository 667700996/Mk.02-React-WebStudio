import assert from 'node:assert/strict';
import test from 'node:test';
import { createGovernor, initialTier, tiers } from '../src/lib/field/governor.ts';
import { forAll, gen, mulberry32 } from './support/property.ts';

/** Drives a governor with a frame-interval function of (tier, time) and records its path. */
function simulate(intervalFor: (tier: number, now: number) => number, { seconds = 60, initial = 2, gpu = () => null as number | null } = {}) {
  const governor = createGovernor({ tierCount: tiers.length, initial });
  const path: Array<{ at: number; tier: number; reason: string }> = [];
  let now = 0;
  while (now < seconds * 1000) {
    const interval = intervalFor(governor.tier, now);
    now += interval;
    const decision = governor.sample(interval, now, gpu());
    if (decision) path.push({ at: now, ...decision });
  }
  return { governor, path };
}

const jitter = mulberry32(7);
const noisy = (ms: number) => ms * (0.97 + jitter() * 0.06);

test('climbs to the top tier when every frame is on time', () => {
  const { governor, path } = simulate(() => noisy(1000 / 60));
  assert.equal(governor.tier, tiers.length - 1);
  assert.ok(path.every((step) => step.reason === 'headroom'));
});

test('falls to the bottom tier on a device that cannot keep up', () => {
  const { governor } = simulate(() => noisy(1000 / 24), { seconds: 20 });
  assert.equal(governor.tier, 0);
});

test('converges on the richest sustainable tier and stops oscillating', () => {
  // Tiers 0–2 fit the 60 Hz budget; 3 and above drop frames.
  const { governor, path } = simulate((tier) => noisy(tier <= 2 ? 1000 / 60 : 1000 / 38), { seconds: 300 });
  assert.equal(governor.tier, 2);
  // Every retry of tier 3 doubles its backoff, so attempts thin out: 2s, 4s, 8s, …, 60s.
  const attempts = path.filter((step) => step.tier === 3 && step.reason === 'headroom').map((step) => step.at);
  const gaps = attempts.slice(1).map((at, i) => at - attempts[i]);
  gaps.slice(1).forEach((gap, i) => assert.ok(gap >= gaps[i] * 0.95, `retry gaps should grow: ${gaps.join(', ')}`));
  assert.ok(attempts.length < 12, `${attempts.length} retries in five minutes`);
});

test('learns a 120 Hz panel and holds it to a 120 Hz budget', () => {
  const fits = simulate(() => noisy(1000 / 120), { seconds: 30 });
  assert.ok(Math.abs(fits.governor.refresh - 1000 / 120) < 0.5);
  assert.equal(fits.governor.tier, tiers.length - 1);

  // At 60 fps on a 120 Hz panel every other frame is missed: an overrun, answered within a second or two.
  // The learned cadence is windowed, so a panel that genuinely drops its rate (VRR, low-power mode)
  // is re-learned rather than punished forever.
  const halves = simulate((tier, now) => noisy(now < 10_000 ? 1000 / 120 : 1000 / 60), { seconds: 20 });
  const firstDrop = halves.path.find((step) => step.reason === 'overrun');
  assert.ok(firstDrop && firstDrop.at > 10_000 && firstDrop.at < 12_500, JSON.stringify(halves.path));
  assert.ok(Math.abs(halves.governor.refresh - 1000 / 60) < 1);
});

test('a steady 30 fps cannot redefine the budget as 30 Hz — unless the GPU proves it idle', () => {
  // No GPU timer: indistinguishable from an overloaded GPU halving vsync, so treat it as overload.
  const blind = simulate(() => 1000 / 30, { seconds: 15 });
  assert.equal(blind.governor.refresh, 1000 / 60);
  assert.equal(blind.governor.tier, 0);

  // Busy GPU: overload, confirmed.
  const busy = simulate(() => 1000 / 30, { seconds: 15, gpu: () => 14 });
  assert.equal(busy.governor.tier, 0);

  // Idle GPU: a 30 Hz cap (battery saver, Low Power Mode). Hold quality, and climb if frames hold.
  const capped = simulate(() => noisy(1000 / 30), { seconds: 30, gpu: () => 2.5 });
  assert.ok(Math.abs(capped.governor.refresh - 1000 / 30) < 1e-9);
  assert.ok(capped.path.every((step) => step.reason === 'headroom'), JSON.stringify(capped.path));
  assert.equal(capped.governor.tier, tiers.length - 1);
});

test('isolated spikes and pauses are not mistaken for overload', () => {
  forAll(gen.record({ spikeEvery: gen.int(12, 90), spike: gen.float(40, 4000) }), ({ spikeEvery, spike }) => {
    let frame = 0;
    const { path } = simulate(() => (++frame % spikeEvery === 0 ? spike : noisy(1000 / 60)), { seconds: 30 });
    assert.ok(path.every((step) => step.reason === 'headroom'), JSON.stringify(path));
  }, { runs: 40 });
});

test('a tier below 4 fps is stepped down, though no window ever fills', () => {
  const { governor, path } = simulate(() => 1000 / 3, { seconds: 20 });
  assert.equal(governor.tier, 0);
  assert.ok(path.every((step) => step.reason === 'overrun'));
  assert.ok(path[0].at <= 1_500, `first step at ${path[0].at} ms`);

  // Two in a row — a tab switch, then a hitch on return — are still a pause.
  const governed = createGovernor({ tierCount: tiers.length, initial: 2 });
  let now = 0;
  for (let i = 0; i < 300; i++) {
    const interval = i % 10 < 2 ? 900 : 1000 / 60;
    now += interval;
    governed.sample(interval, now);
  }
  assert.equal(governed.tier, 2);
});

test('a busy GPU vetoes upgrades even while frames are on time', () => {
  const { governor, path } = simulate(() => noisy(1000 / 60), { gpu: () => 12 });
  assert.equal(governor.tier, 2);
  assert.equal(path.length, 0);
});

test('never leaves the tier range, whatever it is fed', () => {
  forAll(gen.array(gen.logFloat(1, 600), 200, 2000), (intervals) => {
    const governor = createGovernor({ tierCount: tiers.length, initial: 2 });
    let now = 0;
    for (const interval of intervals) {
      now += interval;
      governor.sample(interval, now);
      assert.ok(governor.tier >= 0 && governor.tier < tiers.length);
    }
  }, { runs: 60 });
});

test('first guesses are conservative on constrained hardware', () => {
  assert.equal(initialTier({ coarse: true, cores: 8 }), 1);
  assert.equal(initialTier({ coarse: false, memory: 4, cores: 8 }), 1);
  assert.equal(initialTier({ coarse: false, cores: 8 }), 2);
  assert.equal(initialTier({ coarse: false, cores: 12, memory: 16 }), 3);
  assert.equal(initialTier({ coarse: false }), 2);
});
