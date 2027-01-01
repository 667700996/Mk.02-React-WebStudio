/**
 * The engine for patterns is held against that of V8. Random patterns run over random texts, and both have to find the same place, the same
 * groups and the same mistakes. Every search is done three times: with notes from the first step, without any, and as it is usually done.
 * After that come the corners that chance seldom finds, all patterns of this repository on its own lines, and the searches that never end
 * elsewhere, whose length is counted in steps.
 */

import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import test from 'node:test';
import { compilePattern, PatternError, TooManySteps, type Pattern } from '../../src/mirror/pattern/pattern.ts';
import { parse } from '../../src/mirror/language/parse.ts';
import { eachChild, type Node } from '../../src/mirror/language/syntax.ts';
import { forAll, gen, type Gen, type Random } from '../support/property.ts';
import { repository } from './judge.ts';

// Both are part of the language since 2025, and Node 22 has them behind a switch.
setFlagsFromString('--js-regexp-modifiers');
setFlagsFromString('--js-regexp-duplicate-named-groups');

/** Without g or y a search begins at the front, whatever lastIndex says. */
const beginning = (flags: string, at: number) => (/[gy]/.test(flags) ? at : 0);

/** What a search came to, as far as a program can see it. */
type Found = {
  index: number;
  captures: (string | undefined)[];
  places: unknown;
  groups: Record<string, string | undefined> | null;
  next: number;
} | null;

function theirs(pattern: RegExp, text: string, at: number): Found {
  pattern.lastIndex = at;
  const found = pattern.exec(text);
  if (!found) return null;
  const places = pattern.hasIndices ? [...found.indices!].map((each) => each && [...each]) : null;
  return { index: found.index, captures: [...found], places, groups: found.groups ? { ...found.groups } : null, next: pattern.lastIndex };
}

function ours(pattern: Pattern, text: string, at: number): Found {
  const found = pattern.match(text, beginning(pattern.flags, at));
  if (!found) return null;
  const places = pattern.flags.includes('d')
    ? found.captures.map((each, i) => (each === undefined ? undefined : [...found.places.subarray(2 * i, 2 * i + 2)])) : null;
  const named = [...pattern.names].map(([name, groups]) => [name, groups.map((i) => found.captures[i]).find((each) => each !== undefined)]);
  const groups = named.length ? Object.fromEntries(named) : null;
  return { index: found.index, captures: found.captures, places, groups, next: beginning(pattern.flags, 1) ? found.end : at };
}

function attempt<Result>(run: () => Result): Result | null {
  try {
    return run();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return null;
  }
}

/** More steps than a short text may cost, and few enough that V8 takes no longer than a moment for the same. */
const MANY = 200_000;

/** Runs one pattern on both sides. Says whether it makes sense at all. */
function compare(source: string, flags: string, searches: readonly (readonly [text: string, at: number])[]): boolean {
  const rule = attempt(() => new RegExp(source, flags));
  const ways = [Infinity, 0, undefined].map((patience) => attempt(() => compilePattern(source, flags, { patience, budget: MANY })));
  const [plain, ...others] = ways;
  const title = `/${source}/${flags}`;
  assert.equal(plain === null, rule === null, `${title} is ${rule ? 'refused' : 'accepted'}`);
  if (!rule) return false;
  for (const [text, at] of searches) {
    // V8 works as the matcher does without notes. Where that takes too long for the one it does for the other.
    if (!isQuick(plain!, text, at)) {
      if (!/\\[12k]/.test(source)) for (const pattern of others) pattern!.match(text, beginning(flags, at));
      continue;
    }
    const expected = theirs(rule, text, at);
    // V8 finds empty matches between the halves of a character, although with u and v there is no such place.
    if (expected && /[uv]/.test(flags) && /^[\u{10000}-\u{10ffff}]$/u.test(text.slice(expected.index - 1, expected.index + 1))) continue;
    for (const pattern of ways) assert.deepEqual(ours(pattern!, text, at), expected, `${title} on ${JSON.stringify(text)} from ${at}`);
  }
  return true;
}

function isQuick(pattern: Pattern, text: string, at: number): boolean {
  try {
    pattern.match(text, beginning(pattern.flags, at));
    return true;
  } catch (error) {
    if (!(error instanceof TooManySteps)) throw error;
    return false;
  }
}

const [HIGH, LOW] = ['\u{d83d}', '\u{de00}'];
const LETTERS = ['a', 'b', 'c', 'A', 'B', '1', '_', ' ', '\n', 'ſ', 's', 'K', 'k', 'ß', 'ẞ', 'σ', 'ς', '😀', HIGH, LOW];
/** Mostly the first few, so that something is found. */
const sign: Gen<string> = (random) => (random() < 0.7 ? LETTERS[Math.floor(random() * 3)] : gen.pick(LETTERS)(random));
const written = (one: string) => (one === '\n' ? '\\n' : one);
const FLAGS = gen.pick(['', '', 'i', 'g', 'y', 'm', 's', 'd', 'u', 'v', 'iu', 'iv', 'gu', 'yu', 'gimsu', 'dgiv', 'dims']);

/** A pattern with everything in it that the language has. `flags` only decides which of it makes sense. */
function patternOf(random: Random, flags: string): string {
  const [isStrict, isBlind] = [/[uv]/.test(flags), flags.includes('i')];
  const choose = (...ways: (() => string)[]) => ways[Math.floor(random() * ways.length)]();
  const several = (least: number, most: number, one: () => string) => gen.array(one, least, most)(random);
  const letter = () => written(sign(random));
  const properties = isStrict ? ['\\p{Lu}', '\\P{Lu}', '\\p{Script=Greek}'] : [];
  const escape = () => gen.pick(['\\d', '\\D', '\\w', '\\W', '\\s', '\\S', ...properties])(random);

  const member = () => choose(letter, letter, letter, escape, () => `${letter()}-${letter()}`, () => 'a-c');
  const texts = () => `\\q{${several(0, 2, () => several(0, 2, letter).join('')).join('|')}}`;
  /** Where capitals do not matter nothing is taken from a class and no texts are in it, for V8 loses the capitals then. See below. */
  function simple(): string {
    const isTurned = random() < 0.3 ? '^' : '';
    if (!flags.includes('v') || random() < 0.3) return `[${isTurned}${several(0, 3, member).join('')}]`;
    const nested = () => choose(letter, letter, escape, simple, isTurned || isBlind ? letter : texts);
    return `[${isTurned}${several(1, 3, nested).join(gen.pick(isBlind ? [''] : ['', '--', '&&'])(random))}]`;
  }

  let names = 0;
  const count = () => gen.pick(['*', '+', '?', '{2}', '{1,2}', '{0,1}', '{2,}', '{0}', '{0,3}'])(random);
  function choice(depth: number): string {
    const inner = () => choice(depth + 1);
    const group = () => choose(
      () => `(${inner()})`, () => `(${inner()})`, () => `(?:${inner()})`, () => `(?<n${++names}>${inner()})`,
      () => {
        const name = `n${++names}`;
        return `(?:(?<${name}>${inner()})|(?<${name}>${inner()}))`;
      },
      () => gen.pick(['\\1', '\\1', '\\2', `\\k<n${gen.int(1, Math.max(1, names))(random)}>`])(random),
    );
    const place = () => choose(
      () => '^', () => '$', () => '\\b', () => '\\B',
      () => `(?=${inner()})`, () => `(?!${inner()})`, () => `(?<=${inner()})`, () => `(?<!${inner()})`,
    );
    const part = () => {
      if (depth < 3 && random() < 0.15) return place();
      const one = depth < 3 && random() < 0.4 ? group() : choose(letter, letter, letter, letter, () => '.', escape, simple);
      return one + (random() < 0.4 ? count() + (random() < 0.3 ? '?' : '') : '');
    };
    return several(1, random() < 0.3 ? 3 : 1, () => several(depth ? 0 : 1, 3, part).join('')).join('|');
  }
  return choice(0);
}

const search = (random: Random) => [gen.array(sign, 0, 9)(random).join(''), random() < 0.7 ? 0 : gen.int(0, 9)(random)] as const;
const task = (random: Random) => {
  const flags = FLAGS(random);
  return { flags, source: patternOf(random, flags), searches: gen.array(search, 6, 6)(random) };
};

test('random patterns find in random texts what V8 finds', (t) => {
  let [count, good, found] = [0, 0, 0];
  forAll(task, ({ source, flags, searches }) => {
    count++;
    if (!compare(source, flags, searches)) return;
    good++;
    found += searches.filter(([text]) => new RegExp(source, flags).test(text)).length;
  }, { runs: 500 });
  t.diagnostic(`${good} of ${count} patterns make sense, and ${found} searches found something`);
  assert.ok(good > count / 2 && found > good);
});

const PARTS = [
  'a', 'b', '(', ')', '[', ']', '{', '}', '*', '+', '?', '|', '^', '$', '\\', '.', '-', ',', '1', '2', '0', '8', '<', '>', '=', '!', ':',
  'x', 'u', 'c', 'k',
  'q', 'p', 'd', '&', '_', '#', '/', '(?', '(?<', '(?<a>', '(?<b>', '(?:', '(?=', '(?!', '(?<=', '\\k<a>', '\\u{', '{1,2}', '{2', '\\x4',
  '\\u004', '\\cA', '\\c', '\\p{L}',
  '\\q{', '[^', '--', '&&', '\\w', '\\1', '\\2', '\\0', '😀', HIGH, '\\u{d83d}', '\\u{1F600}',
];
test('any row of signs is a pattern for both or for none, and means the same', (t) => {
  let [count, good] = [0, 0];
  const row: Gen<string> = (random) => gen.array(gen.pick(PARTS), 1, 7)(random).join('');
  const rows = gen.record({ flags: gen.pick(['', '', 'u', 'v', 'i']), sources: gen.array(row, 20, 20), text: row });
  forAll(rows, ({ flags, sources, text }) => {
    for (const source of sources) {
      count++;
      if (compare(source, flags, [[text, 0], [source, 0], ['aab{1,2}u{a}', 0]])) good++;
    }
  }, { runs: 250 });
  t.diagnostic(`${good} of ${count} rows make sense`);
  assert.ok(good > count / 8);
});

test('what a class holds under v follows from its parts', () => {
  /** Whether V8 finds a letter in something that has no sets to take apart. */
  const isIn = (part: string, flags: string, one: string) => new RegExp(`^(?:${part})$`, flags).test(one);
  type Class = { source: string; holds: (one: string) => boolean };
  const SINGLE = ['a', 'b', 'A', 's', 'ſ', 'K', 'ß', '1', '\\w', '\\W', '\\d', '\\p{Lu}', '\\P{Lu}', '\\q{a|K|\\n}', '\\q{ς}', '😀'];
  const classOf = (random: Random, flags: string, depth = 0): Class => {
    if (depth > 2 || random() < 0.5) {
      const source = gen.pick(SINGLE)(random);
      const plain = source.replace(/^\\q\{(.*)\}$/, '$1');
      return { source, holds: (one) => isIn(plain, flags, one) };
    }
    const sign = gen.pick(['', '--', '&&'])(random);
    const parts = gen.array((inner) => classOf(inner, flags, depth + 1), 1, 3)(random);
    const isTurned = random() < 0.3;
    const join = (was: boolean, is: boolean) => (sign === '--' ? was && !is : sign === '&&' ? was && is : was || is);
    const holds = (one: string) => parts.map((part) => part.holds(one)).reduce(join);
    return { source: `[${isTurned ? '^' : ''}${parts.map((part) => part.source).join(sign)}]`, holds: (one) => holds(one) !== isTurned };
  };
  forAll((random) => {
    const flags = gen.pick(['v', 'iv'])(random);
    return { flags, ...classOf(random, flags) };
  }, ({ flags, source, holds }) => {
    const pattern = compilePattern(`^[${source}]$`, flags);
    for (const one of LETTERS) assert.equal(pattern.match(one) !== null, holds(one), `${source} with ${flags} and ${JSON.stringify(one)}`);
  }, { runs: 400 });
});

test('a group that changes the flags means what is written out without it', () => {
  type Modes = { i: boolean; m: boolean; s: boolean };
  /** The same pattern twice: with such groups, and with every letter and sign written as what it stands for. */
  const both = (random: Random, modes: Modes, flags: string, depth = 0): [string, string] => {
    const part = (): [string, string] => {
      if (depth < 4 && random() < 0.4) {
        const inside = { ...modes };
        const changes = { true: '', false: '' };
        for (const mode of ['i', 'm', 's'] as const) {
          if (random() < 0.4) continue;
          inside[mode] = random() < 0.5;
          changes[`${inside[mode]}`] += mode;
        }
        const [changed, plain] = both(random, inside, flags, depth + 1);
        return [`(?${changes.true}${changes.false && '-'}${changes.false}:${changed})`, `(?:${plain})`];
      }
      const one = gen.pick(['^', '$', '.', 'a', 'a', 'b', 's', 'K', '[ab]', '[^a]', '\\n'])(random);
      if (one === '^') return [one, modes.m ? '(?<![^\\n])' : one];
      if (one === '$') return [one, modes.m ? '(?![^\\n])' : one];
      if (one === '.') return [one, modes.s ? '[^]' : '[^\\n]'];
      const alike = LETTERS.filter((each) => new RegExp(`^${one}$`, modes.i ? `i${flags}` : flags).test(each));
      return [one, `(?:${alike.map(written).join('|')})`];
    };
    const parts = gen.array(part, 1, 3)(random);
    const count = random() < 0.3 ? '*' : '';
    return [0, 1].map((side) => `(${parts.map((each) => each[side]).join('')})${count}`) as [string, string];
  };
  forAll((random) => {
    const [flags, modes] = [gen.pick(['', 'u'])(random), { i: random() < 0.3, m: random() < 0.3, s: random() < 0.3 }];
    const [source, plain] = both(random, modes, flags);
    const all = `${modes.i ? 'i' : ''}${modes.m ? 'm' : ''}${modes.s ? 's' : ''}${flags}`;
    const text: Gen<string> = (inner) => gen.array(gen.pick(['a', 'b', 'A', 'B', '\n', 's', 'ſ', 'K', 'k']), 0, 6)(inner).join('');
    return { source, plain, flags, all, texts: gen.array(text, 8, 8)(random) };
  }, ({ source, plain, flags, all, texts }) => {
    const [changed, expected] = [compilePattern(source, all), new RegExp(plain, flags)];
    for (const text of texts) {
      assert.deepEqual(ours(changed, text, 0), theirs(expected, text, 0), `/${source}/${all} on ${JSON.stringify(text)}`);
    }
  }, { runs: 400 });
});

test('the same letters are alike where capitals do not matter, and every property has the same members', () => {
  for (const flags of ['i', 'iu']) {
    const [rule, own] = [new RegExp('^(.)\\1$', `s${flags}`), compilePattern('^(.)\\1$', `s${flags}`)];
    let count = 0;
    for (let character = 0; character < (flags === 'i' ? 0x10000 : 0x110000); character++) {
      if (character >= 0xd800 && character < 0xe000) continue;
      const one = String.fromCodePoint(character);
      for (const other of new Set([one.toUpperCase(), one.toLowerCase(), one.toLowerCase().toUpperCase(), one.normalize('NFKC')])) {
        if (other === one || [...other].length !== 1) continue;
        count++;
        assert.equal(own.match(one + other) !== null, rule.test(one + other), `${one} and ${other}`);
      }
    }
    assert.ok(count > 2000);
  }
  // Each stands for a way in which the search for members is cut short: unassigned planes, private ones, and the last two of each plane.
  for (const name of ['Cn', 'NChar', 'scx=Grek']) {
    const [rule, own] = [new RegExp(`^\\p{${name}}$`, 'u'), compilePattern(`^\\p{${name}}$`, 'u')];
    for (let character = 0; character < 0x110000; character++) {
      const one = String.fromCodePoint(character);
      if (rule.test(one) !== (own.match(one) !== null)) assert.fail(`${name} and ${character.toString(16)}`);
    }
  }
});

/** Cases in which engines have gone wrong, or might. Each has its texts behind it, and V8 is asked about all of them. */
const CORNERS: [source: string, flags: string, ...texts: string[]][] = [
  ['(z)((a+)?(b+)?(c))*', '', 'zaacbbbcac'], ['(?=(a+))a*b\\1', '', 'baaabac'], ['(.*?)a(?!(a+)b\\2c)\\2(.*)', '', 'baaabaac'],
  ['(a*)*', '', 'b', 'aab'], ['(?:a*?)*?b', '', 'aab'], ['(a?)*?a', '', 'aaa'], ['(?:|a)*b', '', 'aab'], ['(?:|a){2}b', '', 'aab'],
  ['(\\2a)(\\1)', '', 'aaaa'], ['(a\\1)+', '', 'aaa'], ['(?:(a)|b)*', '', 'ab', 'ba'], ['(?:(a)|(b)|(c))+', '', 'abcba'],
  ['((a)|b){2,3}?c', '', 'abbac'], ['(?<=(\\d+)(\\d+))$', '', '1053'], ['(?<=\\1(.))x', '', 'aax', 'abx'], ['(?<=(.)\\1)x', '', 'aax'],
  ['(?<=([^-]+)-(\\w)*)!', '', 'ab-cd!'], ['(?<!^|,)\\d', '', '1,23'], ['(?<=(?=(b))a*?)b', '', 'aab', 'bb'],
  ['(?=(?<=(a+))(b))', '', 'aab'], ['(?<=a{2}(?!b))b|c', '', 'aabac'], ['(?!(a))\\1b', '', 'ab', 'b'], ['(?:(?!(a)b).)*(\\1)', '', 'aaab'],
  ['(?=(a|ab))\\1c', '', 'abc'], ['(?=a)*b', '', 'aab'], ['(?=(a)){2}a\\1', '', 'aa'], ['(?=(a))?', '', 'a'],
  ['(?:b|a*)(?=(?:a?)*x)a', '', 'aax'], ['(?:b|a*)(?=a*(?=(x)))a', '', 'aax'], ['\\1(a)', '', 'aa'], ['\\8\\9\\18\\08', '', '89\x018\x008'],
  ['[\\1\\8]+', '', '8\x01'], ['\\400|\\377', '', ' 0', 'ÿ'], ['(a)\\2\\12', '', 'a\x02\n'], ['\\c', '', '\\c'], ['[\\c]+', '', '\\c'],
  ['[\\c1\\c_]+', '', '\x11\x1f'], ['\\c*', '', '\\ccc'], ['a{,2}', '', 'a{,2}'], ['a{2', '', 'a{2'], ['{|}|]', '', ']}{'],
  ['x{0}{', '', '{'], ['[]|[^]', '', '\n'], ['[a-\\d-z]+', '', 'a-z1b'], ['[\\d-a-c]+', '', '1-abc'], ['\\k<a>', '', 'k<a>'],
  ['\\u{2}', '', 'uu'], ['\\x1\\u12', '', 'x1u12'], ['(?<a>.)(?<b>.)\\k<b>\\k<a>', '', 'abba'], ['\\k<a>(?<a>x)', '', 'x'],
  ['(?<𝒜>.)\\k<𝒜>', '', 'aa'], ['(?<\\u{61}\\u0062>.)\\k<ab>', '', 'aa'], ['(?<$_1>.)', 'd', 'a'],
  ['(?:(?<a>x)|(?<a>y))\\k<a>', '', 'xx', 'xy', 'yy'], ['(?:(?:(?<a>x)|(?<a>y))\\k<a>)+', 'd', 'xxyy', 'yyxx'],
  ['(?:(?<a>x)|(?<b>y)|(?<a>z))*', '', 'xyz', 'zyx', 'xy'], ['^.$', 'u', '😀'], ['^.$', '', '😀'], ['[😀]', '', '😀'], ['[😀-😂]{2}', 'u', '😀😁'],
  ['\\u{d83d}', 'u', '😀', '\u{d83d}a'], ['[^a]\\u{de00}', 'u', '😀', '😀\u{de00}'], ['(?<=\\u{d83d})\\u{de00}', 'u', '😀'],
  ['(?<=(.))b', 'u', '😀b'], ['(?<=^.*?)b', 'u', '😀b'], ['(.)\\1', 'u', '\u{d83d}😀', '😀😀'],
  ['(?<=\\1(.))x', 'u', '😀😀x', '\u{de00}\u{d83d}\u{de00}x'], ['.*?', 'gu', '😀a'], ['\\b', 'iu', 'ſ'], ['\\w\\W', 'iu', 'ſ', 'ſ '],
  ['[^\\W]', 'iu', 'ſ'], ['[\\W]', 'i', 'ſ'], ['[^x]', 'i', 'X', 'y'], ['[^\\P{Lu}]', 'iu', 'a', 'A'], ['[\\P{Lu}]', 'iu', 'A'],
  ['[^\\P{Lu}]', 'iv', 'a', 'A'], ['\\u{212a}', 'i', 'k', 'K'], ['\\u{212a}', 'iu', 'k'], ['[a-z]', 'iu', '\u{212a}'], ['ß', 'i', 'ẞ'],
  ['ß', 'iu', 'ẞ'], ['ı|İ', 'iu', 'i', 'I', 'İ'], ['ΐ', 'iu', '\u{1fd3}'], ['^a$', 'm', 'b\na\rc', 'b\u{2028}a'], ['$', 'gm', 'a\n'],
  ['^', 'gmy', 'a\nb'], ['.', 's', '\u{2029}'], ['.', '', '\u{2029}a'], ['\\s+', '', ' \u{feff}\u{a0}\u{180e}'],
  ['[\\q{abc|ab|}]c?', 'v', 'abcc', 'abc', 'x'], ['^[\\q{ab|a}b]$', 'v', 'ab', 'a', 'b'], ['[\\w--\\d]+', 'v', '1ab2'],
  ['[[a-z]&&[^aeiou]]+', 'v', 'aebcd'], ['(?<=[\\q{ab|b}])c', 'v', 'abc'], ['[^[^a]]', 'v', 'ba'], ['[\\&\\-]+', 'v', '&-'],
  ['[\\q{ab}--\\q{ab}]', 'v', 'ab'],
  // Too often to be written out, so these are counted.
  ['(?:abc){2000}', '', 'abc'.repeat(2001)], ['(?:a{2,3}|b){3000}c', '', `${'aaab'.repeat(1500)}c`],
  ['(?:(a)|b){1501}', '', 'ab'.repeat(751)], ['(?:a|(b)){2,9000}?c', '', 'babac'], ['(?:(a|)|b){3000}c', '', 'abac'],
];
test('the corners of the language hold', () => {
  for (const [source, flags, ...texts] of CORNERS) {
    const searches = texts.flatMap((text) => [0, 1, 2].filter((at) => at <= text.length).map((at) => [text, at] as const));
    assert.ok(compare(source, flags, searches), `/${source}/${flags} makes no sense`);
  }
});

test('what the standard forbids is refused, with the place where it stands', () => {
  const wrong: [source: string, flags: string, at: number][] = [
    ['(?<a>x)(?<a>y)', '', 10], ['(?<a>x(?<a>y)|z)', '', 9], ['(?<a>x)|(?<a>y)(?<a>z)', '', 18], ['(?i-i:a)', '', 0], ['(?ii:a)', '', 0],
    ['(?-:a)', '', 0], ['(?i=a)', '', 0], ['(?g:a)', '', 0], ['a**', '', 2], ['(?<a>.)\\k', '', 7], ['(?<a>.)\\k<b>', '', 7],
    ['[b-a]', '', 1], ['a{2,1}', '', 1], ['(?<=a)*', '', 6], ['(?=a)*', 'u', 5], ['\\1', 'u', 0], ['\\00', 'u', 0], ['[\\w-a]', 'u', 1],
    ['a{', 'u', 1], ['ab)', '', 2], ['a(b', '', 1], ['a[b', '', 1], ['ab\\', '', 2], ['\\p{Greek}', 'u', 0], ['[a--b&&c]', 'v', 5],
    ['[a-z--b]', 'v', 4], ['[a&&&b]', 'v', 4], ['[^\\q{ab}]', 'v', 2], ['[(]', 'v', 1],
  ];
  for (const [source, flags, at] of wrong) {
    assert.throws(() => compilePattern(source, flags), (error) => error instanceof PatternError && error instanceof SyntaxError
      && error.at === at && error.message.includes(source), source);
  }
  for (const flags of ['gg', 'x', 'uv']) assert.throws(() => compilePattern('a', flags), PatternError);
  assert.throws(() => compilePattern('\\p{RGI_Emoji}', 'v'), /RGI_Emoji is a property of texts/);
});

/** All patterns that are written out in the code of this repository. */
function literals(texts: Iterable<[string, string]>): Map<string, { source: string; flags: string }> {
  const found = new Map<string, { source: string; flags: string }>();
  for (const [path, text] of texts) {
    const visit = (node: Node) => {
      if (node.type === 'Literal' && node.regex) found.set(node.raw, { source: node.regex.pattern, flags: node.regex.flags });
      eachChild(node, visit);
    };
    visit(parse(text, path.endsWith('x')).program);
  }
  return found;
}

test('the patterns of this repository find in its lines what V8 finds', (t) => {
  const texts = repository();
  const patterns = [...literals(texts).values()];
  const lines = [...texts.values()].flatMap((text) => text.split('\n')).filter((line, i) => line.trim() && i % 151 === 0);
  const whole = [...texts.values()].filter((_, i) => i % 120 === 0);
  let found = 0;
  for (const { source, flags } of patterns) {
    const [own, rule] = [compilePattern(source, flags), new RegExp(source, flags)];
    for (const text of [...lines, ...whole]) {
      for (let at = 0; ;) {
        const expected = theirs(rule, text, at);
        assert.deepEqual(ours(own, text, at), expected, `/${source}/${flags} on ${JSON.stringify(text.slice(0, 200))}`);
        found += expected ? 1 : 0;
        if (!expected || !beginning(flags, 1)) break;
        at = expected.next + Number(!expected.captures[0]);
      }
    }
  }
  t.diagnostic(`${patterns.length} patterns on ${lines.length} lines and ${whole.length} files found ${found} places`);
  assert.ok(patterns.length > 100 && found > 10_000);
});

test('patterns that never end elsewhere take steps in proportion to the text', (t) => {
  const a = (n: number) => 'a'.repeat(n);
  const endless: [source: string, text: (n: number) => string, flags?: string][] = [
    ['^(a+)+$', (n) => `${a(n)}b`], ['^(a|a)*$', (n) => `${a(n)}b`], ['^(?:a|aa)+$', (n) => `${a(n)}b`], ['(.*)*x', a], ['(a+a+)+b', a],
    ['^(([a-z])+.)+[A-Z]([a-z])+$', a], ['(?:.*?,){7}P', (n) => '1,'.repeat(n / 2)], ['\\s+$', (n) => `${' '.repeat(n)}a`],
    ['a*a*a*a*b', a], ['(?:(?:a*)*)*b', a], ['^(?=(?:a+)+b)a*c', (n) => `${a(n)}b`], ['(?!(?:a|a)+b)a+c', (n) => `${a(n)}d`],
    ['(?<=^(?:a+)+)c', (n) => `b${a(n)}c`], ['(?:a?){20}a{20}$', (n) => `${a(n)}b`],
    ['^(?:(?:\\w|😀)+\\s?)*$', (n) => `${'a😀'.repeat(n / 2)}!`, 'u'],
  ];
  let worst = 0;
  for (const [source, text, flags] of endless) {
    const pattern = compilePattern(source, flags);
    const [once, twice] = [1000, 2000].map((n) => {
      assert.equal(pattern.match(text(n)), null, source);
      return pattern.steps / n;
    });
    worst = Math.max(worst, twice);
    assert.ok(twice < once * 1.1 && twice < 150, `${source} takes ${once} and then ${twice} steps for each character`);
  }
  t.diagnostic(`at most ${Math.round(worst)} steps for each character`);
});

test('a search that cannot be helped is given up, and a long one that can be done is not', () => {
  assert.throws(() => compilePattern('^(a*)*\\1$', '', { budget: 1e5 }).match(`${'a'.repeat(40)}b`), TooManySteps);
  const long = 'ab'.repeat(200_000);
  assert.equal(compilePattern('^(?:(a)|b)*$').match(long)?.end, long.length);
  assert.equal(compilePattern('^(?:(?=(.))\\1)*$').match(long)?.end, long.length);
  assert.equal(compilePattern(`${'('.repeat(900)}a${')'.repeat(900)}`).match('ba')?.captures.length, 901);
  assert.throws(() => compilePattern('('.repeat(50_000)), PatternError);
});
