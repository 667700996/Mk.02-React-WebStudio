import assert from 'node:assert/strict';
import test from 'node:test';
import { parseColor } from '../src/lib/color.ts';
import { forAll, gen } from './support/property.ts';

const close = (actual: number[] | null, expected: number[]) => {
  assert.ok(actual, 'expected a colour');
  actual.forEach((channel, i) => assert.ok(Math.abs(channel - expected[i]) < 1e-9, `${actual} ≠ ${expected}`));
};

test('parses every notation the tokens use', () => {
  close(parseColor('#ff4f00'), [1, 79 / 255, 0]);
  close(parseColor(' #FFF '), [1, 1, 1]);
  close(parseColor('#11111280'), [17 / 255, 17 / 255, 18 / 255]);
  close(parseColor('rgb(17, 17, 18)'), [17 / 255, 17 / 255, 18 / 255]);
  close(parseColor('rgb(17 17 18 / 0.1)'), [17 / 255, 17 / 255, 18 / 255]);
  close(parseColor('rgba(100%, 0%, 50%, 1)'), [1, 0, 0.5]);
});

test('rejects what it does not understand', () => {
  for (const input of ['', 'red', '#ff', '#gggggg', 'rgb(1, 2)', 'hsl(0 0% 0%)', 'rgb(a, b, c)']) {
    assert.equal(parseColor(input), null, input);
  }
});

test('hex and rgb() agree on every colour', () => {
  forAll(gen.array(gen.int(0, 255), 3, 3), (channels) => {
    const hex = `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
    assert.deepEqual(parseColor(hex), parseColor(`rgb(${channels.join(' ')})`));
  });
});
