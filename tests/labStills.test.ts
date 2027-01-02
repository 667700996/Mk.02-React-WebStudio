import assert from 'node:assert/strict';
import test from 'node:test';
import { broken, flowing, HEIGHT, optimised, plotted, seated, shaded, WIDTH, type Still } from '../src/lib/labStills.ts';

/** Where the pen comes to stand, one place after the other. */
function placesOf(path: string): [number, number][] {
  const places: [number, number][] = [];
  let [x, y] = [0, 0];
  for (const [, letter, rest] of path.matchAll(/([MLHVhvlaz])([^MLHVhvlaz]*)/g)) {
    const numbers = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (letter === 'M' || letter === 'L') [x, y] = numbers as [number, number];
    else if (letter === 'H') [x] = numbers;
    else if (letter === 'V') [y] = numbers;
    else if (letter === 'h') x += numbers[0];
    else if (letter === 'v') y += numbers[0];
    else if (letter === 'a') for (let i = 0; i < numbers.length; i += 7) [x, y] = [x + numbers[i + 5], y + numbers[i + 6]];
    else if (letter === 'l') for (let i = 0; i < numbers.length; i += 2) places.push([x += numbers[i], y += numbers[i + 1]]);
    places.push([x, y]);
  }
  return places;
}

test('each still says what it shows, is the same at every build, and keeps within its frame', async () => {
  for (const make of [flowing, shaded, seated, broken, optimised, plotted] as (() => Still | Promise<Still>)[]) {
    const still = await make();
    assert.ok(still.says.length > 20);
    assert.deepEqual(await make(), still);
    const size = still.marks.reduce((sum, { path }) => sum + path.length, 0);
    assert.ok(size > 300 && size < 26_000, `${still.says}: ${size}`);
    for (const { path } of still.marks) {
      assert.doesNotMatch(path, /NaN|undefined|e-/);
      for (const [x, y] of placesOf(path)) assert.ok(x >= -16 && x <= WIDTH + 16 && y >= -16 && y <= HEIGHT + 16, `${still.says}: ${x}, ${y}`);
    }
  }
});

test('at the party that is drawn no four are all friends and no four are all strangers', () => {
  const { marks } = seated();
  const strong = new Set<string>();
  const guests = new Map<string, number>();
  for (const { as, path } of marks) {
    if (as === 'own' || path.includes('a')) continue;
    for (const [, from, to] of path.matchAll(/M([\d. ]+)L([\d. ]+)/g)) {
      const pair = [from, to].map((place) => guests.get(place) ?? guests.set(place, guests.size).get(place)!).sort((a, b) => a - b);
      if (as !== 'faint') strong.add(String(pair));
    }
  }
  assert.equal(guests.size, 17);
  for (let a = 0; a < 17; a++) for (let b = a + 1; b < 17; b++) for (let c = b + 1; c < 17; c++) for (let d = c + 1; d < 17; d++) {
    const friends = [[a, b], [a, c], [a, d], [b, c], [b, d], [c, d]].filter((pair) => strong.has(String(pair))).length;
    assert.ok(friends > 0 && friends < 6, `${a}, ${b}, ${c}, ${d}`);
  }
});

test('the queue breaks its word at the tick that is stained, and it takes five to fill four places too far', () => {
  const { marks, words } = broken();
  const [from] = placesOf(marks.find(({ as }) => as === 'stain')!.path)[0];
  const ticks = Math.round(WIDTH / (WIDTH - from));
  assert.equal(ticks, 6);
  assert.deepEqual(words!.filter(({ x }) => x > from).map(({ text }) => text), ['5'], 'the hand that puts has gone five places round');
});
