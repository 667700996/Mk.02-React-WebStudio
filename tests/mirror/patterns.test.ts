/**
 * Patterns inside the machine. A program that uses them is run twice, here and by the host, and both have to tell the same story: what each
 * method gives back, where `lastIndex` stands afterwards, and in which order an object that only behaves like a pattern is asked for its
 * parts. Where the host does not know something yet, what the standard says stands written out.
 */

import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import test from 'node:test';
import { createMachine } from '../../src/mirror/machine/builtins/all.ts';
import { typeOf } from '../../src/mirror/machine/convert.ts';
import { OutOfSteps } from '../../src/mirror/machine/frame.ts';
import { createProgram } from '../../src/mirror/machine/program.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

setFlagsFromString('--js-regexp-duplicate-named-groups');

const shown = (value: unknown, type: string) => {
  if (type === 'function' || (type === 'object' && value)) return type;
  return type === 'string' ? JSON.stringify(value) : String(value);
};

function inMachine(text: string): string[] {
  const machine = createMachine(3_000_000);
  const lines: string[] = [];
  const log = machine.native('log', 0, (_, __, args) => void lines.push(args.map((value) => shown(value, typeOf(value))).join(' ')));
  machine.globals.put('log', log);
  createProgram(machine, { resolve: (name) => name, read: () => text }).start('main');
  return lines;
}
function inHost(text: string): string[] {
  const lines: string[] = [];
  const log = (...args: unknown[]) => void lines.push(args.map((value) => shown(value, typeof value)).join(' '));
  new Function('log', `'use strict'; ${text}`)(log);
  return lines;
}

/** Written in the language of both. `tell` goes through an object with everything that it holds, and `attempt` tells of what is thrown. */
const TOOLS = `
const tell = (value, depth = '') => {
  if (value === null || typeof value !== 'object') return log(depth, value);
  log(depth, Array.isArray(value) ? 'list' : 'object', Object.getPrototypeOf(value) === null);
  for (const key of Object.keys(value)) { log(depth, key); tell(value[key], depth + '  '); }
};
const attempt = (run) => { try { tell(run()); } catch (error) { log('thrown', error.name); } };
const viaSymbol = (pattern, name, ...args) => RegExp.prototype[Symbol[name]].call(pattern, ...args);
const all = (walk) => { const found = []; for (const each of walk) found.push(each); return found; };
`;
const agree = (text: string) => assert.deepEqual(inMachine(TOOLS + text), inHost(TOOLS + text), text);

const PATTERNS = ['a', 'a*', 'a*?', '(a)|b', '(a)(b)?', '(?<x>a)(?<y>b)?', '(?<x>a)|(?<x>b)', '', '$', '^', '\\\\b', '(?=(a))', '(?<=a)',
  '(?:)|b', '[ab]c?', '(.)(.)', '.', ', *', '😀'];
const TEXTS = ['', 'a', 'ab', 'aab', 'aaba', 'cab abc', 'a, b,  c', '😀a😀', 'xyz', 'b😀', 'a\\nb'];
const TEMPLATES = ['-', '', '$&', '[$1]', '$2$1', '$$', '$0', '$01$10', '$11', '$<x>', '$<y', '$<z>', "$`|$'", '$', '$a$', '$00$&', '$3'];

const program: Gen<string> = (random) => {
  const quoted = (value: string) => `'${value.replaceAll("'", "\\'")}'`;
  const flags = gen.pick(['', '', 'g', 'g', 'y', 'gy', 'u', 'gu', 'i', 'dg', 'd', 'gv', 'm', 's'])(random);
  // V8 forgets in a few places that v means whole characters as u does.
  const texts = flags.includes('v') ? TEXTS.filter((each) => !each.includes('😀')) : TEXTS;
  const text = () => quoted(gen.pick(texts)(random));
  const steps = gen.array((next) => {
    const template = () => quoted(gen.pick(TEMPLATES)(next));
    const limit = gen.pick(['', '', ', 0', ', 1', ', 2', ', -1', ', "3"', ', undefined'])(next);
    const way = gen.pick([
      () => `viaSymbol(p, 'match', ${text()})`, () => `all(viaSymbol(p, 'matchAll', ${text()}))`, () => `viaSymbol(p, 'search', ${text()})`,
      () => `viaSymbol(p, 'split', ${text()}${limit})`, () => `viaSymbol(p, 'split', ${text()}${limit})`,
      () => `viaSymbol(p, 'replace', ${text()}, ${template()})`, () => `viaSymbol(p, 'replace', ${text()}, ${template()})`,
      () => `viaSymbol(p, 'replace', ${text()}, (...args) => { tell(args); return args.length; })`,
      () => `p.exec(${text()})`, () => `p.test(${text()})`,
      () => `p.lastIndex = ${gen.pick(['0', '1', '2', '9', '-1', '"1"', 'NaN'])(next)}`,
    ])(next);
    return `attempt(() => ${way()}); log(p.lastIndex);`;
  }, 3, 8)(random);
  // Now and then something about the pattern is not as it was made, which must change the way that is taken but not the result.
  const change = gen.pick([
    '', '', '', '', 'p.extra = 1;', 'p.exec = () => null;', 'p.exec = () => 5;', 'p.exec = undefined;',
    'Object.freeze(p);', 'p.constructor = undefined;',
    'p.exec = function (text) { log("exec", this.lastIndex); return RegExp.prototype.exec.call(this, text); };',
    'p.constructor = { [Symbol.species]: function (from, flags) { log(flags); return new RegExp(from, flags); } };',
  ])(random);
  const own = '(class extends RegExp { exec(text) { log("own", this.lastIndex); return super.exec(text); } })';
  const maker = random() < 0.2 ? own : 'RegExp';
  return `const p = new ${maker}(${quoted(gen.pick(PATTERNS)(random))}, '${flags}');\n${change}\n${steps.join('\n')}`;
};

test('random programs with patterns do in the machine what they do in the host', () => {
  forAll(program, agree, { runs: 600 });
});

test('the corners of the standard are as in the host', () => {
  const programs = [
    // What a pattern tells of itself.
    `const ways = [['/', ''], ['[/]/', 'g'], ['\\\\/', 'dgimsuy'], ['\\n', ''], ['\\\\\\n', ''], ['', 'v'], ['[\\\\]/]/', ''],
      ['\\u{2028}', '']];
    for (const [source, flags] of ways) {
      const p = new RegExp(source, flags);
      log(p.source, p.flags, String(p), p.hasIndices, p.global, p.ignoreCase, p.multiline, p.dotAll, p.unicode, p.unicodeSets, p.sticky);
    }`,
    `const p = /a/g; log(RegExp(p) === p, new RegExp(p) === p, RegExp(p, 'i').flags, new RegExp(p).flags,
      RegExp().source, RegExp(undefined, undefined).flags, RegExp(null).source, RegExp(5).source);`,
    `const like = { [Symbol.match]: true, source: 'b', flags: 'y', constructor: RegExp };
      log(RegExp(like) === like, new RegExp(like).flags, new RegExp(like, 'g').source);`,
    `const p = /a/; p[Symbol.match] = false; log(RegExp(p) === p, RegExp(p).source);`,
    `const names = ['source', 'flags', 'global', 'unicode', 'exec', 'test', 'toString', 'constructor'];
    for (const name of [...names, Symbol.match, Symbol.matchAll, Symbol.replace, Symbol.search, Symbol.split]) {
      const { value, get, enumerable, configurable, writable } = Object.getOwnPropertyDescriptor(RegExp.prototype, name);
      log((value ?? get).name, (value ?? get).length, enumerable, configurable, writable);
    }
    const { value, enumerable, configurable, writable } = Object.getOwnPropertyDescriptor(/a/g, 'lastIndex');
    log(value, enumerable, configurable, writable, Object.keys(/a/).length, Object.prototype.toString.call(/a/));
    log(RegExp.length, RegExp.name, RegExp[Symbol.species] === RegExp);`,
    `log(RegExp.prototype.source, RegExp.prototype.flags, RegExp.prototype.global, String(RegExp.prototype));
    const get = (name) => Object.getOwnPropertyDescriptor(RegExp.prototype, name).get;
    attempt(() => get('source').call({})); attempt(() => get('global').call({}));
    attempt(() => get('flags').call({ global: 1, sticky: 'x' })); attempt(() => get('flags').call(1));
    attempt(() => RegExp.prototype.exec.call({}, 'a')); attempt(() => RegExp.prototype.test.call({ exec: () => ({}) }, 'a'));
    attempt(() => RegExp.prototype.toString.call({ source: 1, flags: 2 }));`,
    `const wrong = [['(', ''], ['a', 'gg'], ['a', 'uv'], ['\\\\8', 'u'], ['[b-a]', '']];
    for (const [source, flags] of wrong) attempt(() => new RegExp(source, flags));`,
    `const p = /(?<year>\\d+)-(?<month>\\d+)?/dg; tell(p.exec('on 2024-05 or 1999-')); tell(p.exec('on 2024-05 or 1999-'));
    log(p.lastIndex); tell(p.exec('on 2024-05 or 1999-')); log(p.lastIndex);`,
    // In which order an object that is no pattern is asked. V8 looks for `global` where the standard now says `flags`, so both are there.
    `const asked = (name, value) => ({ get [name]() { log('get', name); return value; } });
    const parts = (results) => Object.defineProperties({}, {
      flags: { value: 'gu' }, global: { value: true }, unicode: { value: true },
      ...Object.getOwnPropertyDescriptors(asked('exec', function (text) { log('exec', text); return results.shift() ?? null; })),
      lastIndex: { get() { log('get lastIndex'); return 3; }, set(value) { log('set lastIndex', value); } },
      constructor: { get() { log('get constructor'); return undefined; } },
    });
    const result = (found, index, ...groups) => Object.defineProperties({}, {
      ...Object.getOwnPropertyDescriptors(asked('length', groups.length + 1)),
      ...Object.getOwnPropertyDescriptors(asked('index', index)),
      0: { value: found }, 1: { get() { log('get 1'); return groups[0]; } },
      groups: { get() { log('get groups'); return { name: 7 }; } },
    });
    attempt(() => viaSymbol(parts([result('b', 1, 'x'), result('', 2), result('zz', 0, null), result('cd', 9)]),
      'replace', 'abcd', '<$1$<name>>'));
    attempt(() => viaSymbol(parts([result('b', 1, 'x'), result('', 2)]), 'replace', 'abcd', (...args) => { tell(args); return 'R'; }));
    attempt(() => viaSymbol(parts([{ get 0() { log('get 0'); return 'b'; } }, { 0: '' }]), 'match', 'abcd'));
    attempt(() => viaSymbol(parts([result('b', 5)]), 'search', 'abcd'));
    attempt(() => viaSymbol(parts([]), 'split', { toString() { log('text'); return 'ab'; } }, { valueOf() { log('limit'); return 5; } }));`,
    `class Splitter extends RegExp {
      static get [Symbol.species]() {
        log('species');
        return function (from, flags) {
          log(from.source, flags);
          const exec = function () {
            log('at', this.lastIndex);
            if (this.lastIndex !== 2) return null;
            this.lastIndex = 9;
            return ['x', 'group'];
          };
          return { lastIndex: 0, exec };
        };
      }
    }
    attempt(() => viaSymbol(new Splitter('b', 'i'), 'split', 'abcde')); attempt(() => viaSymbol(new Splitter('b', 'i'), 'split', ''));`,
    // A change to what stands behind all patterns is seen by those that were there before.
    `const p = /a/g; const { exec } = RegExp.prototype;
    RegExp.prototype.exec = function (text) { log('changed'); return exec.call(this, text); };
    attempt(() => viaSymbol(p, 'replace', 'banana', '-')); attempt(() => viaSymbol(p, 'split', 'banana')); log(p.test('a'));
    RegExp.prototype.exec = exec; attempt(() => viaSymbol(p, 'split', 'banana'));`,
    `for (const p of [/a*/gu, /a*?/gu, /(?:)/gu, /a*/g]) {
      for (const name of ['match', 'replace', 'split']) attempt(() => viaSymbol(p, name, '😀a😀b', '-'));
      attempt(() => all(viaSymbol(p, 'matchAll', '😀a😀b')));
    }`,
    `for (let i = 0; i < 3; i++) { const p = /b/g; log(p.test('ab'), p.lastIndex); }`,
    `const p = /a/y; p.lastIndex = { valueOf() { log('asked'); return 1; } }; log(p.test('ba'), p.lastIndex); const q = /a/;
    q.lastIndex = { valueOf() { log('asked too'); return 1; } }; log(q.test('ba'), typeof q.lastIndex);`,
    `attempt(() => 'x-y_z'.split(/[-_]/)); attempt(() => 'aXbX'.replaceAll(/x/gi, (found, at) => found + at));
    attempt(() => 'abc'.match('b').index); attempt(() => 'abc'.search(/c/));
    attempt(() => 'a1b2'.replace(/(?<letter>[a-z])(\\d)/g, '$2$<letter>')); attempt(() => all('a1b2'.matchAll(/\\d/g)).length);`,
  ];
  for (const text of programs) agree(text);
});

/** What the machine writes for one expression. */
const told = (expression: string) => JSON.parse(JSON.parse(inMachine(`log(JSON.stringify(${expression}));`)[0])) as unknown;

test('the flags are asked for under that name and not one by one', () => {
  const text = `const results = [['b'], null];
    const like = { get flags() { log('flags'); return 'g'; }, get global() { log('global'); return false; },
      exec() { return results.shift(); } };
    log(viaSymbol(like, 'replace', 'abc', '-'));`;
  assert.deepEqual(inMachine(TOOLS + text), ['"flags"', '"-bc"']);
});

test('a text that was escaped is a pattern for itself', () => {
  const cases = ['foo', '1st', '_a', 'a-b', '(a|b)*', '\t\n\v\f\r', ' \u{a0}\u{2028}\u{feff}', '\u{d83d}x', '😀', 'x/y', '', 'é', "',`~"];
  assert.deepEqual(told(`${JSON.stringify(cases)}.map(RegExp.escape)`), [
    '\\x66oo', '\\x31st', '_a', '\\x61\\x2db', '\\(a\\|b\\)\\*', '\\t\\n\\v\\f\\r', '\\x20\\xa0\\u2028\\ufeff', '\\ud83dx', '😀',
    '\\x78\\/y', '', 'é', '\\x27\\x2c\\x60\\x7e',
  ]);
  const sign = gen.pick([...'aZ09_-^$.*+?()[]{}|/\\,=<>&!%:;@~\'`"# \n\t', '\u{2028}', 'é', '😀', '\u{de00}']);
  forAll(gen.array((random) => gen.array(sign, 0, 5)(random).join(''), 20, 20), (texts) => {
    const written = told(`${JSON.stringify(texts)}.map(RegExp.escape)`) as string[];
    written.forEach((source, i) => {
      for (const flags of ['', 'u', 'v']) assert.equal(new RegExp(`^(?:${source})$`, flags).test(texts[i]), true, source);
      for (const other of texts) if (other !== texts[i]) assert.equal(new RegExp(`^${source}$`, 'u').test(other), false, source);
    });
  }, { runs: 40 });
  assert.deepEqual(inMachine('try { RegExp.escape(5); } catch (error) { log(error.name); }'), ['"TypeError"']);
});

test('a search that never ends stops the program, and nothing in it can hold that up', () => {
  assert.throws(() => inMachine("try { /^(a*)*\\1$/.test('a'.repeat(50) + 'b'); } catch { log('caught'); }"), OutOfSteps);
  assert.deepEqual(inMachine("log(/^(a+)+$/.test('a'.repeat(5000) + 'b'));"), ['false']);
});
