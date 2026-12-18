import assert from 'node:assert/strict';
import test from 'node:test';
import { formatBytes, formatMs, rate } from '../src/lib/vitals.ts';

test('ratings follow the published Core Web Vitals thresholds, inclusive at the boundary', () => {
  assert.equal(rate('lcp', 2500), 'good');
  assert.equal(rate('lcp', 2501), 'needs-improvement');
  assert.equal(rate('lcp', 4001), 'poor');
  assert.equal(rate('cls', 0.1), 'good');
  assert.equal(rate('cls', 0.25), 'needs-improvement');
  assert.equal(rate('inp', 200), 'good');
  assert.equal(rate('inp', 501), 'poor');
  assert.equal(rate('ttfb', 1800), 'needs-improvement');
});

test('formats milliseconds and bytes for the monitor', () => {
  assert.equal(formatMs(null), '—');
  assert.equal(formatMs(104.4), '104 ms');
  assert.equal(formatMs(2480), '2.48 s');
  assert.equal(formatBytes(139_264), '136 kB');
  assert.equal(formatBytes(null), '—');
});
