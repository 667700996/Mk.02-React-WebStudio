/**
 * # Classes
 *
 * What stands between square brackets is a set of characters, and so is a letter with a backslash such as `\d`. All of it is worked out
 * while the pattern is read, so that in the end there is one set and the question is only whether a character is in it.
 *
 * With the flag `v` classes stand inside each other, one can be taken from another, and some members may be whole texts. A pattern that
 * does not care about capitals makes its sets complete in different places: with `v` every part before anything is taken from it, and
 * without it the class as a whole, just before it is turned around. This is why `[^\P{Lu}]` has members in one of the two and none in the
 * other.
 */

import { isOfTexts, property, variants, withVariants } from './letters.ts';
import { isWordSign, type Reader } from './reader.ts';
import { complement, EVERYTHING, intersection, NOTHING, range, union, type Edges } from './sets.ts';
import type { Node } from './tree.ts';

const code = (text: string) => text.charCodeAt(0);
const DASH = code('-');

const DIGITS = range(48, 57);
const WORD = union(DIGITS, range(65, 90), range(95), range(97, 122));
const LINE_ENDS = union(range(10), range(13), range(0x2028, 0x2029));
const SPACES = union(
  LINE_ENDS, range(9, 12), range(32), range(0xa0), range(0x1680), range(0x2000, 0x200a), range(0x202f), range(0x205f), range(0x3000),
  range(0xfeff),
);

const complete = (reader: Reader, edges: Edges) => (reader.isCaseBlind ? withVariants(edges, reader.isStrict) : edges);

/** What `\w` and `\b` call a word. With `u` and `i` the long s belongs to it. */
export const wordOf = (reader: Reader): Edges => (reader.isStrict ? complete(reader, WORD) : WORD);

/** What the point stands for. */
export const pointOf = (reader: Reader): Edges => (reader.isDotAll ? EVERYTHING : complement(LINE_ENDS));

/** The set that a letter behind a backslash stands for, or null if it stands for something else. */
function setBehind(reader: Reader): Edges | null {
  const sign = reader.source[reader.at] ?? '';
  const small = sign.toLowerCase();
  let found: Edges;
  if (small === 'd' || small === 's' || small === 'w') {
    reader.at++;
    found = small === 'd' ? DIGITS : small === 's' ? SPACES : wordOf(reader);
  } else if (small === 'p' && reader.isStrict) {
    const from = reader.at - 1;
    reader.at++;
    found = named(reader, from);
  } else return null;
  return sign === small ? found : complement(found);
}

function named(reader: Reader, from: number): Edges {
  if (!reader.accept('{')) reader.fail('Invalid property name', from);
  const start = reader.at;
  while (isWordSign(reader.source.charCodeAt(reader.at)) || reader.is('=')) reader.at++;
  const name = reader.source.slice(start, reader.at);
  const found = reader.accept('}') ? property(name) : null;
  if (found) return reader.hasSets ? complete(reader, found) : found;
  if (reader.hasSets && isOfTexts(name)) reader.fail(`${name} is a property of texts, which this engine does not know`, from);
  return reader.fail('Invalid property name', from);
}

/** A letter with a backslash outside of any brackets. */
export function classBehind(reader: Reader): Node | null {
  const found = setBehind(reader);
  return found && { type: 'set', set: complete(reader, found) };
}

/** One character, as a node. */
export function letter(reader: Reader, character: number): Node {
  const all = reader.isCaseBlind ? variants(character, reader.isStrict) : [];
  return all.length > 1 ? { type: 'set', set: union(...all.map((each) => range(each))) } : { type: 'character', character };
}

/** Everything after the opening bracket. */
export function bracket(reader: Reader): Node {
  const isTurned = reader.accept('^');
  if (reader.hasSets) return nodeOf(reader, contents(reader, isTurned));
  const all = complete(reader, members(reader));
  return { type: 'set', set: isTurned ? complement(all) : all };
}

/** The members of a class without `v`, up to the closing bracket. */
function members(reader: Reader): Edges {
  const all: Edges[] = [];
  const from = reader.at - 1;
  const member = (): number | Edges => {
    if (reader.isAtEnd()) reader.fail('Unterminated character class', from);
    if (!reader.accept('\\')) return reader.take();
    return reader.accept('b') ? 8 : setBehind(reader) ?? reader.escape(true);
  };
  const setOf = (one: number | Edges) => (typeof one === 'number' ? range(one) : one);
  while (!reader.accept(']')) {
    const { at } = reader;
    const first = member();
    if (!reader.is('-') || reader.is('-]')) {
      all.push(setOf(first));
      continue;
    }
    reader.at++;
    const last = member();
    if (typeof first === 'number' && typeof last === 'number') {
      if (first > last) reader.fail('Range out of order in character class', at);
      all.push(range(first, last));
    } else if (reader.isStrict) reader.fail('Invalid character class', at);
    else all.push(setOf(first), range(DASH), setOf(last));
  }
  return union(NOTHING, ...all);
}

/** What a class with `v` holds: single characters, and texts by the form in which they are compared. */
type Contents = {
  set: Edges;
  texts: Map<string, number[]>;
  /** Whether the way it is written allows for texts, even if none is left. */
  mayHoldTexts: boolean;
};
const only = (set: Edges): Contents => ({ set, texts: new Map(), mayHoldTexts: false });

/** Signs that are kept for later when they stand twice. */
const DOUBLE = '&!#$%*+,.:;<=>?@^`~';
/** Signs that need a backslash in such a class, and those that may have one. */
const [BARE, EASED] = ['()[]{}/-|', '&-!#%,:;<=>@`~'];

/** One character of a class with `v`. */
function single(reader: Reader): number {
  const { at, source } = reader;
  if (reader.isAtEnd()) reader.fail('Unterminated character class');
  if (reader.accept('\\')) {
    if (reader.accept('b')) return 8;
    return EASED.includes(source[reader.at] || ' ') ? reader.take() : reader.escape(true);
  }
  const isDouble = source[at] === source[at + 1] && DOUBLE.includes(source[at]);
  if (isDouble || BARE.includes(source[at])) reader.fail('Invalid character in character class');
  return reader.take();
}

function operand(reader: Reader): number | Contents {
  if (reader.accept('[')) return contents(reader, reader.accept('^'));
  if (reader.accept('\\q{')) return choices(reader);
  if (reader.is('\\')) {
    reader.at++;
    const found = setBehind(reader);
    if (found) return only(found);
    reader.at--;
  }
  return single(reader);
}

/** The texts of `\q{one|two}`. One of a single character is a character. */
function choices(reader: Reader): Contents {
  const all = { ...only(NOTHING), texts: new Map<string, number[]>() };
  let text: number[] = [];
  for (;;) {
    const isOver = reader.accept('}');
    if (!isOver && !reader.accept('|')) {
      text.push(single(reader));
      continue;
    }
    if (text.length === 1) all.set = union(all.set, complete(reader, range(text[0])));
    else {
      all.mayHoldTexts = true;
      all.texts.set(text.map((each) => (reader.isCaseBlind ? variants(each, true)[0] : each)).join(), text);
    }
    if (isOver) return all;
    text = [];
  }
}

/** The inside of a class with `v`, after the bracket and the ^ that may follow it. */
function contents(reader: Reader, isTurned: boolean): Contents {
  const from = reader.at;
  const setOf = (one: number | Contents) => (typeof one === 'number' ? only(complete(reader, range(one))) : one);
  let all = only(NOTHING);
  const first = reader.is(']') ? all : operand(reader);
  const sign = reader.is('--') ? '--' : reader.is('&&') ? '&&' : null;
  if (sign) {
    all = setOf(first);
    while (!reader.accept(']')) {
      if (!reader.accept(sign) || reader.is('&')) reader.fail('Invalid set operation in character class');
      const other = setOf(operand(reader));
      const keeps = sign === '&&';
      all = {
        set: intersection(all.set, keeps ? other.set : complement(other.set)),
        texts: new Map([...all.texts].filter(([text]) => other.texts.has(text) === keeps)),
        mayHoldTexts: all.mayHoldTexts && (!keeps || other.mayHoldTexts),
      };
    }
  } else {
    for (let next = first; ;) {
      let found = setOf(next);
      if (typeof next === 'number' && reader.is('-') && !reader.is('--')) {
        reader.at++;
        const last = single(reader);
        if (next > last) reader.fail('Range out of order in character class');
        found = only(complete(reader, range(next, last)));
      }
      const texts = new Map([...all.texts, ...found.texts]);
      all = { set: union(all.set, found.set), texts, mayHoldTexts: all.mayHoldTexts || found.mayHoldTexts };
      if (reader.accept(']')) break;
      next = operand(reader);
    }
  }
  if (!isTurned) return all;
  if (all.mayHoldTexts) reader.fail('Negated character class may contain strings', from);
  return only(complement(all.set));
}

/** The longest text is tried first, and the empty one after everything else. */
function nodeOf(reader: Reader, { set, texts }: Contents): Node {
  if (!texts.size) return { type: 'set', set };
  const ways = [...texts.values()].sort((a, b) => b.length - a.length)
    .map((text): Node => ({ type: 'sequence', parts: text.map((each) => letter(reader, each)) }));
  const empty = texts.has('') ? [ways.pop()!] : [];
  return { type: 'choice', ways: [...ways, { type: 'set', set }, ...empty] };
}
