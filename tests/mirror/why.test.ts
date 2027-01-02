/**
 * Whether what is named as the reason is all of it. If a value was made only from the events that are said to be behind it, then everything
 * else may have come out differently. So random programs run a second time, and every number that is not among the reasons is replaced by
 * another one the moment it is made. The value that was asked about has to stay what it was.
 *
 * The way through the program must not change, or the second run could not be held against the first. So what decided on a way, and where
 * something was looked up, is left alone as well. Each of these is asked about in its turn.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { reasonsFor } from '../../src/mirror/why/reasons.ts';
import type { Tracer } from '../../src/mirror/why/tracer.ts';
import { behind, follow, matters, unmoved, wayOf } from '../support/meddling.ts';
import { forAll, type Gen } from '../support/property.ts';
import { forking } from './forking.ts';
import { tangled } from './tangled.ts';

test('whatever is not behind a value can be changed without changing the value', () => {
  let touched = 0;
  let asked = 0;
  forAll(((random) => ({ text: tangled(random), which: random(), by: random() })) satisfies Gen<unknown>, ({ text, which, by }) => {
    const first = follow(text);
    if (!first.told.length) return;
    const { trail, told } = first;
    const mine = told[Math.floor(which * told.length)];
    const fixed = behind(trail, mine.ids, behind(trail, wayOf(trail)));
    const second = follow(text, (id, value) => (fixed.has(id) || typeof value !== 'number' ? value : value + 1 + Math.floor(by * 5)));
    assert.equal(second.told.length, told.length, 'The way through the program is another');
    const again = second.told[told.indexOf(mine)];
    assert.deepEqual(again, mine, text);
    touched += second.changed.length;
    asked++;
  }, { runs: 600 });
  // It would be no wonder if there were nothing that could be changed.
  assert.ok(touched > asked * 3, `${touched} changes for ${asked} values`);
});

test('a decision that kept something from being done is a reason as well, so nothing else can be turned round without harm', () => {
  let turned = 0;
  let tried = 0;
  forAll(((random) => ({ text: forking(random), which: random(), by: random() })) satisfies Gen<unknown>, ({ text, which, by }) => {
    tried++;
    const { trail, told } = follow(text);
    const line = Math.floor(which * told.length);
    const fixed = behind(trail, told[line].ids, new Set(), true);
    const others: number[] = [];
    follow(text, (id, value) => {
      if (!fixed.has(id)) others.push(id);
      return value;
    });
    if (!others.length) return;
    // The run may go quite another way after this, so only one of them is another each time.
    const mine = others[Math.floor(by * others.length)];
    const again = follow(text, (id, value) => (id !== mine ? value : typeof value === 'number' ? value + 1 : !value)).told;
    assert.equal(again.length, told.length, text);
    assert.deepEqual(again[line].values, told[line].values, `${trail.placeOf(mine)} is not named as a reason for line ${line}: ${follow(text).codeOf(mine)}\n${text}`);
    turned++;
  }, { runs: 2000 });
  assert.ok(turned > tried / 2, `${turned} of ${tried}`);
});

/** All that one can come to who presses one answer after the other. */
function pressed(tracer: Tracer, asked: readonly number[]): Set<number> {
  const all = new Set<number>(asked);
  const seen = new Set<number>();
  for (const id of all) {
    const reasons = reasonsFor(tracer, id, [], { told: Infinity, alike: Infinity, decisions: Infinity });
    if (!reasons) continue;
    const { root, through, values, places, because, call } = reasons;
    for (const { way, id: origin } of [root, ...through, ...values, ...places, ...because, ...(call ? [call] : [])]) {
      all.add(way);
      seen.add(origin);
    }
    // What stands in the expression itself is not told once more.
    for (const part of tracer.trail.get(root.id)!.from) seen.add(part);
  }
  return new Set([...all, ...seen]);
}

test('no decision is lost for whoever presses one answer after the other', () => {
  let turned = 0;
  let tried = 0;
  forAll(((random) => ({ text: forking(random), which: random(), by: random() })) satisfies Gen<unknown>, ({ text, which, by }) => {
    tried++;
    const { tracer, told } = follow(text);
    const line = Math.floor(which * told.length);
    const known = pressed(tracer, told[line].ids);
    const others: number[] = [];
    follow(text, (id, value) => {
      if (!known.has(id)) others.push(id);
      return value;
    });
    if (!others.length) return;
    const mine = others[Math.floor(by * others.length)];
    const again = follow(text, (id, value) => (id !== mine ? value : typeof value === 'number' ? value + 1 : !value)).told;
    assert.deepEqual(again[line]?.values, told[line].values, `Nobody comes to this from line ${line}: ${follow(text).codeOf(mine)}\n${text}`);
    turned++;
  }, { runs: 500 });
  assert.ok(turned > tried / 2, `${turned} of ${tried}`);
});

test('what is told of lists, maps and what goes through them is what was put there', () => {
  for (const text of [
    "const m = new Map([[1, 2], [3, 4]]); m.set(5, [6, 7]); for (const v of m.values()) log(v.length ? v[1] : v); for (const k of m.keys()) log(k); for (const [k, v] of m) log(k); for (const e of m.entries()) log(e[1]);",
    "const s = new Set([1, 2]); s.add(3); for (const v of s) log(v); for (const [a, b] of s.entries()) log(b); for (const i of [7, 8].keys()) log(i); for (const [i, v] of [7, 8].entries()) { log(i); log(v); }",
    "log([...new Map([[1, 2], [3, 4]]).values()][1]); log([...new Int32Array([4, 5]).entries()][1][1]); log(new Map([[1, 2]]).get(1)); log(Object.fromEntries([['a', 5]]).a);",
    "const a = [1, 2, 3, 4]; a.fill(9, 1, 2); a.copyWithin(2, 0, 1); a.splice(1, 1, 7, 8); a.reverse(); a.unshift(5); for (const each of a) log(each); log(a.pop()); log(a.shift()); log(a.at(-1)); log(a.slice(1, 3)[1]); log(a.concat([6], 7)[6]);",
    "(async () => { for await (const each of [[5, 6], Promise.resolve([7])]) log(each[0]); const [x, y] = await Promise.all([1, Promise.resolve(2)]); log(x); log(y); })();",
    "const f = (...all) => all[1]; log(f(1, 2)); log(f.call(0, 3, 4)); log(f.apply(0, [5, 6])); log([1, 2, 3].reduce((sum, each) => sum + each, 4)); log([3, 1, 2].sort((p, q) => p - q)[0]); log([1, 2].flatMap((each) => [each, each + 1])[3]);",
    "const r = new Uint8Array(4); r[1] = 300; log(r[1]); r.set([7, 8], 2); log(r[3]); const v = new DataView(r.buffer); v.setInt16(0, 513); log(r[0]); log(v.getInt16(2)); r.fill(6); log(r.at(-1)); log(r.subarray(1)[0]);",
    'Promise.resolve(8).finally(() => 9).then((w) => log(w)); Promise.resolve([4, 5]).then(([p, q]) => q).then(Number).then(log);',
  ]) unmoved(text);
});

test('what is named as the source of a value is no more than that: each of these numbers changes it', () => {
  for (const text of [
    'const a = 3; const o = { b: 1, get c() { return a + 4; } }; log({ ...o }.c); log(Object.values(o)[1]); log(Object.entries(o)[1][1]); log(Object.assign({}, o).c); const { b, ...rest } = o; log(rest.c); log(b); const name = { toString() { return "b"; } }; log(o[name]);',
    'const a = 3; (async () => { const x = await 1; const y = await a; log(y); log(x); })();',
    'const a = 3; Promise.resolve(a + 1).then((w) => { log(w); return w * 2; }).then(log); Promise.reject(a + 5).catch((w) => log(w));',
    'const a = 3; Promise.all([a, Promise.resolve(a + 1), (async () => a * 2)()]).then((r) => { log(r[0]); log(r[1]); log(r[2]); }); Promise.allSettled([a, Promise.reject(a + 7)]).then((r) => { log(r[0].value); log(r[1].reason); });',
    'const a = 3; Promise.race([new Promise((ok) => setTimeout(() => ok(a + 5), 10)), new Promise(() => {})]).then((w) => log(w)); Promise.any([Promise.reject(4), a + 2]).then((w) => log(w));',
    'const one = async (n) => { const z = await n; return z + 1; }; (async () => { log(await one(4)); log(await one(await one(5))); try { await (async () => { throw 6; })(); } catch (e) { log(e); } })();',
    'const late = async function* () { yield 4; yield 5; }; (async () => { for await (const each of late()) log(each); })();',
    'function* g() { const got = yield 1; log(got); yield got * 2; } const w = g(); log(w.next().value); log(w.next(7).value); log([...g()].length); ',
    'function* g() { yield 3; yield 5; } const [p, q] = [...g()]; log(p); log(q); log(Math.max(...g()));',
    'const each = { [Symbol.iterator]() { let i = 0; return { next: () => ({ value: i + 4, done: i++ > 1 }) }; } }; log([...each][1]);',
    '[5, 6].map((v) => { class C { a = v; } new C(); return v + 1; }).forEach((w) => log(w)); const k = [5, 6].filter((v) => { class C { a = v; } return new C().a > 5; }); log(k[0]); log([4, 7].find((v) => v > 5)); log([4, 7].findLast((v) => v < 5)); log([1, 2].with(-1, 9)[1]); log([1, 2].toSpliced(1, 0, 8)[1]); const m = new Map([[1, 2]]); m.set(3, 4); log([...m.keys()][1]); log([...m.values()][1]);',
    "const l = [1, 2, 3]; l[5] = 9; log(l.length); l.length = 2; log(l.length); log(l[1]); const r = {}; ['p', 'q'].forEach((x, i) => { r[x] = i; }); log(r.q);",
    "const m = new Map([['k', 4], ['l', 5]]); log(m.get('l')); m.delete('k'); log(m.get('k'));",
    'const t = new Uint8Array(4); t[1] = 7; log(t.length); t.set([5, 300], 2); log(t[2]); log(t[3]); const u = new Int32Array([6, 8]); log(u[1]); log(new Float64Array(u)[0]); log(Int16Array.from([2, 3], (n) => n * 4)[1]); log(Array.from([4, 5], (n, i) => n + i)[1]); log([4, 5, 6].reduce((p, n, i) => p * n + i)); log(t.byteLength);',
  ]) {
    unmoved(text);
    matters(text);
  }
});
