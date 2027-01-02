/**
 * A test that runs beside its code: what is written there has to be what the program had at that moment. So programs are watched whose
 * values are tied to each other by sums, and at every moment the values that are said to belong together have to satisfy them. Then the real
 * thing: every test that a page of the site offers runs in the machine.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { bestOf } from '../../src/atlas/rehearse.ts';
import { createMachine } from '../../src/mirror/machine/builtins/all.ts';
import { createProgram } from '../../src/mirror/machine/program.ts';
import type { Value } from '../../src/mirror/machine/values.ts';
import { runTrial, valueAt } from '../../src/mirror/trial/trial.ts';
import { shown } from '../../src/mirror/trial/shown.ts';
import { agree } from '../support/engines.ts';
import { forAll, gen } from '../support/property.ts';
import { OWN, pieces, pieceWith, site } from '../support/trials.ts';

const watch = (code: string, call: string, steps = 1e6, before = 0) => runTrial(pieceWith(code, call), OWN, steps, before);

const TIED = `export function sum(n: number, before: number): number {
  const twice = n * 2;
  const both = twice + before;
  if (n > 0) for (const step of [1, 2]) {
    if (step <= n) sum(n - step, both);
  }
  const after = both - n;
  return after * 3;
}
export function* pairs(from: number) {
  let here = from;
  while (here > 0) {
    const square = here * here;
    yield square;
    here -= 1;
  }
}
export const never = () => 1;`;

test('at every moment the values beside the lines of a call are those of that call', () => {
  forAll(gen.record({ n: gen.int(0, 6), before: gen.int(-9, 9), from: gen.int(0, 4) }), ({ n, before, from }) => {
    const { outcome, record } = watch(TIED, `own.sum(${n}, ${before}); const one = own.pairs(${from}), other = own.pairs(${from + 2}); for (const a of one) { other.next(); } for (const b of other) {}`);
    assert.equal(outcome.state, 'passed', outcome.words);
    for (let moment = record!.range.from; moment <= record!.range.to; moment++) {
      const { lines, here, time, times } = record!.view(moment)!;
      assert.ok(time >= 1 && time <= times);
      const open = new Map(lines.filter(({ isOpen }) => isOpen).map(({ line, text }) => [line, Number(text)]));
      if (here.line > 9) {
        // The square is that of the number that the loop has now, unless it has just gone on.
        if (here.line === 13) assert.ok(!Number.isNaN(open.get(13)!));
        if (here.line === 14 && here.code === 'square') assert.equal(open.get(14), open.get(13));
        continue;
      }
      // The same lines belong to calls further out as well, which are still open and have other values.
      if (here.code === 'after * 3') assert.equal(open.get(8)! + 0, open.get(7)! * 3 + 0);
      if (here.line === 7 && here.code === 'both - n') assert.equal(open.get(7)! + 0, open.get(3)! - open.get(2)! / 2 + 0);
    }
  }, { runs: 60 });
});

test('going from one time to the next visits every time that a line runs, forwards and backwards', () => {
  forAll(gen.record({ n: gen.int(0, 7), line: gen.pick([2, 3, 7, 8]) }), ({ n, line }) => {
    const { record } = watch(TIED, `own.sum(${n}, 0);`);
    // So many calls there are: each calls the two smaller ones.
    const calls = (size: number): number => 1 + (size > 0 ? calls(size - 1) : 0) + (size > 1 ? calls(size - 2) : 0);
    const forwards: number[] = [];
    for (let at = record!.seek(-1, 1, line); at !== null; at = record!.seek(at, 1, line)) forwards.push(at);
    const backwards: number[] = [];
    for (let at = record!.seek(record!.range.to + 1, -1, line); at !== null; at = record!.seek(at, -1, line)) backwards.push(at);
    assert.equal(forwards.length, calls(n));
    assert.deepEqual(backwards.reverse(), forwards);
    forwards.forEach((at, i) => assert.deepEqual([record!.view(at)!.time, record!.view(at)!.times, record!.view(at)!.here.line], [i + 1, calls(n), line]));
  }, { runs: 40 });
});

test('what goes on later is what would have come without a pause, and lines that never ran are known', () => {
  const call = 'own.sum(6, 1); own.sum(3, 2);';
  const whole = watch(TIED, call).record!;
  forAll(gen.int(1, whole.range.to - 1), (before) => {
    const rest = watch(TIED, call, 1e6, before).record!;
    assert.deepEqual(rest.range, { from: before, to: whole.range.to });
    for (const moment of [before, Math.floor((before + whole.range.to) / 2), whole.range.to]) {
      const [{ here, time }, all] = [rest.view(moment)!, whole.view(moment)!];
      assert.deepEqual([here, time], [all.here, all.time]);
    }
    assert.deepEqual(rest.missed(), [10, 11, 12, 13, 14, 15]);
  }, { runs: 30 });
  assert.equal(watch(TIED, call, 2000).outcome.state, 'going');
  assert.equal(watch('export const sum = () => { for (;;); };', 'own.sum();').outcome.state, 'going');
  assert.deepEqual(watch(TIED, 'own.sum(1, 1); throw new Error("no");').outcome.words, 'Error: no');
});

test('each line has the room for everything that will stand beside it, and the ends of a run are known', () => {
  const record = watch(TIED, 'own.sum(5, 1 / 3); [...own.pairs(3)];').record!;
  const room = new Map(record.longest());
  const most = new Map<number, number>();
  for (let moment = 0; moment <= record.range.to; moment++) {
    const { lines, here, isFirst, isLast, isLastTime } = record.view(moment)!;
    for (const { line, text } of lines) if (text) most.set(line, Math.max(most.get(line) ?? 0, text.length));
    assert.deepEqual([isFirst, isLast, isLastTime], [record.seek(moment, -1), record.seek(moment, 1), record.seek(moment, 1, here.line)].map((to) => to === null));
  }
  assert.deepEqual([...room].sort(), [...most].sort());
  const opening = record.view(record.opening())!;
  assert.ok(opening.lines.filter(({ isOpen }) => isOpen).length > 3);
  // A function at work is shown before the constants of a file, however many there are.
  const constants = Array.from({ length: 30 }, (_, i) => `const list${i} = { first: [${i}, 'a'], second: 'b' };`).join('\n');
  const both = watch(`${constants}\nexport function add(a: number, b: number) {\n  const sum = a + b;\n  return sum;\n}`, 'own.add(1, 2);').record!;
  assert.ok(both.view(both.opening())!.here.line > 30);
});

test('a name in the code has the value that it had last', () => {
  const { record } = watch(TIED, 'own.sum(4, 10);');
  const row = TIED.split('\n')[2];
  const at = (name: string) => [row.indexOf(name), row.indexOf(name) + name.length] as const;
  const first = record!.seek(-1, 1, 3)!;
  assert.deepEqual(['both', 'twice', 'before'].map((name) => record!.valueOf(3, ...at(name), first)), ['18', '8', '10']);
  const last = record!.seek(record!.range.to + 1, -1, 3)!;
  assert.notEqual(record!.valueOf(3, ...at('before'), last), '10');
});

test('a value in a few words is short, asks nothing of the program, and if it is small it is the value itself', () => {
  const machine = createMachine(1e6);
  const made = (code: string): Value => createProgram(machine, { resolve: (name) => name, read: () => `export default ${code};` }).start(code).get(machine, 'default');
  const said: [string, string][] = [
    ['-0', '-0'], ['0.1 + 0.2', '≈0.3'], ['1e21', '1e+21'], ['12345678.9', '12345678.9'], ['Math.PI', '≈3.141593'], ['2 ** 60', '1152921504606847000'], ['7n', '7n'], ['"a\\nb"', '"a\\nb"'], ['[1, , 3]', '[1, , 3]'], ['[]', '[]'], ['({})', '{}'],
    ['[1, 2, 3, 4]', '(4) [1, 2, 3, 4]'], ['({ a: { b: { c: 1 } }, "x-y": [] })', '{a: {b: {…}}, "x-y": []}'], ['new Map([[1, "a"]])', 'Map(1) {1 → "a"}'], ['new Set([1, 2])', 'Set(2) {1, 2}'],
    ['new (class Cat { age = 7; })', 'Cat {age: 7}'], ['[new (class Cat { age = 7; })]', '[Cat]'], ['class Dog {}', 'class Dog'], ['[(x) => x + 1]', '[(x) => x + 1]'], ['Math.max', 'max()'],
    ['new TypeError("no")', 'TypeError: no'], ['/a+/g', '/a+/g'], ['Float32Array.of(1, 2)', 'Float32Array(2) [1, 2]'], ['Symbol("s")', 'Symbol(s)'], ['10n ** 60n', '100000000000…000000n (61 digits)'],
    ['({ get a() { throw 1; } })', '{a: …}'], ['new Proxy({ a: 1 }, { get() { throw 1; }, ownKeys() { throw 1; } })', 'Proxy'],
    ...['[1]', 'function () {}', 'class {}'].map((target): [string, string] => [`new Proxy(${target}, new Proxy({}, { get() { throw 1; } }))`, 'Proxy']),
    ['(() => { const { proxy, revoke } = Proxy.revocable([1], {}); revoke(); return [proxy]; })()', '[Proxy]'],
    ['new (class { static get name() { throw 1; } a = 1; })', '{a: 1}'], ['Object.create(new Proxy({}, { getOwnPropertyDescriptor() { throw 1; } }))', '{}'],
  ];
  for (const [code, words] of said) assert.equal(shown(made(code)), words, code);

  const part = gen.pick(['1', '-2.5', 'true', 'null', '"a b"', '"it\'s"', '[]', '[1, 2]', '{}', '{ a: 1 }', '"a text that goes on and on and will not fit in any line"', '[1, 2, 3, 4, 5, 6, 7, 8, 9]']);
  forAll(gen.array(part, 0, 7), (parts) => {
    for (const code of [`[${parts.join(', ')}]`, `({ ${parts.map((each, i) => `p${i}: ${each}`).join(', ')} })`]) {
      const words = shown(made(code));
      assert.ok(words.length <= 64, words);
      if (!words.includes('…')) assert.deepEqual(new Function(`return (${words.replace(/\(\d+\) /g, '')})`)(), new Function(`return ${code}`)());
    }
  }, { runs: 300 });
});

test('what was cut short beside a line can be told in full, as it was at that moment', () => {
  const code = `export function grow(n: number) {
  const row: number[] = [];
  for (let i = 0; i < n; i++) row.push(i);
  const all = { row, deep: [[[1n << 300n]]], text: 'a'.repeat(200), third: [1 / 3] };
  row.length = 1;
  return all;
}`;
  const own = pieceWith(code, 'own.grow(40)');
  const { record } = runTrial(own, OWN, 1e6);
  const at = record!.seek(record!.seek(-1, 1, 4)! - 1, 1, 4)!;
  const { here } = record!.view(at)!;
  assert.match(here.text, /^\{row: \(40\).*…\}$/);
  const whole = valueAt(own, OWN, 1e6, at);
  assert.equal(whole, `{row: (40) [${Array.from({ length: 40 }, (_, i) => i).join(', ')}], deep: [[[${1n << 300n}n]]], text: "${'a'.repeat(200)}", third: [${1 / 3}]}`);
  assert.match(valueAt(own, OWN, 1e6, record!.range.to), /^\{row: \[0\]/);
});

test('memory that was given away can be looked at like anything else', () => {
  const { outcome, record } = watch('export function send() {\n  const bytes = new Uint8Array([1, 2]);\n  bytes.buffer.transfer();\n  return bytes;\n}', 'own.send();');
  assert.equal(outcome.state, 'passed', outcome.words);
  assert.equal(record!.view(record!.range.to)!.here.text, 'Uint8Array(0) []');
});

test('of several tests the one that comes to most of a file is the best, and one that fails never', () => {
  const own = pieceWith(TIED, 'own.sum(1, 1)');
  const { needs } = own.get('own.test.ts')!;
  own.set('own.test.ts', { needs, text: `import test from 'node:test'; import * as own from './own.ts';
    test('fails', () => { own.sum(3, 1); [...own.pairs(2)]; own.never(); throw new Error('no'); }); test('little', () => { own.never(); });
    test('much', () => { own.sum(3, 1); }); test('all', () => { own.sum(3, 1); [...own.pairs(2)]; own.never(); }); test('as much', () => { own.sum(3, 1); [...own.pairs(2)]; own.never(); });` });
  const best = (...names: string[]) => bestOf(own, 'own.ts', names.map((name) => ({ test: 'own.test.ts', name })))?.name;
  assert.equal(best('fails', 'little', 'much', 'all', 'as much'), 'all');
  assert.equal(best('little', 'much'), 'much');
  assert.equal(best('fails'), undefined);
});

test('a program may write another one, as text or as bytes, and runs it', () => {
  agree(`
    log(new Function('a', 'b = 2', 'return a + b')(1), Function('return [...arguments]')(1, 2), new Function().name);
    try { new Function('return ('); } catch (error) { log(error.name); }
    const add = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0, 1, 7, 1, 96, 2, 127, 127, 1, 127, 3, 2, 1, 0, 7, 7, 1, 3, 97, 100, 100, 0, 0, 10, 9, 1, 7, 0, 32, 0, 32, 1, 106, 11);
    const { exports } = new WebAssembly.Instance(new WebAssembly.Module(add));
    log(exports.add(2, '40'), exports.add(2 ** 31 - 1, 1), exports.add(-1), exports.add.length, Object.keys(exports));
    try { new WebAssembly.Module(add.subarray(1)); } catch (error) { log(error instanceof Error); }`);
});

test('a module can be fetched while the program runs, once for all who ask', () => {
  const machine = createMachine(1e5);
  const lines: string[] = [];
  machine.globals.put('log', machine.native('log', 1, (_, __, args) => void lines.push(args.map((each) => shown(each)).join(' '))));
  const texts: Record<string, string> = {
    main: 'log("main"); const [a, b] = await Promise.all([import("other"), import("oth" + "er")]); log(a === b, a.count, a.default); a.grow(); log(b.count); await import("broken").catch((error) => log(error.message));',
    other: 'log("other"); export let count = 1; export const grow = () => { count += 1; }; export default "whole";',
    broken: 'throw new Error("it broke");',
  };
  createProgram(machine, { resolve: (name) => name, read: (path) => texts[path] }).start('main');
  assert.deepEqual(lines, ['"main"', '"other"', 'true 1 "whole"', '2', '"it broke"']);
});

test('every test that a page offers first runs in the machine, and nothing in it fails', (t) => {
  const offered = new Map<string, { test: string; name: string; path: string }>();
  let pages = 0;
  for (const path of site.own.files.keys()) {
    const [first] = site.trials.choicesFor(path);
    if (!first) continue;
    pages += 1;
    offered.set(`${first.test} ${first.name}`, { ...first, path });
  }
  let [moments, passed] = [0, 0];
  for (const choice of offered.values()) {
    const { outcome, record } = runTrial(pieces, choice, 300_000);
    assert.notEqual(outcome.state, 'failed', `${choice.test}, ${choice.name}: ${outcome.words}`);
    passed += Number(outcome.state === 'passed');
    moments += record ? record.range.to + 1 : 0;
  }
  t.diagnostic(`${pages} pages offer ${offered.size} tests, ${passed} of which end within 300,000 steps; ${moments} values were written down`);
  assert.ok(pages > 200 && offered.size > 60 && passed > 15 && moments > 1e5);
});
