// Regenerates the data arrays pasted into the README's charts, from the real modules.
// Run from the repository root with Node 22.18+ (type stripping):
//   node docs/scripts/readme-data.ts
// Output: the governor run (one value per second, ×1024 particles, with each tier change)
// and the three spring curves sampled every 25 ms. Paste them into the matching
// xychart-beta blocks, then regenerate the static fallbacks in docs/media/diagrams/.

import { createGovernor, tiers } from '../../src/lib/field/governor.ts';
import { settlingTime, solveSpring, springs } from '../../src/lib/spring.ts';
import { mulberry32 } from '../../tests/support/property.ts';

// The simulated device of tests/governor.test.ts: 60 fps up to tier 2, 38 fps above it,
// with ±3 % jitter from mulberry32(7). A fresh generator, so this run starts the stream anew.
const jitter = mulberry32(7);
const noisy = (ms: number) => ms * (0.97 + jitter() * 0.06);
const governor = createGovernor({ tierCount: tiers.length, initial: 2 });
const seconds = 90;
const perSecond: number[] = [];
const changes: string[] = [];
let now = 0;
while (now < seconds * 1000) {
  const interval = noisy(governor.tier <= 2 ? 1000 / 60 : 1000 / 38);
  now += interval;
  const decision = governor.sample(interval, now, null);
  if (decision) changes.push(`${(now / 1000).toFixed(1)} s → T${decision.tier} (${decision.reason})`);
  const s = Math.floor(now / 1000);
  if (s < seconds) perSecond[s] = Math.max(perSecond[s] ?? 0, tiers[governor.tier].particles / 1024);
}
console.log('Governor, particles ×1024 per second:');
console.log(JSON.stringify(perSecond).replaceAll(',', ', '));
console.log(changes.join('\n'));

console.log('\nSprings, progress every 25 ms from 0 to 1,100 ms:');
for (const [name, config] of Object.entries(springs)) {
  const solved = solveSpring(config);
  const samples: number[] = [];
  for (let t = 0; t <= 1100; t += 25) samples.push(+solved.position(t / 1000).toFixed(3));
  console.log(`${name} (ζ ${solved.dampingRatio.toFixed(3)}, settles in ${Math.round(settlingTime(config) * 1000)} ms)`);
  console.log(JSON.stringify(samples).replaceAll(',', ', '));
}
