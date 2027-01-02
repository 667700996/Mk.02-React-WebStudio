/**
 * What is answered when somebody asks why. A small program shows that the nearest reasons are the ones that a reader would name. Then real
 * tests of this site are asked at many moments. Whoever follows a value back to where it was worked out has to find the same value there,
 * and everything that is told has to be older than what it led to.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createInquiry, type Because, type Inquiry, type Reason } from '../../src/mirror/trial/inquiry.ts';
import type { View } from '../../src/mirror/trial/record.ts';
import { runTrial, type Choice } from '../../src/mirror/trial/trial.ts';
import { mulberry32 } from '../../src/lib/property.ts';
import { OWN, pieces, pieceWith, site } from '../support/trials.ts';

const SHOP = `const prices = new Map([['tea', 3], ['cake', 5]]);
export function total(order, isMember) {
  let sum = 0;
  for (const { name, count } of order) {
    const price = prices.get(name);
    if (price === undefined) continue;
    sum += price * count;
  }
  return isMember ? sum - discountOf(sum) : sum;
}
function discountOf(sum) {
  const share = sum > 10 ? 2 : 0;
  return share;
}
export const never = () => 1;`;
const ORDER = "own.total([{ name: 'tea', count: 2 }, { name: 'nothing', count: 9 }, { name: 'cake', count: 2 }], true);";

/** Asks about a part of the program, as it was the last time that it came to something. */
function askAbout(code: string, program = SHOP, order = ORDER): { because: Because; inquiry: Inquiry; told: (reason: Reason) => string; go: (reason: Reason) => Because } {
  const own = pieceWith(program, order);
  const { record } = runTrial(own, OWN, 1e6);
  let moment = record!.range.to;
  while (record!.view(moment)!.here.code !== code) moment--;
  const inquiry = createInquiry(own, OWN, 1e6);
  const because = inquiry.why({ moment })!;
  const told = (reason: Reason) => [reason.code, inquiry.wordsOf([reason.id]).get(reason.id)].filter((part) => part !== undefined).join(' → ');
  return { because, inquiry, told, go: (reason) => inquiry.why({ id: reason.way })! };
}

test('each answer names the place where a value was worked out, and what went into it there', () => {
  const { because, told, go } = askAbout('isMember ? sum - discountOf(sum) : sum');
  assert.equal(told(because.root), 'sum - discountOf(sum) → 14');
  assert.deepEqual(because.values.map(told), ['sum += price * count → 16', '2 → 2']);
  assert.deepEqual(because.because.map(told), ['isMember → true']);
  assert.match(told(because.call!), /^own\.total\(/);

  const sum = go(because.values[0]);
  assert.deepEqual(sum.values.map(told), ['sum += price * count → 6', 'price * count → 10']);
  // The one that nobody sells was passed over, and the last decision says that this one was not.
  const loop = 'for (const { name, count } of order)';
  assert.deepEqual(sum.because.map(told), [loop, 'price === undefined → false']);

  // What was looked up is the 5 in the text, and where to look was said by the map and by the name.
  const product = go(sum.values[1]);
  assert.deepEqual(product.values.map(told), ['5 → 5', '2 → 2']);
  const price = askAbout('prices.get(name)');
  assert.ok(price.because.places.map(price.told).includes("'cake' → \"cake\""), String(price.because.places.map(price.told)));

  // A decision is asked about like a value.
  const discount = go(because.values[1]);
  assert.ok(discount.isWritten);
  assert.deepEqual(discount.because.map(told), ['sum > 10 → true']);
  assert.deepEqual(go(discount.because[0]).values.map(told), ['sum += price * count → 16']);
});

test('the lines that are lit are those that the value came through, and those that decided about it', () => {
  const { because } = askAbout('share');
  const lit = new Map(because.lines);
  // The share stands in line 12, and everything else only said that it is this one.
  assert.equal(lit.get(12), true);
  for (const line of [3, 4, 5, 6, 7]) assert.equal(lit.get(line), false, `line ${line}`);
  // Nothing was ever asked of this one.
  assert.equal(lit.has(15), false);
});

test('what only said where to look is told as that, and not as something that went into the value', () => {
  const program = (body: string) => `export function run(at, list, map, rows) {\n${body}\n}\nexport const never = () => 1;`;
  for (const code of ['list[one]', 'map.get(one)', 'map.has(one)', 'list.at(one)', 'list.slice(one)', 'rows[one]', 'rows.at(one)', 'new DataView(rows.buffer).getInt16(one)', 'list.with(one, 5)', '`abc`[one]']) {
    const { because, told, inquiry } = askAbout(code, program(`const one = at + 1; const answer = ${code}; return answer;`), 'own.run(0, [1, 2, 3], new Map([[1, 2]]), new Uint8Array([7, 8, 9]));');
    const places = because.places.map(told);
    const values = because.values.map(told);
    // A new list with something else in it is made from the place as well.
    assert.ok(code.includes('with') || code.includes('abc') ? [...places, ...values].includes('at + 1 → 1') : places.includes('at + 1 → 1') && !values.includes('at + 1 → 1'), `${code}: made from ${values}, found by ${places}`);
    // Asked for all at once they say what each of them says alone.
    const all = [because.root, ...because.values, ...because.places].map(({ id }) => id);
    assert.deepEqual([...inquiry.wordsOf(all.toReversed())].sort(), all.flatMap((id) => [...createInquiry(pieceWith(program(`const one = at + 1; const answer = ${code}; return answer;`), 'own.run(0, [1, 2, 3], new Map([[1, 2]]), new Uint8Array([7, 8, 9]));'), OWN, 1e6).wordsOf([id])]).sort());
  }
});

/** A program, what is asked about in it, and then where that was worked out, what it was made from, and why. */
const SMALL: [body: string, code: string, root: string, values: string[], because: string[]][] = [
  ['const l = []; l.push(7); l.push(8); const n = l.push(a);', 'n', 'l.push(a) → 3', ['l.push(8) → 2'], []],
  ['const s = new Set(); s.add(1); s.add(a); const n = s.size;', 'n', 's.size → 2', ['s.add(a) → Set(2) {1, 3}'], []],
  ["let r = 'ok'; try { JSON.parse('{'); } catch { r = 'bad'; } const n = r;", 'n', "'bad' → \"bad\"", [], ["JSON.parse('{') → SyntaxError: Unexpected end of JSON input"]],
  ["let r = 1; try { if (a > 1) throw new Error('x'); } catch (e) { r = e.message; } const n = r;", 'n', 'e.message → "x"', ["new Error('x') → Error: x"], ["throw new Error('x'); → Error: x"]],
  ['let w = 2; if (a > 9) w = 1; const n = w;', 'n', '2 → 2', [], ['a > 9 → false']],
  ['let w = 2; a > 9 && (w = 1); const n = w;', 'n', '2 → 2', [], ['a > 9 → false']],
  ['let i = 0; while (i < a) i++; const n = i;', 'n', 'i++ → 3', ['i++ → 2'], ['i < a → false', 'i < a → true']],
  ['let c = 1; const old = c++; const n = c;', 'n', 'c++ → 2', ['1 → 1'], []],
  ['let t; for (const [k, v] of Object.entries({ x: a + 1 })) t = v; const n = t;', 'n', 'a + 1 → 4', ['3 → 3'], ['for (const [k, v] of Object.entries({ x: a + 1 }))', 'for (const [k, v] of Object.entries({ x: a + 1 })) → ["x", 4]']],
  ['const o = { get x() { return a + 1; }, set x(v) { a = v; } }; const n = o.x;', 'n', 'a + 1 → 4', ['3 → 3'], []],
  ['const o = { b: a }; delete o.b; const n = o.b;', 'n', 'o.b → undefined', ['delete o.b → true'], []],
  ["const o = {}; Object.defineProperty(o, 'd', { value: a + 2 }); const n = o.d;", 'n', 'a + 2 → 5', ['3 → 3'], []],
  ['const f = ({ k = 5 } = {}) => k; const n = f();', 'n', '5 → 5', [], ['k → undefined']],
  ['let best = 0; for (const each of [5, a, 1, 2, 4]) if (each > best) best = each; const n = best;', 'n', '5 → 5', [], ['for (const each of [5, a, 1, 2, 4])', 'each > best → false', 'each > best → true', 'for (const each of [5, a, 1, 2, 4]) → 5']],
  ['const x = await 1; const y = await a; const n = y + x;', 'n', 'y + x → 4', ['3 → 3', '1 → 1'], []],
  ['const p = Promise.resolve(a + 1); let t; await p.then((w) => { t = w; }); const n = t;', 'n', 'a + 1 → 4', ['3 → 3'], []],
  ['const g = async () => { throw a + 1; }; let t; try { await g(); } catch (e) { t = e; } const n = t;', 'n', 'a + 1 → 4', ['3 → 3'], ['await g() → 4']],
  ['const r = await Promise.all([a * 2, Promise.resolve(a + 1)]); const n = r;', 'n', 'await Promise.all([a * 2, Promise.resolve(a + 1)]) → [6, 4]', ['a + 1 → 4', 'a * 2 → 6', 'Promise.all([a * 2, Promise.resolve(a + 1)]) → Promise'], []],
  ["const m = new Map([['k', a]]); m.delete('k'); const n = m.get('k');", 'n', "m.get('k') → undefined", ["m.delete('k')"], []],
  ['const l = [1, 2, 3]; l.pop(); const n = l.length;', 'n', 'l.length → 2', ['l.pop()'], []],
  ['const l = [1, 2, 3]; l.length = 1; const n = l[1];', 'n', 'l[1] → undefined', ['l.length = 1'], []],
  ["const l = [1, 2, 3]; l[a] = 'x'; const n = l.length;", 'n', 'l.length → 4', ["l[a] = 'x'"], []],
  ["const r = {}; ['p', 'q'].forEach((x, i) => { r[x] = i; }); const n = r.q;", 'n', 'i → 1', [], []],
  ['function* g() { yield a; yield a + 2; } const n = [...g()];', 'n', '[...g()] → [3, 5]', ['3 → 3', 'a + 2 → 5'], []],
  ['const t = new Uint8Array(4); t[1] = a; const n = t.length;', 'n', 't.length → 4', ['new Uint8Array(4) → Uint8Array(4) [0, 0, 0, 0]'], []],
  ['const l = [a * 2, 9]; const t = new Int32Array(l); const n = t[0];', 'n', 'a * 2 → 6', ['3 → 3'], []],
  ['const l = [1, 2, 4]; let at = -1; for (let i = 0; i < l.length; i++) if (l[i] === a) { at = i; break; } const n = at;', 'n', '-1 → -1', [], ['i < l.length → false', 'l[i] === a → false']],
  ['const s = `${a} and ${a + 1}`; const n = s;', 'n', '`${a} and ${a + 1}` → "3 and 4"', ['3 → 3', 'a + 1 → 4'], []],
  ['const f = (x, y) => x - y; const g = f.bind(null, a); const n = g(1);', 'n', 'x - y → 2', ['3 → 3', '1 → 1'], []],
  ['const f = (x, y) => x - y; const n = f.apply(null, [a, 1]);', 'n', 'x - y → 2', ['3 → 3', '1 → 1'], []],
  ['class C { constructor(x) { this.x = x * 2; } } const n = new C(a).x;', 'n', 'x * 2 → 6', ['3 → 3'], []],
  ['let p = 10; if (a > 9) p = 5; const n = p * 2;', 'n', 'p * 2 → 20', ['10 → 10'], []],
  ["const l = new Array(1).fill(0); l[0] = a; const n = ['over', l];", 'n', "['over', l] → [\"over\", [3]]", ['new Array(1).fill(0) → [0]', '3 → 3'], []],
  ['const v = new DataView(new ArrayBuffer(8)); v.setUint8(0, a); v.setUint8(4, 9); const n = v.getUint8(4);', 'n', 'v.getUint8(4) → 9', ['9 → 9'], []],
  ["const m = new Map(); m.set('p', a); m.set('q', 9); const n = [...m.keys()].join();", 'n', '[...m.keys()].join() → "p,q"', ['[...m.keys()] → ["p", "q"]', '\'p\' → "p"', '\'q\' → "q"'], []],
  ['const t = []; function* g() { try { yield 1; yield 2; } finally { t.push(a + 1); } } for (const x of g()) if (x === 1) break; const n = t[0];', 'n', 'a + 1 → 4', ['3 → 3'], ['x === 1 → true']],
  ['let t = 1; for (const x of [1]) { try { if (a > 2) continue; } finally { a = 0; } t = 2; } const n = t;', 'n', '1 → 1', [], ['for (const x of [1])', 'a > 2 → true']],
  ['class B extends Array {} const n = B;', 'n', 'class B extends Array {} → class B', [], []],
  ['const has = (l, v) => { for (const x of l) if (x === v) return true; return false; }; const n = has([1, 2], a);', 'n', 'false → false', [], ['for (const x of l)', 'x === v → false']],
  ['let t = 0; switch (true) { case a > 5: t = 1; break; case a > 2: t = 2; break; } const n = t;', 'n', '2 → 2', [], ['a > 2 → true']],
  ['const l = [1, a].map((x) => x * 2); const n = l[1];', 'n', 'x * 2 → 6', ['3 → 3'], []],
  ['const n = [1, a, 5].find((x) => x > 2);', 'n', '3 → 3', [], []],
  ['const o = { a: 1 }; const n = o.nothing;', 'n', 'o.nothing → undefined', ['{ a: 1 } → {a: 1}'], []],
];
test('small questions have the answer that a reader would give', () => {
  for (const [body, code, root, values, because] of SMALL) {
    const { because: known, told } = askAbout(code, `export ${body.includes('await') ? 'async ' : ''}function run(a) {\n${body}\n}\nexport const never = () => 1;`, 'own.run(3);');
    assert.deepEqual([told(known.root), known.values.map(told), known.because.map(told)], [root, values, because], body);
    assert.match(told(known.call!), /^(own\.run\(3\)|f\(\)|o\.x|g\(\)|g\(1\)|f\.apply\(null, \[a, 1\]\)|new C\(a\)|a\)$|has\(\[1, 2\], a\)|\[1, a\]\.map|run\(\{|\['p', 'q'\]\.forEach)/);
  }
});

test('what somebody presses goes on from where the value was used, and nothing that was told of it before is lost', () => {
  const ask = (body: string) => askAbout('n', `export function run(a) {\n${body}\n}\nexport const never = () => 1;`, 'own.run(3);');
  const price = ask('let p = 10; if (a > 9) p = 5; const n = p * 2;');
  assert.deepEqual(price.go(price.because.values[0]).because.map(price.told), ['a > 9 → false']);
  // The index is no part of the number, but it said which one it is.
  const found = ask('const l = [5, 6]; let i = 0; if (a > 1) i = 1; const n = l[i] * 2;');
  const six = found.go(found.because.values[0]);
  assert.deepEqual([found.told(six.root), six.places.map(found.told)], ['6 → 6', ['[5, 6] → [5, 6]', '1 → 1']]);
  const none = ask('const f = (x, lane = 0) => lane; const n = f(a);');
  const lane = none.go(none.because.because[0]);
  assert.deepEqual([none.told(lane.root), lane.isLeftOut, none.told(lane.call!)], ['lane → undefined', true, 'f(a)']);
});

test('a function is told of at the line where it is written', () => {
  const { because, told, go } = askAbout('n', 'export function run(a) {\n  const n = twice(a);\n  return n;\n  function twice(x) { return x * 2; }\n}\nexport const never = () => 1;', 'own.run(3);');
  const [twice] = go(because.call!).places;
  assert.deepEqual([told(twice), twice.line], ['function twice(x) { return x * 2; } → twice()', 4]);
});

test('however often a built-in function has asked, what it was told is found', () => {
  const program = 'export function run(size) {\n  const list = Array.from({ length: size }, (_, i) => (i * 7919) % size);\n  return list.sort((a, b) => a - b);\n}\nexport const never = () => 1;';
  const { because } = askAbout('list.sort((a, b) => a - b)', program, 'own.run(4000);');
  assert.ok(because.values.length && because.values.some(({ alike }) => alike > 4000), JSON.stringify(because.values));
});

test('what was caught is from where it was thrown, and what is done about it is so because of that', () => {
  const program = `export function run(text) {
  let answer = 0;
  try {
    answer = check(text);
  } catch (error) {
    answer = error.message;
  }
  return answer;
}
function check(text) {
  if (text.length > 2) throw new Error(text + '!');
  return 1;
}
export const never = () => 1;`;
  const { because, told } = askAbout('answer', program, "own.run('long');");
  const lines = new Map(because.lines);
  assert.equal(lines.get(11), true, String([...lines]));
  assert.equal(lines.get(12), undefined);
  assert.match([because.root, ...because.values].map(told).join(), /long!/);
});

test('on real tests the value that is asked about is the same one that was worked out', () => {
  const random = mulberry32(11);
  const paths = site.trials.files.filter((path) => path.startsWith('src/') && site.trials.choicesFor(path).length);
  let compared = 0;
  for (let round = 0; round < 24; round++) {
    const path = paths[Math.floor(random() * paths.length)];
    const choice: Choice = { ...site.trials.choicesFor(path)[0], path };
    const steps = 400_000;
    const { record } = runTrial(pieces, choice, steps);
    if (!record) continue;
    const inquiry = createInquiry(pieces, choice, steps);
    for (let i = 0; i < 12; i++) {
      const moment = Math.floor(random() * (record.range.to + 1));
      const { here }: View = record.view(moment)!;
      const because = inquiry.why({ moment });
      if (!because) {
        // Only what comes with the language is from nowhere.
        assert.doesNotMatch(here.text, /^["\d-]/, `${path}:${here.line} ${here.code} → ${here.text}`);
        continue;
      }
      const reasons = [...because.through, ...because.values, ...because.places, ...because.because, ...(because.call ? [because.call] : [])];
      const words = inquiry.wordsOf([because.root.id]).get(because.root.id);
      // An object may have got something since then, and a long or a crooked number is shown in short.
      if (words === undefined || !/^(?:["\d-]|true|false|null|$)/.test(here.text) || /[…≈]/.test(words)) continue;
      compared++;
      assert.equal(words, here.text || 'undefined', `${path}:${here.line} ${here.code}, worked out in ${because.root.path}:${because.root.line}`);
      for (const each of reasons) {
        assert.ok(each.id <= because.asked, `${path}:${here.line} was made from something newer`);
        // Whoever presses it comes to the moment at which the run was there. What stands in the text is seen where it is put to use.
        if (each.moment === null || each === because.call || because.through.includes(each) || record.view(each.moment)?.here.line === each.line) continue;
        assert.ok(inquiry.why({ id: each.id })?.isWritten, `${path}:${each.line} ${each.code}`);
      }
    }
  }
  assert.ok(compared > 60, `${compared} values were compared`);
});
