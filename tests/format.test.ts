import assert from 'node:assert/strict';
import test from 'node:test';

// West of UTC, where formatting in local time would show the previous day.
process.env.TZ = 'America/New_York';
const { formatDate, toIsoDate } = await import('../src/lib/format.ts');

test('formats date-only strings without shifting the day', () => {
  assert.equal(formatDate('2025-02-06'), 'Feb 6, 2025');
});

test('returns unparseable input unchanged', () => {
  assert.equal(formatDate('soon'), 'soon');
});

test('normalises YAML dates to ISO strings', () => {
  assert.equal(toIsoDate(new Date('2025-02-06')), '2025-02-06');
  assert.equal(toIsoDate('2025-02-06'), '2025-02-06');
});
