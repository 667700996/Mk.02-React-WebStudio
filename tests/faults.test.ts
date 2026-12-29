import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gen, mulberry32, recorded, shrink } from '../src/lib/property.ts';
import { anyCase, faultsOf, isSameNumber, simulation, startHunt, withFault } from '../src/lib/trace/faults.ts';
import { locate, runOnce, valuesFor } from '../src/lib/trace/onPage.ts';
import { forAll } from './support/property.ts';

test('shrinking arrives at the simplest case that fails', () => {
  const several = gen.array(gen.int(0, 1000), 0, 20);
  const fails = (values: number[]) => values.some((value) => value >= 500);
  const random = mulberry32(3);
  let shrunk = 0;
  for (let i = 0; i < 100; i++) {
    const { random: source, draws } = recorded(random);
    if (!fails(several(source))) continue;
    const { value } = shrink(several, fails, draws);
    assert.ok(fails(value), 'what is reported still fails');
    assert.equal(value.length, 1);
    assert.ok(value[0] >= 500 && value[0] <= 510, String(value[0]));
    shrunk += 1;
  }
  assert.ok(shrunk > 30);
});

test('a failing property reports the seed, the case and the simplest one', () => {
  assert.throws(() => forAll(gen.int(0, 1000), (value) => value < 900, { runs: 500 }), /PROPERTY_SEED=\d+[^]*Input: \d+[^]*Simplest that fails[^]*: 9\d\d/);
});

test('the shipped shader passes the hunt that the site invites its readers to', async () => {
  const hunt = await startHunt(simulation, mulberry32(1));
  assert.equal(hunt.search(20_000), null);
  assert.equal(hunt.searched, 20_000);
});

test('a broken shader is caught, and the simplest particle still tells', async () => {
  const faults = faultsOf().filter((fault) => !isSameNumber(fault));
  assert.ok(faults.length > 400);
  let [ran, caught, placed] = [0, 0, 0];
  for (let i = 0; i < faults.length; i += 13) {
    let hunt;
    try {
      hunt = await startHunt(withFault(faults[i]), mulberry32(i));
    } catch {
      continue; // It does not compile: caught sooner still.
    }
    ran += 1;
    const finding = hunt.search(3000);
    if (!finding) continue;
    caught += 1;
    assert.notDeepEqual(finding.expected, finding.got);
    if (!finding.first) continue;
    placed += 1;
    assert.ok(finding.first.line >= 1 && finding.first.line <= simulation.split('\n').length);
  }
  assert.ok(caught >= ran * 0.95, `${caught} of ${ran}`);
  assert.ok(placed >= caught * 0.9, `${placed} of ${caught} placed on a line`);
});

test('the generator reaches both sides of every branch', () => {
  const random = mulberry32(5);
  const cases = Array.from({ length: 500 }, () => anyCase(random));
  for (const side of [
    ({ input, index }: (typeof cases)[number]) => index >= input.count,
    ({ particle: [x] }: (typeof cases)[number]) => x < -0.02 || x > 1.02,
    ({ input }: (typeof cases)[number]) => input.pointer.strength > 0,
  ]) assert.ok(cases.some(side) && !cases.every(side));
});

test('values find their way back to the lines of the file', () => {
  for (const [language, path] of [['wgsl', 'wgsl.ts'], ['glsl', 'shaders.ts']] as const) {
    const lines = readFileSync(new URL(`../src/lib/field/${path}`, import.meta.url), 'utf8').split('\n');
    const { traces } = runOnce(language, mulberry32(9));
    const values = valuesFor(traces, lines);
    assert.ok(values.size > 50, `${language}: ${values.size}`);
    for (const trace of traces) {
      const rows = trace.shader.source.split('\n');
      locate(trace.shader.source, lines).forEach((line, row) => line >= 0 && assert.equal(lines[line], rows[row]));
      // Every statement that ran is found, in the function it belongs to.
      const at = locate(trace.shader.source, lines);
      for (const step of trace.steps) {
        const row = trace.shader.source.slice(0, trace.nodes[step].end).split('\n').length - 1;
        assert.ok(at[row] >= 0, rows[row]);
      }
    }
    const says = (text: string) => values.get(lines.findIndex((line) => line.includes(text)));
    assert.match(says(language === 'wgsl' ? 'let lifespan' : 'float lifespan')!, /^\d+\.?\d*$/);
  }
});
