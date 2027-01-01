/**
 * # From the text of a pattern to its parts
 *
 * A pattern is a choice between ways, a way is a row of parts, and a part may be a pattern again, in brackets. The tree that comes out
 * knows nothing of flags any more: whether capitals matter and what the point stands for has been settled in the sets, because a group
 * such as `(?i:...)` can change it in the middle. Groups are counted by their opening brackets.
 *
 * A name may be given twice as long as no more than one of the groups can take part, which is the case when they stand in different ways of
 * the same choice. So every way starts with the names that were there before the choice and does not see those of the others.
 */

import { bracket, classBehind, letter, pointOf, wordOf } from './classes.ts';
import { createReader, type Reader } from './reader.ts';
import type { Node, Parsed } from './tree.ts';

/** More brackets inside each other than any pattern needs, and fewer than the stack has room for. */
const DEEP = 1000;
/** Nobody can tell a larger number from this one. */
const MANY = 2 ** 31 - 1;

/** Whether it only says something about the place where it stands. */
const isPlace = ({ type }: Node) => type === 'edge' || type === 'word edge' || type === 'look';

const LOOKS = [['?=', false, false], ['?!', false, true], ['?<=', true, false], ['?<!', true, true]] as const;
const MODES = [['i', 'isCaseBlind'], ['m', 'isMultiline'], ['s', 'isDotAll']] as const;
type Modes = Pick<Reader, 'isCaseBlind' | 'isMultiline' | 'isDotAll'>;

export function parsePattern(source: string, flags: string): Parsed {
  const reader = createReader(source, flags);
  const { isStrict } = reader;
  const names = new Map<string, number[]>();
  /** Names that were asked for, with the place where. A group may come later than that. */
  const asked: { name: string; at: number; groups: number[] }[] = [];
  let [groups, depth] = [0, 0];

  function choice(taken: Set<string>): Node {
    if (++depth > DEEP) reader.fail('Regular expression too large');
    const ways: Node[] = [];
    const before = [...taken];
    do {
      const seen = new Set(before);
      const parts: Node[] = [];
      while (!reader.isAtEnd() && !reader.is('|') && !reader.is(')')) parts.push(part(seen));
      for (const name of seen) taken.add(name);
      ways.push(parts.length === 1 ? parts[0] : { type: 'sequence', parts });
    } while (reader.accept('|'));
    depth--;
    return ways.length === 1 ? ways[0] : { type: 'choice', ways };
  }

  function part(taken: Set<string>): Node {
    const first = groups + 1;
    const inner = atom(taken);
    const count = isPlace(inner) && (isStrict || inner.type !== 'look' || inner.isBehind) ? null : quantifier();
    if (!count) return inner;
    return { type: 'repeat', inner, ...count, isGreedy: !reader.accept('?'), first, last: groups };
  }

  /** How often, or null if that is not said. */
  function quantifier(): { least: number; most: number } | null {
    if (reader.accept('*')) return { least: 0, most: Infinity };
    if (reader.accept('+')) return { least: 1, most: Infinity };
    if (reader.accept('?')) return { least: 0, most: 1 };
    const { at } = reader;
    if (!reader.accept('{')) return null;
    const least = reader.number();
    const most = reader.accept(',') ? reader.number() : least;
    const isOpen = source[reader.at - 1] === ',';
    if (least < 0 || (most < 0 && !isOpen) || !reader.accept('}')) {
      if (isStrict) reader.fail('Incomplete quantifier', at);
      reader.at = at;
      return null;
    }
    if (!isOpen && most < least) reader.fail('numbers out of order in {} quantifier', at);
    return { least: Math.min(least, MANY), most: isOpen || most > MANY ? Infinity : most };
  }

  function atom(taken: Set<string>): Node {
    const { at } = reader;
    if (reader.accept('^')) return { type: 'edge', isEnd: false, isOfLine: reader.isMultiline };
    if (reader.accept('$')) return { type: 'edge', isEnd: true, isOfLine: reader.isMultiline };
    if (reader.accept('(')) return group(taken, at);
    if (reader.accept('.')) return { type: 'set', set: pointOf(reader) };
    if (reader.accept('[')) return bracket(reader);
    if (reader.accept('\\')) return escaped();
    if (quantifier()) reader.fail('Nothing to repeat', at);
    if (isStrict && (reader.is(']') || reader.is('}'))) reader.fail('Lone quantifier brackets');
    return letter(reader, reader.take());
  }

  function escaped(): Node {
    for (const sign of ['b', 'B']) if (reader.accept(sign)) return { type: 'word edge', isNegative: sign === 'B', word: wordOf(reader) };
    const { at } = reader;
    const { isCaseBlind } = reader;
    if (!reader.is('0')) {
      const number = reader.number();
      if (number > 0 && number <= reader.groups) return { type: 'same', groups: [number], isCaseBlind };
      if (number > 0 && isStrict) reader.fail('Invalid escape', at - 1);
      reader.at = at;
    }
    if ((isStrict || reader.hasNames) && reader.accept('k')) {
      if (!reader.accept('<')) reader.fail('Invalid named reference', at - 1);
      const wanted = { name: reader.name(), at: at - 1, groups: [] };
      asked.push(wanted);
      return { type: 'same', groups: wanted.groups, isCaseBlind };
    }
    return classBehind(reader) ?? letter(reader, reader.escape(false));
  }

  function group(taken: Set<string>, at: number): Node {
    const close = (inner: Node) => (reader.accept(')') ? inner : reader.fail('Unterminated group', at));
    for (const [sign, isBehind, isNegative] of LOOKS) {
      if (reader.accept(sign)) return { type: 'look', isBehind, isNegative, inner: close(choice(taken)) };
    }
    if (!reader.is('?') || reader.accept('?<')) {
      const number = ++groups;
      if (source[reader.at - 1] === '<') name(taken, number);
      return { type: 'group', number, inner: close(choice(taken)) };
    }
    reader.at++;
    const before: Modes = { isCaseBlind: reader.isCaseBlind, isMultiline: reader.isMultiline, isDotAll: reader.isDotAll };
    Object.assign(reader, modes(at));
    const inner = close(choice(taken));
    Object.assign(reader, before);
    // In brackets even a place can be repeated.
    return isPlace(inner) ? { type: 'sequence', parts: [inner] } : inner;
  }

  function name(taken: Set<string>, number: number) {
    const { at } = reader;
    const text = reader.name();
    if (taken.has(text)) reader.fail('Duplicate capture group name', at);
    taken.add(text);
    names.set(text, [...(names.get(text) ?? []), number]);
  }

  /** What a group changes, up to the colon. Each letter may be there once, before the − or after it. */
  function modes(at: number): Partial<Modes> {
    const changed: Partial<Modes> = {};
    let [isOn, count] = [true, 0];
    while (!reader.accept(':')) {
      const mode = MODES.find(([sign]) => reader.is(sign));
      if (mode ? mode[1] in changed : !isOn || !reader.is('-')) reader.fail('Invalid group', at);
      reader.at++;
      if (mode) changed[mode[1]] = isOn;
      else isOn = false;
      count += mode ? 1 : 0;
    }
    if (!isOn && !count) reader.fail('Invalid flag group', at);
    return changed;
  }

  const tree = choice(new Set());
  if (!reader.isAtEnd()) reader.fail("Unmatched ')'");
  for (const { name, at, groups } of asked) {
    const found = names.get(name);
    if (!found) return reader.fail('Invalid named capture referenced', at);
    groups.push(...found);
  }
  return { tree, groups, names, isUnicode: isStrict };
}
