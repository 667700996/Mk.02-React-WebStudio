/**
 * # The fast machine
 *
 * Goes through a formula with two floats for every value, a number that is surely not above it and one that is surely not below. Each
 * step also passes on how much is known: whether there is a value everywhere in the place that is looked at, and whether it can jump.
 * Only what has a value everywhere and does not jump has to go through zero on its way from one sign to the other.
 */

import { ABOVE, AT, BELOW } from '../formula/parse.ts';
import { fractionOf } from '../numbers/fraction.ts';
import { spell } from '../numbers/fixed.ts';
import { addDown, addUp, down, floatsAround, overDown, overUp, powerDown, powerUp, rootDown, rootUp, timesDown, timesUp, up } from '../numbers/float.ts';
import { arcNear, expNear, FARTHEST, HIGHEST, LEFT, logNear, LOWEST, QUARTER, SHARE, sineNear, twoTo } from '../numbers/functions.ts';
import { LOWER, MAYBE, MIDDLE, NONE, PARTS, signsFor, signsOn, SMOOTH, SOMETHING, staysOff, throughCases, UPPER, type Frame, type Machine } from './machine.ts';
import type { Tape } from './tape.ts';

/** What is a share of itself too large, and too small. The share of a very small number is too small for a float, and one step takes its place. */
const off = (x: number) => (x ? Math.abs(x) * SHARE + Number.MIN_VALUE : 0);
const more = (x: number, extra = 0) => x + (off(x) + extra);
const less = (x: number, extra = 0) => x - (off(x) + extra);

const ANY = BELOW | AT | ABOVE;
const signsAround = (low: number, high: number) => signsOn(low < 0, low <= 0 && high >= 0, high > 0);

export function createFloats(tape: Tape, frame: Frame): Machine {
  const { steps, a, b, forks, limits, bare, asked } = tape;
  const { digits, power, column, row } = frame;
  const count = steps.length;
  const low = new Float64Array(count);
  const high = new Float64Array(count);
  const known = new Uint8Array(count);
  /** The signs of each value. They can say more than its ends, for a number near zero may have been rounded to it. */
  const bySign = new Uint8Array(count);
  const whole = Float64Array.from(tape.numbers, (value) => (value ? Number(value.over) : 0));
  const exact = tape.numbers.map((value, i) => (steps[i] === 'number' ? floatsAround(value!) : null));
  const [least, most, sure] = [new Float64Array(asked.length), new Float64Array(asked.length), new Uint8Array(asked.length)];
  const signs = new Uint8Array(asked.length);
  const place = { left: 0, top: 0, right: 0, bottom: 0 };
  const taken = new Uint8Array(count);
  /** At which quotients of nought over nought the last look came close to that point. */
  const isClose = new Uint8Array(count);

  const unit = (digits * twoTo(power)) / PARTS;
  const [firstColumn, firstRow] = [Number(column) * PARTS, Number(row) * PARTS];
  /** Where a part of a pixel lies. Up to 2⁵³ the count itself is exact, and the product is asked whether it is. */
  function ends(at: number, count: number, sign: 1 | -1): void {
    const size = firstOf(sign) + sign * count;
    const near = size * unit;
    // As long as the count needs no more bits than the width of a pixel leaves free, nothing is rounded.
    const isExact = Math.abs(size) * digits <= Number.MAX_SAFE_INTEGER;
    low[at] = Math.min(low[at], isExact ? near : down(near));
    high[at] = Math.max(high[at], isExact ? near : up(near));
  }
  const firstOf = (sign: 1 | -1) => (sign === 1 ? firstColumn : firstRow);

  /** Sets a value between the least and the greatest of four numbers. */
  function product(i: number, al: number, ah: number, bl: number, bh: number) {
    low[i] = Math.min(timesDown(al, bl), timesDown(al, bh), timesDown(ah, bl), timesDown(ah, bh));
    high[i] = Math.max(timesUp(al, bl), timesUp(al, bh), timesUp(ah, bl), timesUp(ah, bh));
  }
  /** Sets the sine of an angle, and of so many quarter turns more. */
  function sine(i: number, from: number, to: number, quarters: number) {
    low[i] = -1;
    high[i] = 1;
    if (!(from >= -FARTHEST && to <= FARTHEST)) return;
    // The quarter turns in which both ends lie. At the first of every four there is a crest, at the third a trough.
    const [first, last] = [Math.floor(from / QUARTER) + quarters, Math.floor(to / QUARTER) + quarters];
    if (last - first >= 4) return;
    const [one, other] = [sineNear(from, quarters), sineNear(to, quarters)];
    if (!turns(first, last, 1)) high[i] = Math.min(1, more(Math.max(one, other), LEFT));
    if (!turns(first, last, 3)) low[i] = Math.max(-1, less(Math.min(one, other), LEFT));
  }
  /** Whether one of the quarter turns after the first, up to the last, is this one of four. */
  const turns = (first: number, last: number, which: number) => Math.floor((last - which) / 4) > Math.floor((first - which) / 4);

  function raise(i: number, al: number, ah: number, n: number) {
    const size = Math.abs(n);
    if (size % 2 && al < 0) {
      low[i] = -powerUp(-al, size);
      high[i] = ah < 0 ? -powerDown(-ah, size) : powerUp(ah, size);
    } else {
      const [near, far] = al >= 0 ? [al, ah] : ah <= 0 ? [-ah, -al] : [0, Math.max(-al, ah)];
      low[i] = powerDown(near, size);
      high[i] = powerUp(far, size);
    }
    if (n < 0) divide(i, 1, 1, low[i], high[i], !(bySign[a[i]] & AT));
  }
  /** `isOff` says that what stands below the line is never zero, however close it comes. */
  function divide(i: number, al: number, ah: number, bl: number, bh: number, isOff: boolean) {
    if (bl > 0 || bh < 0) {
      low[i] = Math.min(overDown(al, bl), overDown(al, bh), overDown(ah, bl), overDown(ah, bh));
      high[i] = Math.max(overUp(al, bl), overUp(al, bh), overUp(ah, bl), overUp(ah, bh));
      return;
    }
    if (!isOff) known[i] = bl === 0 && bh === 0 ? NONE : Math.min(known[i], MAYBE);
    if (taken[i] === LOWER) bh = Math.min(bh, 0);
    if (taken[i] === UPPER) bl = Math.max(bl, 0);
    if (bl < 0 && bh > 0) [low[i], high[i]] = [-Infinity, Infinity];
    // Zero is only at one end, so the quotient still has a sign, and grows without end on that side alone.
    else if (bl === 0 && bh === 0) [low[i], high[i]] = [Infinity, -Infinity];
    else if (bl === 0) product(i, al, ah, overDown(1, bh), Infinity);
    else product(i, al, ah, -Infinity, overUp(1, bl));
  }

  const points = new Map([...limits].map(([i, { at }]) => [i, floatsAround(at)] as const));
  /** Nought over nought: the quotient lies where that of how both grow does. Whether that can be said here. */
  function approach(i: number): boolean {
    const limit = limits.get(i);
    isClose[i] = 0;
    if (!limit || known[a[i]] < SMOOTH || known[b[i]] < SMOOTH || (low[b[i]] === 0 && high[b[i]] === 0)) return false;
    const { by, under, letter, isNested } = limit;
    const [first, last] = points.get(i)!;
    const grows = known[under] !== NONE && (low[under] > 0 || high[under] < 0 || (isNested && !!isClose[by]));
    if (!grows || known[by] === NONE || low[letter] > first || high[letter] < last) return false;
    [low[i], high[i], known[i], isClose[i]] = [low[by], high[by], MAYBE, 1];
    return true;
  }

  function run(from: number, to: number) {
    for (let i = from; i < to; i++) {
      const [p, q] = [a[i], b[i]];
      const [al, ah, bl, bh] = [p < 0 ? 0 : low[p], p < 0 ? 0 : high[p], q < 0 ? 0 : low[q], q < 0 ? 0 : high[q]];
      known[i] = Math.min(p < 0 ? SMOOTH : known[p], q < 0 ? SMOOTH : known[q]);
      if (known[i] === NONE) continue;
      switch (steps[i]) {
        case 'number': [low[i], high[i]] = exact[i]!; break;
        case 'pi': [low[i], high[i]] = [2 * QUARTER, up(2 * QUARTER)]; break;
        case 'x':
          [low[i], high[i]] = [Infinity, -Infinity];
          ends(i, place.left, 1);
          ends(i, place.right, 1);
          break;
        case 'y':
          [low[i], high[i]] = [Infinity, -Infinity];
          ends(i, place.top, -1);
          ends(i, place.bottom, -1);
          break;
        case 'add': [low[i], high[i]] = [addDown(al, bl), addUp(ah, bh)]; break;
        case 'subtract': [low[i], high[i]] = [addDown(al, -bh), addUp(ah, -bl)]; break;
        case 'multiply': product(i, al, ah, bl, bh); break;
        case 'divide': if (!approach(i)) divide(i, al, ah, bl, bh, !(bySign[q] & AT)); break;
        case 'power': raise(i, al, ah, whole[i]); break;
        case 'root': {
          const n = whole[i];
          if (n % 2) [low[i], high[i]] = [al < 0 ? -rootUp(-al, n) : rootDown(al, n), ah < 0 ? -rootDown(-ah, n) : rootUp(ah, n)];
          else if (ah < 0) known[i] = NONE;
          else {
            if (al < 0) known[i] = Math.min(known[i], MAYBE);
            [low[i], high[i]] = [rootDown(Math.max(0, al), n), rootUp(ah, n)];
          }
          break;
        }
        case 'exp':
          low[i] = al < LOWEST ? 0 : less(expNear(Math.min(al, HIGHEST)));
          high[i] = ah > HIGHEST ? Infinity : more(expNear(Math.max(ah, LOWEST)));
          break;
        case 'log':
          if (ah <= 0) known[i] = NONE;
          else {
            if (al <= 0 && bySign[p] !== ABOVE) known[i] = Math.min(known[i], MAYBE);
            low[i] = al <= 0 ? -Infinity : less(logNear(Math.min(al, Number.MAX_VALUE)));
            high[i] = ah === Infinity ? ah : more(logNear(ah));
          }
          break;
        case 'sin': sine(i, al, ah, 0); break;
        case 'cos': sine(i, al, ah, 1); break;
        case 'atan': [low[i], high[i]] = [less(arcNear(al)), more(arcNear(ah))]; break;
        case 'abs': [low[i], high[i]] = al >= 0 ? [al, ah] : ah <= 0 ? [-ah, -al] : [0, Math.max(-al, ah)]; break;
        case 'floor':
          [low[i], high[i]] = [Math.floor(al), Math.floor(ah)];
          if (low[i] === high[i]) break;
          known[i] = Math.min(known[i], SOMETHING);
          if (high[i] - low[i] === 1) {
            if (taken[i] === LOWER) high[i] = low[i];
            if (taken[i] === UPPER) low[i] = high[i];
          }
          break;
        case 'sign':
          [low[i], high[i]] = [Math.sign(al), Math.sign(ah)];
          if (low[i] === high[i]) break;
          known[i] = Math.min(known[i], SOMETHING);
          if (taken[i] === LOWER) high[i] = low[i];
          if (taken[i] === UPPER) low[i] = high[i];
          if (taken[i] === MIDDLE) [low[i], high[i]] = [0, 0];
          break;
        case 'side': [low[i], high[i]] = [al < 0 ? -1 : 1, al < 0 && ah <= 0 ? -1 : 1]; break;
        case 'min': [low[i], high[i]] = [Math.min(al, bl), Math.min(ah, bh)]; break;
        case 'max': [low[i], high[i]] = [Math.max(al, bl), Math.max(ah, bh)];
      }
      // Two infinite ends can leave no number at all. Then nothing is known.
      if (Number.isNaN(low[i])) low[i] = -Infinity;
      if (Number.isNaN(high[i])) high[i] = Infinity;
      bySign[i] = signsAround(low[i], high[i]) & (staysOff(steps[i], bySign[p], bySign[q], whole[i]) ? BELOW | ABOVE : ANY);
    }
  }

  const range = { low: 0, high: 0 };
  /** The most that a term can change on the way from the middle of the place to its edge, along one axis. */
  function change(slope: number, from: number, to: number, middle: number) {
    [range.low, range.high] = [0, 0];
    if (slope < 0) return true;
    if (known[slope] === NONE) return false;
    const [back, on] = [addDown(from, -middle), addUp(to, -middle)];
    range.low = Math.min(timesDown(low[slope], on), timesDown(high[slope], back));
    range.high = Math.max(timesUp(high[slope], on), timesUp(low[slope], back));
    return true;
  }

  const signsOf = (at: number) => signsFor(known[at], bySign[at]);

  return {
    tape,
    frame,
    look(left, top, right, bottom) {
      Object.assign(place, { left, top, right, bottom });
      run(0, bare);
      asked.forEach(({ at }, term) => {
        [least[term], most[term], sure[term]] = [low[at], high[at], known[at]];
        signs[term] = signsOf(at);
      });
    },
    sharpen() {
      const { left, top, right, bottom } = place;
      run(bare, count);
      const growth = asked.map(({ alongX, alongY }, term) => {
        if (sure[term] < SMOOTH) return null;
        const [u, v] = [(left + right) / 2, (top + bottom) / 2];
        const [x, y] = [(firstColumn + u) * unit, (firstRow - v) * unit];
        if (!change(alongX, down((firstColumn + left) * unit), up((firstColumn + right) * unit), x)) return null;
        const [backX, onX] = [range.low, range.high];
        if (!change(alongY, down((firstRow - bottom) * unit), up((firstRow - top) * unit), y)) return null;
        return [addDown(backX, range.low), addUp(onX, range.high)];
      });
      // Half a part is no place of its own, so the middle is one that is next to it.
      const [u, v] = [Math.floor((left + right) / 2), Math.floor((top + bottom) / 2)];
      Object.assign(place, { left: u, right: Math.ceil((left + right) / 2), top: v, bottom: Math.ceil((top + bottom) / 2) });
      run(0, bare);
      Object.assign(place, { left, top, right, bottom });
      growth.forEach((by, term) => {
        if (!by || Number.isNaN(by[0] + by[1])) return;
        least[term] = Math.max(least[term], addDown(low[asked[term].at], by[0]));
        most[term] = Math.min(most[term], addUp(high[asked[term].at], by[1]));
        signs[term] &= signsFor(sure[term], signsAround(least[term], most[term]));
      });
    },
    fork() {
      const before = Uint8Array.from(signs);
      signs.fill(0);
      throughCases(forks, taken, () => {
        run(0, bare);
        asked.forEach(({ at }, term) => (signs[term] |= signsOf(at)));
      });
      before.forEach((was, term) => (signs[term] &= was));
    },
    signs: (term) => signs[term],
    spell: (term) => [endOf(least[term], false), endOf(most[term], true)],
  };
}

/** A float as people write it, with a few digits and rounded outwards. */
function endOf(value: number, high: boolean): string {
  if (!Number.isFinite(value)) return high ? '∞' : '−∞';
  const { over, under } = fractionOf(value);
  return spell(over, under.toString(2).length - 1, high);
}
