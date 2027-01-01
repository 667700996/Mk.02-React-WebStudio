/**
 * A chip on the bench: what it shows, what it answers, how it is drawn, and the random tries that run beside the proof. The chips of the
 * page are tested as they stand, with what is said of them there.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMPLES } from '../../src/silicon/examples.ts';
import { compile } from '../../src/silicon/language/build.ts';
import { depthsOf, feedsOf } from '../../src/silicon/logic/circuit.ts';
import { drawingOf } from '../../src/silicon/logic/drawing.ts';
import { afterTick, rowOf } from '../../src/components/silicon/chipState.ts';
import { anyFilm } from '../../src/silicon/logic/feed.ts';
import { openingOf } from '../../src/silicon/prove/opening.ts';
import { createRun, rowsOf } from '../../src/silicon/logic/run.ts';
import { settle, type Finding } from '../../src/silicon/prove/claims.ts';
import { createTries } from '../../src/silicon/prove/tries.ts';
import { forAll, gen } from '../support/property.ts';

const example = (name: string) => EXAMPLES.find((one) => one.name === name)!.text;
const changed = (name: string, old: string, next: string) => {
  assert.ok(example(name).includes(old), `${name} no longer says “${old}”.`);
  return example(name).replace(old, () => next);
};
const provenIn = (findings: Finding[]) => findings.flatMap((finding) => (finding.kind === 'proven' ? finding.claims : []));

test('the lock is opened by keys that nobody wrote down', () => {
  const circuit = compile(example('A lock'));
  const broken = [...settle(circuit)].at(-1)!;
  assert.ok(broken.kind === 'broken' && broken.film.length === 11, broken.kind);
  // The same mixing, written again as arithmetic.
  let [mix, count] = [0, 0];
  for (const [key, press] of broken.film.slice(0, 10)) {
    if (!press) continue;
    mix = ((((mix << 5) | (mix >>> 27)) ^ Number(key)) + (mix >>> 3) + 77) >>> 0;
    count++;
  }
  assert.deepEqual([mix, count], [0x5a3c91e7, 10]);
  const run = createRun(circuit, broken.film);
  const { needed, given } = run.why(10, circuit.outputs[0].bits);
  assert.deepEqual([needed, given], [50, 55]);
});

test('every other chip of the page keeps its word, and breaks it when it is changed as the page suggests', () => {
  for (const { name, text } of EXAMPLES.slice(1)) {
    const circuit = compile(text);
    assert.equal(new Set(provenIn([...settle(circuit)])).size, circuit.claims.length, name);
  }
  const mistakes: [name: string, old: string, next: string, ticks: number][] = [
    ['A queue', 'not full and ', '', 6],
    ['Lights', '1 => YELLOW, _ => RED };\n  side', '_ => RED };\n  side', 8],
    ['Turns', 'if any(go) {', 'if go[0] {', 5],
    ['Adders', 'high.p and low.g', 'low.g', 1],
    ['A divider', 'next >= wide(by', 'next > wide(by', 6],
  ];
  for (const [name, old, next, ticks] of mistakes) {
    const films = [...settle(compile(changed(name, old, next)), { ticks })].flatMap((finding) => (finding.kind === 'broken' ? [finding.film.length] : []));
    assert.ok(films.length, `${name} should fail.`);
    assert.ok(Math.min(...films) <= ticks, `${name} fails only after ${films} ticks.`);
  }
});

test('the bits that are not part of the reasons can be anything', () => {
  const circuit = compile(example('A queue'));
  const film = gen.array(gen.record({ put: gen.int(0, 1), take: gen.int(0, 1), data: gen.int(0, 15) }), 1, 14);
  forAll(gen.record({ film, other: gen.int(1, 2 ** 30), row: gen.int(0, 20) }), ({ film, other, row }) => {
    const numbers = film.map(({ put, take, data }) => [put, take, data].map(BigInt));
    const run = createRun(circuit, numbers);
    const rows = rowsOf(circuit);
    const { bits } = rows[row % rows.length];
    const tick = film.length - 1;
    const { story } = run.why(tick, bits);
    const needed = new Set(story.map((cause) => `${cause.tick},${cause.node}`));
    let state = other;
    const noise = () => ((state = (Math.imul(state, 1103515245) + 12345) >>> 0) >>> 30) & 1;
    const shaken = numbers.map((given, at) => circuit.inputs.map((input, i) =>
      input.bits.reduce((sum, bit, k) => sum | (BigInt(needed.has(`${at},${bit >> 1}`) ? Number((given[i] >> BigInt(k)) & 1n) : noise()) << BigInt(k)), 0n)));
    assert.equal(createRun(circuit, shaken).number(tick, bits), run.number(tick, bits));
  });
});

test('numbers are shown as they went in, and as arithmetic has them come out', () => {
  const circuit = compile('chip it(a: 9, b: 9) -> (not_a: 9, sum: 9, last: 9) { reg r: 9 = 300; r <- a; not_a = ~a; sum = a + b; last = r; }');
  forAll(gen.array(gen.record({ a: gen.int(0, 511), b: gen.int(0, 511) }), 1, 5), (list) => {
    const run = createRun(circuit, list.map(({ a, b }) => [BigInt(a), BigInt(b)]));
    list.forEach(({ a, b }, tick) => {
      assert.deepEqual(circuit.inputs.map(({ bits }) => Number(run.number(tick, bits))), [a, b]);
      assert.deepEqual(circuit.outputs.map(({ bits }) => Number(run.number(tick, bits))), [511 - a, (a + b) % 512, tick ? list[tick - 1].a : 300]);
    });
  });
});

test('a line for everything that goes in, is remembered or comes out, but none twice', () => {
  const rows = rowsOf(compile('chip it(a: 2) -> (same: 2, twice: 2) { reg r: 2; r <- a; same = r; twice = r + r; }'));
  assert.deepEqual(rows.map(({ name, kind }) => [name, kind]), [['a', 'input'], ['r', 'register'], ['twice', 'output']]);
});

test('a run counts for as long as what goes in keeps to what is assumed, and never again', () => {
  const kept = (film: bigint[]) => createRun(compile('chip it(a: 2) -> (z) { z = a[0]; assume a != 3; }'), film.map((a) => [a])).kept;
  assert.deepEqual([kept([0n, 1n, 2n]), kept([0n, 3n, 2n]), kept([3n, 0n])], [3, 1, 0]);
});

test('the run to begin with keeps to what is assumed for as long as one of a few does', () => {
  const film = (rest: string) => anyFilm(compile(`chip it(a: 3) -> (z) { reg n: 4; n <- n + 1; z = any(a); ${rest} }`), 12);
  assert.equal(film('').length, 12);
  const kept = film('assume a[2] == before(a[2]);');
  assert.ok(kept.length > 2 && kept.every(([a]) => a < 4n), String(kept));
  assert.equal(film('assume n < 5;').length, 5);
  assert.equal(film('assume a != a;').length, 0);
});

test('a run to begin with is searched for where chance does not find one, and never breaks what is assumed', () => {
  const opening = (text: string) => {
    const circuit = compile(text);
    const film = openingOf(circuit, 12);
    return { film, kept: createRun(circuit, film).kept };
  };
  const rare = opening('chip it(a: 16, b) -> (z) { reg n: 16 = 7; n <- a; z = b; assume a == n + 1; }');
  assert.deepEqual([rare.film.length, rare.kept, rare.film[0][0], rare.film[11][0]], [12, 12, 8n, 19n]);
  // Five ticks are possible and no more, or none at all: then there is one of zeros that does not count.
  assert.deepEqual(Object.values(opening('chip it(a: 16) -> (z) { reg n: 4; n <- n + 1; z = a[0]; assume a == 1234 and n < 5; }')), [Array(5).fill([1234n]), 5]);
  assert.deepEqual(Object.values(opening('chip it(a: 2, b) -> (z) { z = b; assume a != a; }')), [[[0n, 0n]], 0]);
});

test('a value is found in the table by its name, and a gate by the number that it is a bit of', () => {
  const rows = rowsOf(compile('chip it(a: 2, c) -> (y, z, w: 2) { y = c; z = c; w = a; }'));
  const { bits: [low, high] } = rows.find(({ name }) => name === 'a')!;
  const c = rows.find(({ name }) => name === 'c')!.bits;
  const at = (name: string, wires: readonly number[], claim = false) => rows[rowOf(rows, { name, wires, tick: 0, claim })]?.name;
  assert.deepEqual(['c', 'y', 'z'].map((name) => at(name, c)), ['c', 'y', 'z']);
  assert.deepEqual([at('w', [low, high]), at('a[1]', [high]), at('“c”', c), at('never c', c, true), at('“a ^ c”', [998])], ['w', 'a', 'c', undefined, undefined]);
});

test('random tries find what happens often, never what cannot happen, and say in which claim', () => {
  const often = compile('chip it(a: 4) -> (z) { reg n: 3; if a == 7 { n <- n + 1; } z = n[0]; always n != 3; always n < 7 or n == 7; }');
  const { ticks, broken } = createTries(often).go(2000);
  assert.equal(broken?.claim, 0);
  assert.ok(ticks < 2000 * 32);
  // What went in breaks the claim again, at its last tick and not before.
  const run = createRun(often, broken!.film);
  assert.deepEqual(broken!.film.map((_, tick) => run.holds(tick, often.claims[0].wire)), broken!.film.map((_, tick) => tick < broken!.film.length - 1));
  // What the chip is told never to meet does not count, not even later in the same run.
  assert.deepEqual(createTries(compile('chip it(a: 4) -> (z) { reg n: 3; if a == 7 { n <- n + 1; } z = n[0]; assume a != 7; always n != 1; }')).go(20_000).broken, null);
  // Of 32 runs, none is left where nothing may go in, and only what is really tried is counted.
  const counted = (rest: string, ticks: number) => createTries(compile(`chip it(a: 2) -> (z) { reg n: 6; n <- n + 1; z = n[0]; ${rest} always n <= 63; }`)).go(ticks).ticks;
  assert.equal(counted('', 128), 128 * 32);
  assert.equal(counted('assume a != a;', 128), 0);
  // After the fifth tick none of the runs goes on, so all of them begin again with the seventh.
  assert.equal(counted('assume n < 5;', 128), (21 * 5 + 2) * 32);
  // Few runs get so far without it, so many of them have to begin again.
  const late = createTries(compile('chip it(a: 2) -> (z) { reg n: 6; n <- n + 1; z = n[0]; assume a != 3; always n != 24; }'));
  assert.equal(late.go(25).broken, null);
  const found = late.go(30_000).broken;
  assert.deepEqual([found?.claim, found?.film.length], [1, 25]);
  assert.ok(found!.film.every(([a]) => a !== 3n));
  // Some runs are longer than others, for this needs a hundred ticks without a break.
  assert.equal(createTries(compile('chip it(a) -> (z) { reg n: 7; n <- n + 1; z = a; always n != 100; }')).go(1000).broken?.film.length, 101);
});

test('in the drawing every gate stands to the right of what feeds it, and no two in one place', () => {
  for (const { name, text } of EXAMPLES) {
    const circuit = compile(text);
    const { nodes, places, wires, crossings } = drawingOf(circuit);
    assert.equal(nodes.length, circuit.nodes.count - 1);
    assert.equal(wires.length, 2 * [...nodes].reduce((sum, node) => sum + feedsOf(circuit.nodes, node).length, 0));
    for (let i = 0; i < wires.length; i += 2) assert.ok(places[2 * wires[i]] < places[2 * wires[i + 1]], name);
    assert.equal(new Set(Array.from(nodes, (_, i) => `${places[2 * i]},${places[2 * i + 1]}`)).size, nodes.length, name);
    assert.ok(places.every((at, i) => Math.abs(at) <= (i % 2 ? 1 : 2)));
    assert.ok(crossings.every((at) => at >= 0 && at < nodes.length));
    const depths = depthsOf(circuit.nodes);
    assert.ok(Math.max(...depths) > 1);
  }
});

test('a film of any length comes to its end, is soon over, and is slow where it happens', () => {
  forAll(gen.int(0, 5000), (last) => {
    let [tick, time] = [0, 0];
    const waits: number[] = [];
    while (tick < last) {
      const { next, wait } = afterTick(tick, last);
      assert.ok(next > tick && next <= last, `from ${tick} to ${next}`);
      waits.push(wait);
      [tick, time] = [next, time + wait];
    }
    assert.ok(waits.slice(-8).every((wait) => wait === 420), 'the last ticks can be followed');
    assert.ok(time <= 12_000, `${last} ticks take ${time} ms`);
  });
});
