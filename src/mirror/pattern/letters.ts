/**
 * # What is known about letters
 *
 * Which characters are letters, which are Greek and which are the capitals of others fills large tables, and the machine below has them
 * already. It is asked once about every character, and the answers are kept as a set.
 *
 * Two characters are the same to a pattern that does not care about capitals if they come to the same text. Without `u` or `v` that is the
 * capital, as long as it is a single unit and no letter from outside of ASCII becomes one of ASCII. With them it is the folding of Unicode.
 * That is found by taking the small letter and then the capital of it, so that the long s meets the s, and the sign of Kelvin the k. Only
 * the dotless i has to be left out, because it belongs to the i in Turkish alone.
 */

import { has, union, type Edges } from './sets.ts';

const PLANE = 0x10000;
/** The planes that have characters of different kinds. In each of the others all are alike, except for the last two. */
const isMixed = (plane: number) => plane < 4 || plane === 14;
const PLANES = 17;

function scan(isInside: (character: number) => boolean): Edges {
  const edges: number[] = [];
  const look = (character: number) => {
    if (isInside(character) === (edges.length % 2 === 0)) edges.push(character);
  };
  for (let plane = 0; plane < PLANES; plane++) {
    if (!isMixed(plane)) look(plane * PLANE);
    for (let i = isMixed(plane) ? 0 : PLANE - 2; i < PLANE; i++) look(plane * PLANE + i);
  }
  if (edges.length % 2) edges.push(PLANES * PLANE);
  return edges;
}

/** The only patterns of the machine below that are ever used: one property, asked of one character. */
function ruleOf(name: string, flag: 'u' | 'v'): RegExp | null {
  try {
    return new RegExp(`\\p{${name}}`, flag);
  } catch {
    return null;
  }
}

const properties = new Map<string, Edges | null>();

/** All characters with a property such as `Lu` or `Script=Greek`, or null if there is none of that name. */
export function property(name: string): Edges | null {
  let found = properties.get(name);
  if (found === undefined) {
    const rule = ruleOf(name, 'u');
    found = rule && scan((character) => rule.test(String.fromCodePoint(character)));
    properties.set(name, found);
  }
  return found;
}

/** Whether it is a property that only whole texts can have, such as `RGI_Emoji`. */
export const isOfTexts = (name: string) => !ruleOf(name, 'u') && ruleOf(name, 'v') !== null;

const DOTLESS = 0x131;
/** Nothing above has a capital. */
const CASED = 2 * PLANE;

function capital(character: number): string {
  const text = String.fromCharCode(character);
  const upper = text.toUpperCase();
  return upper.length !== 1 || (character > 127 && upper.charCodeAt(0) < 128) ? text : upper;
}
function folded(character: number): string {
  const text = String.fromCodePoint(character);
  return character === DOTLESS ? text : text.toLowerCase().toUpperCase();
}

/** By character: all that are the same as it, if there is more than itself. */
type Kin = ReadonlyMap<number, readonly number[]>;
const known: (Kin | undefined)[] = [];

function kinOf(isUnicode: boolean): Kin {
  const made = known[Number(isUnicode)];
  if (made) return made;
  const [worth, count] = isUnicode ? [folded, CASED] : [capital, PLANE];
  const families = new Map<string, number[]>();
  for (let character = 0; character < count; character++) {
    const text = worth(character);
    const family = families.get(text);
    if (family) family.push(character);
    else families.set(text, [character]);
  }
  const kin = new Map<number, number[]>();
  for (const family of families.values()) if (family.length > 1) for (const each of family) kin.set(each, family);
  return (known[Number(isUnicode)] = kin);
}

/** What a character stands for when capitals do not matter. */
export const variants = (character: number, isUnicode: boolean): readonly number[] => kinOf(isUnicode).get(character) ?? [character];

export const isSameLetter = (a: number, b: number, isUnicode: boolean) => a === b || variants(a, isUnicode).includes(b);

/** A set with everything that is the same as something in it. */
export function withVariants(edges: Edges, isUnicode: boolean): Edges {
  const more: number[] = [];
  for (const [character, family] of kinOf(isUnicode)) {
    if (!has(edges, character) && family.some((each) => has(edges, each))) more.push(character, character + 1);
  }
  return more.length ? union(edges, more) : edges;
}
