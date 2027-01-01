/**
 * # From the parts of a pattern to steps
 *
 * The matcher takes steps and does not walk through a tree, for a row of steps can be left at any place and taken up again there, and that
 * is what going back means. A choice becomes a step that notes the other way and goes on with the first. Inside a lookbehind every row is
 * written from its end to its beginning, and its steps go to the left.
 *
 * Small counts such as `{2,5}` are written out, as so many copies of the part. Then the place in the steps says how often it was done, and
 * what can still happen depends on that place and on the place in the text alone. The matcher lives on this. Wherever two ways come
 * together it finds a step MEET, at which it may note that nothing is to be had from here. Three things could still spoil such a note:
 *
 * - A loop must not go round without having moved, so the future depends on whether it has. That becomes a part of the note. Of loops
 *   inside each other the outer one began first. If an inner one has moved, so has the outer one, and a single number speaks for all.
 * - A count too large to be written out is kept in a register. Inside of such a loop nothing is noted.
 * - What the groups have found decides nothing unless the pattern asks for it again. If it does, nothing is noted either.
 *
 * A lookaround has a future of its own, which ends where it ends, so it is free of the loops around it.
 */

import type { Node, Parsed } from './tree.ts';
import { complement, has, type Edges } from './sets.ts';
import { createTraits, isSingle } from './traits.ts';

/** `CHAR c left`, `SET set left`, `RUN set least most isLazy left point next`, `FORK to isFar`, `JUMP to`, `MEET point from to`. */
export const [FOUND, CHAR, SET, RUN, FORK, JUMP, MEET] = [0, 1, 2, 3, 4, 5, 6];
/** `SAVE register`, `CLEAR from to`, `ENTER loop`, `MOVED loop`, `TURN count least most isLazy exit`, `AGAIN count least`. */
export const [SAVE, CLEAR, ENTER, MOVED, TURN, AGAIN] = [7, 8, 9, 10, 11, 12];
/** `EDGE isEnd isOfLine`, `WORD set isNegative`, `LOOK level isNegative exit failed held`, `HELD level`. */
export const [EDGE, WORD, LOOK, HELD] = [13, 14, 15, 16];
/** `SAME isCaseBlind left count ...groups`. */
export const SAME = 17;
/** How many numbers stand behind each step, without the groups of SAME. */
const SIZES = [0, 2, 2, 7, 2, 1, 3, 1, 2, 1, 1, 5, 2, 2, 2, 5, 1, 3];

/** A set as the matcher wants it. Common characters have a table, and for all others the edges are searched. */
export type FastSet = { low: Uint8Array; edges: Int32Array };
export const LOW = 256;

export type Program = {
  code: Int32Array;
  sets: FastSet[];
  /** Two for every group say where it begins and ends. Those of the whole match come first, those of the loops last. */
  registers: number;
  groups: number;
  /** How many different notes can be made at one place of the text. */
  points: number;
  /** How deep lookarounds lie in each other. */
  levels: number;
  isUnicode: boolean;
  /** What every match begins with, or null if that says nothing. */
  first: FastSet | null;
};

export const FOREVER = 2 ** 31 - 1;

const fast = (edges: Edges): FastSet => ({
  low: Uint8Array.from({ length: LOW }, (_, i) => Number(has(edges, i))), edges: Int32Array.from(edges),
});
const isSurrogate = (character: number) => character >= 0xd800 && character <= 0xdfff;

export function compileTree({ tree, groups, isUnicode }: Parsed): Program {
  const traits = createTraits();
  const code: number[] = [];
  const sets: FastSet[] = [];
  const places = new Map<Edges, number>();
  let [points, levels] = [0, 0];
  /** The next free register, and where those of the loops around begin that matter here. */
  let depth = 2 * groups + 2;
  let [floor, registers] = [depth, depth];
  let level = 0;
  let isLeft = false;
  let canNote = !traits.of(tree).asksAgain;

  function setOf(edges: Edges): number {
    let place = places.get(edges);
    if (place === undefined) places.set(edges, (place = sets.push(fast(edges)) - 1));
    return place;
  }
  /** Writes a step whose last number is not known yet, and gives back how to fill it in. */
  function open(...step: number[]) {
    const place = code.push(...step, 0) - 1;
    return () => void (code[place] = code.length);
  }
  function meet() {
    if (!canNote) return;
    code.push(MEET, points, floor, depth);
    points += depth - floor + 1;
  }
  const reserve = (count: number) => {
    depth += count;
    registers = Math.max(registers, depth);
  };

  function write(node: Node): void {
    switch (node.type) {
      case 'character': return character(node.character);
      case 'set': return void code.push(SET, setOf(node.set), Number(isLeft));
      case 'sequence': return (isLeft ? node.parts.toReversed() : node.parts).forEach(write);
      case 'choice': return choice(node.ways);
      case 'group': {
        const [from, to] = isLeft ? [1, 0] : [0, 1];
        code.push(SAVE, 2 * node.number + from);
        write(node.inner);
        return void code.push(SAVE, 2 * node.number + to);
      }
      case 'repeat': return isSingle(node.inner) ? run(node) : traits.canCopy(node) ? copies(node) : counted(node);
      case 'look': return look(node);
      case 'edge': return void code.push(EDGE, Number(node.isEnd), Number(node.isOfLine));
      case 'word edge': return void code.push(WORD, setOf(node.word), Number(node.isNegative));
      case 'same': return void code.push(SAME, Number(node.isCaseBlind), Number(isLeft), node.groups.length, ...node.groups);
    }
  }

  function character(character: number) {
    // Half of a pair must not be found inside a whole one, and only a set looks at the other half.
    if (isUnicode && isSurrogate(character)) return void code.push(SET, setOf([character, character + 1]), Number(isLeft));
    const units = [...String.fromCodePoint(character)].flatMap((each) => each.split('')).map((each) => each.charCodeAt(0));
    for (const unit of isLeft ? units.reverse() : units) code.push(CHAR, unit, Number(isLeft));
  }

  function choice(ways: Node[]) {
    const ends: (() => void)[] = [];
    ways.forEach((way, i) => {
      if (i === ways.length - 1) return write(way);
      const other = fork(true);
      write(way);
      ends.push(open(JUMP));
      other();
    });
    for (const end of ends) end();
    meet();
  }

  /** Notes another way, which comes second if `isNear`, and first otherwise. */
  function fork(isNear: boolean) {
    const place = code.push(FORK, 0, Number(!isNear)) - 2;
    return (to = code.length) => void (code[place] = to);
  }

  /** One character again and again needs no more than one step, and only one note for all the places it can end at. */
  function run({ inner, least, most, isGreedy }: Node & { type: 'repeat' }) {
    const edges = inner.type === 'set' ? inner.set : inner.type === 'character' ? [inner.character, inner.character + 1] : [];
    const point = canNote && most === Infinity ? points++ : -1;
    code.push(RUN, setOf(edges), least, Math.min(most, FOREVER), Number(!isGreedy), Number(isLeft), point, -1);
    meet();
  }

  /** What a loop does each time: it forgets what the groups inside have found, and then comes the part itself. */
  function body({ inner, first, last }: Node & { type: 'repeat' }) {
    if (last >= first) code.push(CLEAR, 2 * first, 2 * last + 1);
    write(inner);
  }

  function copies(node: Node & { type: 'repeat' }) {
    const { inner, least, most, isGreedy } = node;
    const { canBeEmpty } = traits.of(inner);
    const isEndless = most === Infinity;
    if (isEndless && least > 0 && !canBeEmpty) {
      for (let i = 1; i < least; i++) body(node);
      const start = code.length;
      body(node);
      meet();
      return fork(!isGreedy)(start);
    }
    for (let i = 0; i < least; i++) body(node);
    const start = code.length;
    if (isEndless) meet();
    const ends = [];
    for (let i = least; i < (isEndless ? least + 1 : most); i++) {
      ends.push(fork(isGreedy));
      if (canBeEmpty) {
        code.push(ENTER, depth);
        reserve(1);
      }
      body(node);
      if (canBeEmpty) code.push(MOVED, --depth);
      if (isEndless) code.push(JUMP, start);
    }
    for (const end of ends) end();
    if (!isEndless) meet();
  }

  function counted(node: Node & { type: 'repeat' }) {
    const [count, could] = [depth, canNote];
    code.push(CLEAR, count, count);
    const start = code.length;
    const exit = open(TURN, count, node.least, Math.min(node.most, FOREVER), Number(!node.isGreedy));
    code.push(AGAIN, count, node.least);
    reserve(2);
    canNote = false;
    body(node);
    canNote = could;
    depth -= 2;
    code.push(MOVED, count + 1, JUMP, start);
    exit();
    meet();
  }

  function look({ inner, isBehind, isNegative }: Node & { type: 'look' }) {
    const outside = { isLeft, canNote, floor };
    [isLeft, canNote, floor] = [isBehind, !traits.of(inner).asksAgain, depth];
    const failed = canNote ? points++ : -1;
    // That it holds can be noted too, unless its groups have to be found anew each time.
    const before = code.length;
    code.push(LOOK, level, Number(isNegative), 0, failed, -1);
    levels = Math.max(levels, ++level);
    write(inner);
    level--;
    code.push(HELD, level);
    if (canNote && (isNegative || !traits.of(inner).hasGroups)) code[before + 5] = points++;
    code[before + 3] = code.length;
    ({ isLeft, canNote, floor } = outside);
  }

  write(tree);
  code.push(FOUND);

  // A run that gives back may skip all places at which the next step would fail at once.
  for (let at = 0; at < code.length; at += 1 + SIZES[code[at]] + (code[at] === SAME ? code[at + 3] : 0)) {
    if (code[at] !== RUN) continue;
    let next = at + 1 + SIZES[RUN];
    while (code[next] === MEET) next += 1 + SIZES[MEET];
    if (code[next] === CHAR) code[at + 7] = code[next + 1];
  }

  const { canBeEmpty, first } = traits.of(tree);
  return {
    code: Int32Array.from(code), sets, registers, groups, points, levels, isUnicode,
    first: canBeEmpty || !complement(first).length ? null : fast(first),
  };
}
