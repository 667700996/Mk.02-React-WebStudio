/**
 * # Going through a text
 *
 * The matcher takes the steps of a pattern and always tries the way that comes first. Whatever else could be done is laid on a pile,
 * together with every register that it changes, and when it cannot go on it takes from the top: registers get back what they held, until
 * there is another way to try. The pile is a long array of its own, in threes, so no text is too long for the stack of the page.
 *
 * ## Why it comes to an end
 *
 * `^(a+)+$` can cut thirty letters into pieces in half a billion ways, and if a b follows, all of them fail. But the future of a search
 * depends only on the step and on the place in the text, apart from what the compiler has taken care of. So once everything from such a
 * pair has been tried in vain it can be written down, and whoever comes there again turns back at once. Each pair is gone through no
 * more than once, and the work grows with the length of the text times that of the pattern.
 *
 * The note is written when its own mark comes off the pile, and not before. Everything above a mark was laid there after the pair was
 * reached, so at that moment all of it has failed. Inside a lookaround this matters most: when it holds, its part of the pile is thrown
 * away with the marks in it, and about those pairs nothing is claimed. So one that holds at many places is gone through at each of them,
 * which is the only way in which the work can still grow with the square of the text. Notes stay true for the whole text, also when the
 * search starts again one character later. They cost time, so they begin only after a search has taken more steps than an easy one would.
 *
 * Patterns that ask for what a group has found cannot be helped like this, and neither can what is inside a loop with a very large count.
 * For them there is a number of steps after which the search gives up.
 */

import {
  AGAIN, CHAR, CLEAR, EDGE, ENTER, FORK, FOREVER, FOUND, HELD, JUMP, LOOK, LOW, MEET, MOVED, RUN, SAME, SAVE, SET, TURN, WORD,
  type FastSet, type Program,
} from './compile.ts';
import { isSameLetter } from './letters.ts';
import { has } from './sets.ts';

/** The search was given up. Whether there is a match is not known. */
export class TooManySteps extends Error {}

/** What may lie on the pile apart from a step to go on with: an old register, a mark, a lookaround. Further down, marks for a whole run. */
const [OLD, MARK, LOOKING, MARKS] = [-1, -2, -3, -4];
/** In place of a number that only a run has. */
const WHOLE = -1;
/** The most that one step lays on the pile, except for CLEAR. */
const ROOM = 12;
const LARGEST = 2 ** 26;
/** Bits for notes. */
const MOST_NOTES = 2 ** 31 - 32;

/** All searches share one pile, since none of them can begin while another is at work. */
let pile: Int32Array = new Int32Array(1 << 10);

function longer(): Int32Array {
  if (pile.length >= LARGEST) throw new TooManySteps('The pattern has more ways open than can be kept');
  const next = new Int32Array(pile.length * 2);
  next.set(pile);
  return (pile = next);
}

/** Lays three numbers on the pile, and says how high it is then. */
function lay(row: Int32Array, top: number, what: number, a: number, b: number): number {
  row[top] = what;
  row[top + 1] = a;
  row[top + 2] = b;
  return top + 3;
}

const isHigh = (unit: number) => (unit & 0xfc00) === 0xd800;
const isLow = (unit: number) => (unit & 0xfc00) === 0xdc00;

export type Matcher = {
  /** Where the match and each group begin and end, in pairs, with −1 for a group that took no part. Null if there is none. */
  search(text: string, at: number, isFixed: boolean): Int32Array | null;
  /** How many steps the last search took, and every character that a run went over counts as one. */
  steps: number;
};

export function createMatcher(program: Program, budget: number, patience?: number): Matcher {
  const { code, sets, groups, points, levels, isUnicode, first } = program;
  const registers: Int32Array = new Int32Array(program.registers);
  /** For every lookaround that is at work, how high the pile was. */
  const heights = new Int32Array(levels);
  let text = '';
  let length = 0;
  let steps = 0;
  let notes: Int32Array | null = null;
  /** After how many steps notes are begun. */
  let noted = 0;

  const isIn = ({ low, edges }: FastSet, character: number) => (character < LOW ? low[character] === 1 : has(edges, character));

  /** Whether a place lies between the halves of a character. */
  const isInPair = (at: number) => at > 0 && at < length && isLow(text.charCodeAt(at)) && isHigh(text.charCodeAt(at - 1));
  /** The place behind the character at `at`, or before the one that ends there, if it is in the set. Otherwise −1. */
  function past(set: FastSet, at: number, isLeft: number): number {
    if (isLeft) {
      if (at === 0) return -1;
      const unit = text.charCodeAt(at - 1);
      if (isUnicode && isInPair(at - 1)) return isIn(set, text.codePointAt(at - 2)!) ? at - 2 : -1;
      return isIn(set, unit) ? at - 1 : -1;
    }
    if (at >= length) return -1;
    const unit = text.charCodeAt(at);
    if (isUnicode && isInPair(at + 1)) return isIn(set, text.codePointAt(at)!) ? at + 2 : -1;
    return isIn(set, unit) ? at + 1 : -1;
  }
  /** One character further, whatever it is. */
  function over(at: number, isLeft: boolean): number {
    const way = isLeft ? -1 : 1;
    return at + (isUnicode && isInPair(at + way) ? 2 * way : way);
  }

  const isNoted = (point: number, at: number) => {
    const bit = point * (length + 1) + at;
    return (notes![bit >>> 5] & (1 << (bit & 31))) !== 0;
  };
  const note = (point: number, at: number) => {
    const bit = point * (length + 1) + at;
    notes![bit >>> 5] |= 1 << (bit & 31);
  };

  /** How far a run comes. It stops where it has gone on before in vain, if `point` says what that is called. */
  function stretch(set: FastSet, at: number, most: number, isLeft: number, point: number): number {
    const { low } = set;
    for (let i = 0; i < most; i++) {
      const unit = isLeft || at >= length ? LOW : text.charCodeAt(at);
      const next = unit >= LOW ? past(set, at, isLeft) : low[unit] ? at + 1 : -1;
      if (next < 0 || (point >= 0 && isNoted(point, next))) break;
      at = next;
    }
    return at;
  }

  const isLineEnd = (unit: number) => unit === 10 || unit === 13 || unit === 0x2028 || unit === 0x2029;
  const isWord = (set: FastSet, at: number) => at >= 0 && at < length && isIn(set, text.charCodeAt(at));

  /** The place after what a group has found, if that is there once more. */
  function again(from: number, to: number, at: number, isLeft: boolean, isCaseBlind: boolean): number {
    const end = isLeft ? at - (to - from) : at + (to - from);
    if (end < 0 || end > length) return -1;
    const start = Math.min(at, end);
    if (!isUnicode && !isCaseBlind) return text.startsWith(text.slice(from, to), start) ? end : -1;
    // In whole characters half of a pair is not the same as the half of another.
    if (isUnicode && isInPair(end)) return -1;
    for (let i = 0; i < to - from;) {
      const a = isUnicode ? text.codePointAt(from + i)! : text.charCodeAt(from + i);
      const b = isUnicode ? text.codePointAt(start + i)! : text.charCodeAt(start + i);
      if (isCaseBlind ? !isSameLetter(a, b, isUnicode) : a !== b) return -1;
      i += a > 0xffff ? 2 : 1;
    }
    return end;
  }

  /** Tries to find a match that begins here. */
  function matches(start: number): boolean {
    let pc = 0;
    let at = start;
    let top = 0;
    let row = pile;
    registers[0] = start;
    for (;;) {
      if (++steps > budget) throw new TooManySteps(`The pattern was given up after ${budget} steps`);
      if (top + ROOM > row.length) row = longer();
      const step = code[pc];
      if (step === CHAR) {
        const isLeft = code[pc + 2];
        const place = at - isLeft;
        if (place >= 0 && place < length && text.charCodeAt(place) === code[pc + 1]) {
          at += 1 - 2 * isLeft;
          pc += 3;
          continue;
        }
      } else if (step === SET) {
        const next = past(sets[code[pc + 1]], at, code[pc + 2]);
        if (next >= 0) {
          at = next;
          pc += 3;
          continue;
        }
      } else if (step === FORK) {
        const isFar = code[pc + 2];
        top = lay(row, top, isFar ? pc + 3 : code[pc + 1], at, WHOLE);
        pc = isFar ? code[pc + 1] : pc + 3;
        continue;
      } else if (step === JUMP) {
        pc = code[pc + 1];
        continue;
      } else if (step === MEET) {
        if (!notes) {
          pc += 4;
          continue;
        }
        // How many of the loops around have moved since they began their turn.
        const floor = code[pc + 2];
        let moved = code[pc + 3];
        while (moved > floor && registers[moved - 1] === at) moved--;
        const point = code[pc + 1] + moved - floor;
        if (!isNoted(point, at)) {
          top = lay(row, top, MARK, point, at);
          pc += 4;
          continue;
        }
      } else if (step === RUN) {
        const set = sets[code[pc + 1]];
        const least = code[pc + 2];
        const isLeft = code[pc + 5];
        const point = notes ? code[pc + 6] : -1;
        /** Where it may end at the earliest. */
        let nearest = at;
        for (let i = 0; i < least && nearest >= 0; i++) nearest = past(set, nearest, isLeft);
        if (nearest >= 0 && (least === 0 || point < 0 || !isNoted(point, nearest))) {
          if (code[pc + 4]) {
            at = nearest;
            top = lay(row, top, pc, at, least);
          } else {
            const from = least ? nearest : at + 1 - 2 * isLeft;
            at = stretch(set, nearest, code[pc + 3] - least, isLeft, point);
            steps += Math.abs(at - nearest);
            if (at !== nearest) {
              if (point >= 0) top = lay(row, top, MARKS - pc, from, at);
              top = lay(row, top, pc, at, nearest);
            }
          }
          pc += 8;
          continue;
        }
      } else if (step === SAVE || step === ENTER) {
        const register = code[pc + 1];
        top = lay(row, top, OLD, register, registers[register]);
        registers[register] = at;
        pc += 2;
        continue;
      } else if (step === CLEAR) {
        const to = code[pc + 2];
        for (let register = code[pc + 1]; register <= to; register++) {
          if (registers[register] < 0) continue;
          if (top + 2 * ROOM > row.length) row = longer();
          top = lay(row, top, OLD, register, registers[register]);
          registers[register] = -1;
        }
        pc += 3;
        continue;
      } else if (step === MOVED) {
        if (registers[code[pc + 1]] !== at) {
          pc += 2;
          continue;
        }
      } else if (step === EDGE) {
        const isEnd = code[pc + 1];
        if (at === (isEnd ? length : 0) || (code[pc + 2] && isLineEnd(text.charCodeAt(isEnd ? at : at - 1)))) {
          pc += 3;
          continue;
        }
      } else if (step === WORD) {
        const word = sets[code[pc + 1]];
        if ((isWord(word, at - 1) === isWord(word, at)) === (code[pc + 2] === 1)) {
          pc += 3;
          continue;
        }
      } else if (step === LOOK) {
        const isNegative = code[pc + 2] === 1;
        const fails = notes !== null && code[pc + 4] >= 0 && isNoted(code[pc + 4], at);
        const holds = notes !== null && code[pc + 5] >= 0 && isNoted(code[pc + 5], at);
        if (!fails && !holds) {
          heights[code[pc + 1]] = top;
          top = lay(row, top, LOOKING, pc, at);
          pc += 6;
          continue;
        }
        if (isNegative === fails) {
          pc = code[pc + 3];
          continue;
        }
      } else if (step === HELD) {
        // What was still open inside is given up. Registers must be able to go back to what they were before it began.
        const height = heights[code[pc + 1]];
        const look = row[height + 1];
        const before = row[height + 2];
        if (notes && code[look + 5] >= 0) note(code[look + 5], before);
        if (code[look + 2]) {
          while (top > height) {
            top -= 3;
            if (row[top] === OLD) registers[row[top + 1]] = row[top + 2];
          }
        } else {
          let kept = height;
          for (let i = height; i < top; i += 3) if (row[i] === OLD) kept = lay(row, kept, OLD, row[i + 1], row[i + 2]);
          top = kept;
          at = before;
          pc = code[look + 3];
          continue;
        }
      } else if (step === SAME) {
        const groupsEnd = pc + 4 + code[pc + 3];
        let found = at;
        for (let i = pc + 4; i < groupsEnd; i++) {
          const from = registers[2 * code[i]];
          const to = registers[2 * code[i] + 1];
          if (from >= 0 && to >= 0) found = again(from, to, at, code[pc + 2] === 1, code[pc + 1] === 1);
        }
        if (found >= 0) {
          steps += Math.abs(found - at);
          at = found;
          pc = groupsEnd;
          continue;
        }
      } else if (step === TURN) {
        const done = registers[code[pc + 1]] + 1;
        const exit = code[pc + 5];
        const canLeave = done >= code[pc + 2];
        const canStay = done < code[pc + 3] || code[pc + 3] === FOREVER;
        const leaves = canLeave && (code[pc + 4] === 1 || !canStay);
        if (canLeave && canStay) top = lay(row, top, leaves ? pc + 6 : exit, at, WHOLE);
        pc = leaves ? exit : pc + 6;
        continue;
      } else if (step === AGAIN) {
        const register = code[pc + 1];
        const done = registers[register] + 1;
        top = lay(row, top, OLD, register, done - 1);
        top = lay(row, top, OLD, register + 1, registers[register + 1]);
        registers[register] = done;
        // A turn that has to be taken may leave everything where it is.
        registers[register + 1] = done < code[pc + 2] ? -1 : at;
        pc += 3;
        continue;
      } else if (step === FOUND) {
        registers[1] = at;
        return true;
      }

      // It cannot go on like this, so the last thing that was left open is taken up.
      if (!notes && steps > noted) notes = new Int32Array(Math.ceil((points * (length + 1)) / 32));
      for (;;) {
        if (top === 0) return false;
        top -= 3;
        const what = row[top];
        const a = row[top + 1];
        const b = row[top + 2];
        if (what === OLD) registers[a] = b;
        else if (what === MARK) note(a, b);
        else if (what === LOOKING) {
          if (notes && code[a + 4] >= 0) note(code[a + 4], b);
          if (!code[a + 2]) continue;
          at = b;
          pc = code[a + 3];
          break;
        } else if (what <= MARKS) {
          const point = code[MARKS - what + 6];
          for (let place = Math.min(a, b); place <= Math.max(a, b); place++) note(point, place);
        } else if (b === WHOLE) {
          pc = what;
          at = a;
          break;
        } else if (code[what + 4]) {
          // A run that wants little takes one more.
          const point = code[what + 6];
          at = b < code[what + 3] ? past(sets[code[what + 1]], a, code[what + 5]) : -1;
          if (at < 0 || (notes && point >= 0 && isNoted(point, at))) continue;
          if (notes && point >= 0) top = lay(row, top, MARK, point, at);
          top = lay(row, top, what, at, b + 1);
          pc = what + 8;
          break;
        } else {
          // A run that wants much gives one back, or as many as it takes until the next step fits.
          const isLeft = code[what + 5];
          const next = code[what + 7];
          at = over(a, !isLeft);
          while (next >= 0 && at !== b && text.charCodeAt(at - isLeft) !== next) {
            at = over(at, !isLeft);
            steps++;
          }
          if (at !== b) top = lay(row, top, what, at, b);
          pc = what + 8;
          break;
        }
      }
    }
  }

  /** The next place where a match can begin, as far as its first character tells. */
  function beginning(at: number): number {
    if (!first) return at;
    const { low } = first;
    for (; at < length; at = over(at, false)) {
      while (at < length && text.charCodeAt(at) < LOW && !low[text.charCodeAt(at)]) at++;
      if (past(first, at, 0) >= 0) return at;
    }
    return length + 1;
  }

  const matcher: Matcher = {
    steps: 0,
    search(whole, from, isFixed) {
      [text, length, steps, notes] = [whole, whole.length, 0, null];
      noted = points && points * (length + 1) < MOST_NOTES ? patience ?? 8 * length + 1000 : Infinity;
      registers.fill(-1);
      try {
        const start = isUnicode && isInPair(from) ? from - 1 : from;
        for (let at = beginning(start); at <= length; at = beginning(over(at, false))) {
          if (isFixed && at > start) return null;
          if (matches(at)) return registers.slice(0, 2 * groups + 2);
        }
        return null;
      } finally {
        matcher.steps = steps;
        // Neither the text nor a pile that has grown out of all proportion is to be kept.
        [text, notes] = ['', null];
        if (pile.length > 1 << 20) pile = new Int32Array(1 << 10);
      }
    },
  };
  return matcher;
}
