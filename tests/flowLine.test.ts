import assert from 'node:assert/strict';
import test from 'node:test';
import { flowWith, HOLDS, lineOf, numbersIn, numbersOf, spelt, within } from '../src/lib/flowLine.ts';
import { mulberry32 } from '../src/lib/property.ts';
import { enact, shippedBody } from '../src/lib/trace/law.ts';

const line = lineOf(shippedBody('wgsl'));
const own = numbersOf(line);

test('every number of the line that the field ships with can be held, and lies where it can be pulled to', () => {
  assert.equal(own.length, HOLDS.length);
  own.forEach((value, i) => assert.equal(within(HOLDS[i], value), value, HOLDS[i].means));
  assert.equal(flowWith(line, own), shippedBody('wgsl'));
});

test('whatever the numbers are pulled to, the compiler takes the flow, and a link brings them back', () => {
  const random = mulberry32(20);
  for (let run = 0; run < 12; run++) {
    // Also the two ends, where a number may come to be nought.
    const numbers = HOLDS.map((hold) => within(hold, run === 0 ? -1e9 : run === 1 ? 1e9 : hold.least + random() * (hold.most - hold.least)));
    const flow = flowWith(line, numbers);
    assert.deepEqual(numbersIn(line, flow), numbers);
    const { body } = enact(flow, 'wgsl');
    assert.equal(body.wgsl, flow);
    numbers.forEach((number, i) => assert.ok(body.glsl.includes(String(number)), `${HOLDS[i].means}: ${number} in ${body.glsl}`));
  }
});

test('a number keeps its point, and comes to rest on its steps', () => {
  const hold = { means: '', least: 0.05, most: 3, step: 0.01 };
  assert.deepEqual([17, 0.1 + 0.2, 0, 1.25].map((value) => spelt(value, hold)), ['17.00', '0.30', '0.00', '1.25']);
  assert.equal(spelt(17, { ...hold, step: 0.5 }), '17.0');
  assert.deepEqual([0.617, -4, 99, 0.6000000001].map((value) => within(hold, value)), [0.62, 0.05, 3, 0.6]);
});

test('a flow of another shape, or with numbers beyond reach, is not this line', () => {
  const beyond = flowWith(line, own.with(0, 5));
  for (const flow of ['', 'return 0.62;', beyond, `${shippedBody('wgsl')} // and more`, shippedBody('wgsl').replace('+', '-'), `let a = 1.0;\n${shippedBody('wgsl')}`]) assert.equal(numbersIn(line, flow), null, flow);
});
