/**
 * # Reading a pattern sign by sign
 *
 * The language of patterns exists twice. With the flag `u` or `v` a pattern speaks of whole characters and every sign that means nothing is
 * a mistake. Without them it speaks of units of 16 bits, and whatever makes no sense stands for itself, because pages have been written
 * that way since before there were rules. This is the part where the two differ most: what may stand behind a backslash.
 */

import { property } from './letters.ts';
import { has } from './sets.ts';

/** The pattern itself is wrong. `at`: where in it. */
export class PatternError extends SyntaxError {
  readonly at: number;
  constructor(message: string, at: number) {
    super(message);
    this.at = at;
  }
}

export type Reader = {
  readonly source: string;
  at: number;
  /** Whether it is read by the strict rules and in whole characters. */
  readonly isStrict: boolean;
  /** Whether classes can be taken from each other, which is what `v` is for. */
  readonly hasSets: boolean;
  /** How many groups there are in all, and whether some of them have names. Both change what a backslash means before they are reached. */
  readonly groups: number;
  readonly hasNames: boolean;
  /** These hold for the part that is being read, since a group may change them. */
  isCaseBlind: boolean;
  isMultiline: boolean;
  isDotAll: boolean;
  fail(reason: string, at?: number): never;
  isAtEnd(): boolean;
  is(text: string): boolean;
  accept(text: string): boolean;
  /** The next character, whatever it is. */
  take(): number;
  /** A whole number in decimal digits, or −1. */
  number(): number;
  /** What a backslash and the signs after it stand for, if that is one character. The backslash is behind us. */
  escape(isInClass: boolean): number;
  /** A name and the > behind it. */
  name(): string;
};

const code = (text: string) => text.charCodeAt(0);
const isDigit = (sign: number) => sign >= 48 && sign <= 57;
const isOctal = (sign: number) => sign >= 48 && sign <= 55;
const isLetter = (sign: number) => (sign | 32) >= 97 && (sign | 32) <= 122;
/** Whether it is one of the letters, digits and the underscore that `\w` stands for. */
export const isWordSign = (sign: number) => isLetter(sign) || isDigit(sign) || sign === 95;

/** The letters that stand for the characters from 9 on. */
const CONTROLS = 'tnvfr';
/** The signs with a meaning of their own. A backslash takes it from them. */
const SIGNS = '^$\\.*+?()[]{}|/';

/** Counts the groups before anything is read. */
function groupsIn(source: string, hasSets: boolean): { groups: number; hasNames: boolean } {
  let [groups, depth, hasNames] = [0, 0, false];
  for (let at = 0; at < source.length; at++) {
    const sign = source[at];
    if (sign === '\\') at++;
    else if (sign === '[') depth = hasSets ? depth + 1 : 1;
    else if (sign === ']') depth = Math.max(0, depth - 1);
    else if (sign !== '(' || depth) continue;
    else if (source[at + 1] !== '?') groups++;
    else if (source[at + 2] === '<' && source[at + 3] !== '=' && source[at + 3] !== '!') {
      groups++;
      hasNames = true;
    }
  }
  return { groups, hasNames };
}

export function createReader(source: string, flags: string): Reader {
  const hasSets = flags.includes('v');
  const isStrict = hasSets || flags.includes('u');
  const reader: Reader = {
    source, at: 0, isStrict, hasSets, ...groupsIn(source, hasSets),
    isCaseBlind: flags.includes('i'), isMultiline: flags.includes('m'), isDotAll: flags.includes('s'),
    fail(reason, at = reader.at) {
      throw new PatternError(`Invalid regular expression: /${source}/${flags}: ${reason}`, at);
    },
    isAtEnd: () => reader.at >= source.length,
    is: (text) => source.startsWith(text, reader.at),
    accept(text) {
      if (!reader.is(text)) return false;
      reader.at += text.length;
      return true;
    },
    take: () => (isStrict ? whole() : source.charCodeAt(reader.at++)),
    number() {
      const from = reader.at;
      while (isDigit(source.charCodeAt(reader.at))) reader.at++;
      return reader.at > from ? Number(source.slice(from, reader.at)) : -1;
    },
    escape,
    name,
  };

  function whole(): number {
    const character = source.codePointAt(reader.at)!;
    reader.at += character > 0xffff ? 2 : 1;
    return character;
  }

  /** So many hexadecimal digits as a number, or −1 and nothing is read. */
  function hex(count: number): number {
    let value = 0;
    for (let i = 0; i < count; i++) {
      const sign = source.charCodeAt(reader.at + i);
      if (!isDigit(sign) && !(isLetter(sign) && (sign | 32) <= 102)) return -1;
      value = value * 16 + (isDigit(sign) ? sign - 48 : (sign | 32) - 87);
    }
    reader.at += count;
    return value;
  }

  /** What stands behind `\u`, or −1. `isWhole`: whether it may be a character of more than one unit. */
  function unicode(isWhole: boolean): number {
    if (isWhole && reader.accept('{')) {
      let value = -1;
      for (let digit = hex(1); digit >= 0; digit = hex(1)) value = Math.min(Math.max(value, 0) * 16 + digit, 0x110000);
      return value <= 0x10ffff && reader.accept('}') ? value : -1;
    }
    const first = hex(4);
    if (!isWhole || first < 0xd800 || first > 0xdbff || !reader.is('\\u')) return first;
    const { at } = reader;
    reader.at += 2;
    const second = hex(4);
    if (second >= 0xdc00 && second <= 0xdfff) return (first - 0xd800) * 0x400 + second - 0xdc00 + 0x10000;
    reader.at = at;
    return first;
  }

  function escape(isInClass: boolean): number {
    const { at } = reader;
    if (reader.isAtEnd()) reader.fail('\\ at end of pattern', at - 1);
    const sign = reader.take();
    const control = CONTROLS.indexOf(String.fromCodePoint(sign));
    if (control >= 0) return 9 + control;
    if (sign === code('c')) {
      const letter = source.charCodeAt(reader.at);
      if (isLetter(letter) || (!isStrict && isInClass && isWordSign(letter))) return whole() % 32;
      if (isStrict) reader.fail('Invalid unicode escape', at - 1);
      // The backslash stands for itself, and the c is read once more.
      reader.at = at;
      return code('\\');
    }
    if (isDigit(sign)) {
      const next = source.charCodeAt(reader.at);
      if (sign === 48 && !isDigit(next)) return 0;
      if (isStrict) reader.fail(isInClass ? 'Invalid class escape' : 'Invalid decimal escape', at - 1);
      if (!isOctal(sign)) return sign;
      let value = sign - 48;
      for (let i = 0; i < 2; i++) {
        const digit = source.charCodeAt(reader.at);
        if (!isOctal(digit) || value * 8 + digit - 48 > 255) break;
        value = value * 8 + digit - 48;
        reader.at++;
      }
      return value;
    }
    if (sign === code('x') || sign === code('u')) {
      const value = sign === code('x') ? hex(2) : unicode(isStrict);
      if (value < 0 && isStrict) reader.fail(sign === code('x') ? 'Invalid escape' : 'Invalid Unicode escape', at - 1);
      return value < 0 ? sign : value;
    }
    const isSign = SIGNS.includes(String.fromCodePoint(sign)) || (isInClass && sign === code('-'));
    if (isStrict && !isSign) reader.fail('Invalid escape', at - 1);
    if (sign === code('k') && reader.hasNames) reader.fail('Invalid named reference', at - 1);
    return sign;
  }

  /** Names are read in whole characters, whatever the flags are. */
  function name(): string {
    const from = reader.at;
    let text = '';
    while (!reader.accept('>')) {
      if (reader.isAtEnd()) reader.fail('Invalid capture group name', from);
      const character = reader.accept('\\u') ? unicode(true) : whole();
      const isPart = character < 128 ? isWordSign(character) || character === code('$')
        : has(property(text ? 'ID_Continue' : 'ID_Start')!, character) || (text !== '' && (character === 0x200c || character === 0x200d));
      if (!isPart || (!text && isDigit(character))) reader.fail('Invalid capture group name', from);
      text += String.fromCodePoint(character);
    }
    return text || reader.fail('Invalid capture group name', from);
  }

  return reader;
}
