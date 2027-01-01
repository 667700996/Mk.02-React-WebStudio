/**
 * # Days, and how they are counted
 *
 * A date is one number: the milliseconds since the beginning of 1970. Everything else, the year and the month and the weekday, is worked out
 * from it each time, and there is a small piece of arithmetic behind that. It pretends that a year begins in March. Then the day that is
 * only there now and then comes last, the lengths of the months repeat every five, and 400 years are always the same number of days.
 *
 * Two things differ from the page around it, so that a program does the same whenever and wherever it runs. The clock is that of the
 * machine, which stands at the beginning of 2026 until the program waits for something. And it is the same time everywhere: no zone, no summer.
 */

import { nameOf, toNumber, toSimple, toText } from '../convert.ts';
import type { Machine, Method } from '../frame.ts';
import { CONFIGURABLE, HIDDEN, isCallable, Obj, type Value } from '../values.ts';
import { localDate, timeNow } from './locale.ts';

const DAY = 86_400_000;
/** How long an hour, a minute, a second and a millisecond are. */
const UNITS = [3_600_000, 60_000, 1000, 1];
/** Nothing further away than this from 1970 is a date. */
const FURTHEST = 8.64e15;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** From one 1 March to that of 400 years later, and from 1 March of the year 0 to the beginning of 1970. */
const [ERA, EPOCH] = [146_097, 719_468];

/** The number of the first day of a month. The month may be any whole number, and then lies in another year. */
export function dayOf(year: number, month: number): number {
  // Counted from March, January and February belong to the year before.
  const since = (((month - 2) % 12) + 12) % 12;
  const from = year + Math.floor((month - 2) / 12);
  const days = Math.floor((153 * since + 2) / 5);
  return 365 * from + Math.floor(from / 4) - Math.floor(from / 100) + Math.floor(from / 400) + days - EPOCH;
}

/** And back: which year, month and day of the month a day is. */
export function dateOf(day: number): [year: number, month: number, date: number] {
  const from = day + EPOCH;
  const era = Math.floor(from / ERA);
  const inEra = from - era * ERA;
  const year = Math.floor((inEra - Math.floor(inEra / 1460) + Math.floor(inEra / 36_524) - Math.floor(inEra / (ERA - 1))) / 365);
  const inYear = inEra - (365 * year + Math.floor(year / 4) - Math.floor(year / 100));
  const since = Math.floor((5 * inYear + 2) / 153);
  const month = (since + 2) % 12;
  return [year + era * 400 + (month < 2 ? 1 : 0), month, inYear - Math.floor((153 * since + 2) / 5) + 1];
}

/** Year, month, date, hour, minute, second and millisecond. */
function partsOf(time: number): number[] {
  const day = Math.floor(time / DAY);
  let left = time - day * DAY;
  const clock = UNITS.map((unit) => {
    const count = Math.floor(left / unit);
    left -= count * unit;
    return count;
  });
  return [...dateOf(day), ...clock];
}
const weekdayOf = (time: number) => (((Math.floor(time / DAY) + 4) % 7) + 7) % 7;

/** The other way round. Every part may be too large or below zero, and what is missing is the least there is. NaN if it is no date. */
function timeOf(parts: readonly number[]): number {
  const [year, month, date = 1, ...clock] = parts.map((part) => (Number.isFinite(part) ? Math.trunc(part) : NaN));
  // Beyond this the days could no longer be counted one by one.
  const first = Math.abs(year) < 1e9 && Math.abs(month) < 1e9 ? dayOf(year, month) : NaN;
  return clipped((first + date - 1) * DAY + clock.reduce((sum, count, i) => sum + count * UNITS[i], 0));
}
const clipped = (time: number) => (Math.abs(time) <= FURTHEST ? Math.trunc(time) + 0 : NaN);
/** A year with two digits is one of the last century. */
const fullYear = (year: number) => (Math.trunc(year) >= 0 && Math.trunc(year) <= 99 ? 1900 + Math.trunc(year) : year);

const padded = (value: number, length = 2) => String(value).padStart(length, '0');
const zone = (sign: string, hours: string, minutes = '0') => (sign === '-' ? 1 : -1) * (Number(hours) * 60 + Number(minutes)) * 60_000;

/** The digits behind the point of a second. What comes after the third is dropped. */
const thousandths = (digits: string) => Number(digits.slice(0, 3).padEnd(3, '0'));

const ISO = /^(\d{4}|[+-]\d{6})(?:-(\d\d)(?:-(\d\d))?)?(?:T(\d\d):(\d\d)(?::(\d\d)(?:\.(\d+))?)?(?:(Z)|([+-])(\d\d):(\d\d))?)?$/;

/** A date as a text. First in the form of the standard, then in the forms that people write, as far as browsers agree on them. */
export function parseDate(text: string): number {
  const found = ISO.exec(text.trim());
  if (!found) return parseLoosely(text);
  const [, year, month = '1', date = '1', hour = '0', minute = '0', second = '0', rest = '', , sign, hours, minutes] = found;
  const parts = [year, month, date, hour, minute, second].map(Number);
  // The day of a month may be up to 31 in all of them, and then runs over into the next.
  const isWrong = year === '-000000' || parts[1] < 1 || parts[1] > 12 || parts[2] < 1 || parts[2] > 31 || parts[4] > 59 || parts[5] > 59
    || parts[3] > 24 || (parts[3] === 24 && (parts[4] > 0 || parts[5] > 0 || Number(rest) > 0)) || Number(hours ?? 0) > 23 || Number(minutes ?? 0) > 59;
  if (isWrong) return NaN;
  const time = timeOf([parts[0], parts[1] - 1, ...parts.slice(2), thousandths(rest)]);
  return clipped(sign ? time + zone(sign, hours, minutes) : time);
}

/**
 * Such as `1 Jan 2026 10:00 GMT+0200`, `January 1, 2026 1:30 PM` and `1/31/2026`, with a zone as a number or as GMT. The time of day has to be
 * one: where V8 drops the minutes of 23:60 and reads on, this is no date. Zones with names, such as PST, are not known here.
 */
function parseLoosely(text: string): number {
  const isDay = (number: number) => number >= 1 && number <= 31;
  const numbers: number[] = [];
  let named = -1;
  let clock: number[] | null = null;
  let shift = 0;
  const words = /\(.*?\)|(\d+):(\d\d)(?::(\d\d)(?:\.(\d+))?)?|([+-])(\d\d):?(\d\d)(?!\d)|(\d+)|([a-z]+)|[\s,./]+|-|(.)/gi;
  for (const [, hour, minute, second = '0', rest = '', sign, hours, minutes, number, word, other] of text.matchAll(words)) {
    if (other) return NaN;
    if (hour) clock = [Number(hour), Number(minute), Number(second), thousandths(rest)];
    else if (sign && clock) shift = zone(sign, hours, minutes);
    // What looks like a zone before the time of day is the year of a date with dashes.
    else if (sign || number) numbers.push(Number(number ?? hours + minutes));
    else if (/^[ap]m$/i.test(word)) {
      if (!clock || clock[0] > 12) return NaN;
      clock[0] = (clock[0] % 12) + (/^p/i.test(word) ? 12 : 0);
    } else if (word) {
      const month = MONTHS.findIndex((each) => each.toLowerCase() === word.slice(0, 3).toLowerCase());
      if (month >= 0) named = month;
      // The name of a weekday says nothing new, and neither does any other word that stands in front.
      else if (numbers.length && !/^(gmt|utc?|z)$/i.test(word)) return NaN;
    }
  }
  if (!numbers.length || numbers.length > 3) return NaN;
  // Whatever cannot be a day is the year, and what was left out is 1.
  const [first, second, third] = [...numbers, 1, 1];
  const [year, month, date] = named >= 0 ? (isDay(first) ? [second, named, first] : [first, named, second])
    : isDay(first) ? [third, first - 1, second] : [first, second - 1, third];
  const [hour, minute, seconds] = clock ?? [0, 0, 0];
  const isLate = hour > 24 || (hour === 24 && clock!.some((part, i) => i > 0 && part > 0));
  if (month < 0 || month > 11 || !isDay(date) || minute > 59 || seconds > 59 || isLate) return NaN;
  return clipped(timeOf([year < 50 ? 2000 + year : fullYear(year), month, date, ...(clock ?? [])]) + shift);
}

const signed = (year: number, length: number) => (year < 0 ? '-' : '') + padded(Math.abs(year), length);
/** The ways in which a date is written, for a time that is one. */
const WRITTEN = {
  toDateString(time: number) {
    const [year, month, date] = partsOf(time);
    return `${WEEKDAYS[weekdayOf(time)]} ${MONTHS[month]} ${padded(date)} ${signed(year, 4)}`;
  },
  toTimeString: (time: number) => `${partsOf(time).slice(3, 6).map((part) => padded(part)).join(':')} GMT+0000 (Coordinated Universal Time)`,
  toString: (time: number): string => `${WRITTEN.toDateString(time)} ${WRITTEN.toTimeString(time)}`,
  toUTCString(time: number) {
    const [year, month, date, ...clock] = partsOf(time);
    const day = `${WEEKDAYS[weekdayOf(time)]}, ${padded(date)} ${MONTHS[month]} ${signed(year, 4)}`;
    return `${day} ${clock.slice(0, 3).map((part) => padded(part)).join(':')} GMT`;
  },
};
function isoOf(time: number): string {
  const [year, month, date, hour, minute, second, rest] = partsOf(time);
  const long = year < 0 || year > 9999 ? (year < 0 ? '-' : '+') + padded(Math.abs(year), 6) : padded(year, 4);
  return `${long}-${padded(month + 1)}-${padded(date)}T${padded(hour)}:${padded(minute)}:${padded(second)}.${padded(rest, 3)}Z`;
}

/** The parts by the names that the methods give them, in the order in which they are kept. */
const PARTS = ['FullYear', 'Month', 'Date', 'Hours', 'Minutes', 'Seconds', 'Milliseconds'];
/** Where the clock begins among them. Whoever sets a part may set those behind it as well, but not across this. */
const CLOCK = 3;

export function addDates(machine: Machine) {
  const line = (machine.realm.Date = new Obj(machine.realm.object));
  const now = () => clipped(timeNow(machine));
  const isDate = (value: Value): value is Obj => value instanceof Obj && value.kind === 'Date';
  const dated = (self: Value): Obj & { inner: number } => (isDate(self) ? (self as Obj & { inner: number }) : machine.fail('TypeError', 'this is not a Date object.'));
  const numbers = (args: readonly Value[]) => args.map((value) => toNumber(machine, value));
  const fromParts = ([year, month = 0, ...rest]: number[]) => timeOf([fullYear(year), month, ...rest]);

  machine.offer('Date', 7, line, (_, __, args, target) => {
    if (!target) return WRITTEN.toString(now());
    let time = now();
    if (args.length > 1) time = fromParts(numbers(args.slice(0, 7)));
    else if (args.length) {
      const simple = isDate(args[0]) ? (args[0].inner as number) : toSimple(machine, args[0]);
      time = typeof simple === 'string' ? parseDate(simple) : clipped(toNumber(machine, simple));
    }
    const made = new Obj(machine.lineOf(target, line), 'Date');
    made.inner = time;
    return made;
  }, {
    now: [0, now],
    parse: [1, (_, __, [text]) => parseDate(toText(machine, text))],
    UTC: [7, (_, __, args) => fromParts(args.length ? numbers(args.slice(0, 7)) : [NaN])],
  });

  const reading = (read: (time: number) => Value): Method => [0, (_, self) => {
    const { inner } = dated(self);
    return Number.isNaN(inner) ? NaN : read(inner);
  }];
  /** Puts other numbers in the place of some parts, beginning with the one at `from`. */
  const writing = (from: number, most: number, turn = (part: number) => part): Method => [most, (_, self, args) => {
    const date = dated(self);
    const time = date.inner;
    const given = args.length ? numbers(args.slice(0, most)) : [NaN];
    // Only a year can make a date of something that is none.
    if (Number.isNaN(time) && from > 0) return NaN;
    const parts = partsOf(time || 0);
    given.forEach((part, i) => (parts[from + i] = i ? part : turn(part)));
    return (date.inner = timeOf(parts));
  }];
  for (const zone of ['', 'UTC']) {
    PARTS.forEach((name, i) => machine.equip(line, {
      [`get${zone}${name}`]: reading((time) => partsOf(time)[i]),
      [`set${zone}${name}`]: writing(i, (i < CLOCK ? CLOCK : PARTS.length) - i),
    }));
    machine.equip(line, { [`get${zone}Day`]: reading(weekdayOf) });
  }
  machine.equip(line, {
    getTime: reading((time) => time),
    valueOf: reading((time) => time) as Method,
    getTimezoneOffset: reading(() => 0),
    getYear: reading((time) => partsOf(time)[0] - 1900),
    setYear: writing(0, 1, fullYear),
    setTime: [1, (_, self, [value]) => {
      const date = dated(self);
      return (date.inner = clipped(toNumber(machine, value)));
    }],
    toISOString: [0, (_, self) => {
      const { inner } = dated(self);
      return Number.isNaN(inner) ? machine.fail('RangeError', 'Invalid time value') : isoOf(inner);
    }],
    toJSON: [1, (_, self) => {
      const from = machine.objectOf(self);
      const simple = toSimple(machine, from, 'number');
      return typeof simple === 'number' && !Number.isFinite(simple) ? null : machine.call(from.get(machine, 'toISOString'), from, []);
    }],
  });
  for (const [name, write] of Object.entries(WRITTEN)) {
    machine.equip(line, { [name]: [0, (_, self) => {
      const { inner } = dated(self);
      return Number.isNaN(inner) ? 'Invalid Date' : write(inner);
    }] });
  }
  line.put('toGMTString', line.own('toUTCString')!.value, HIDDEN);
  for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
    machine.equip(line, { [name]: [0, (_, self, [places, options]) => localDate(machine, dated(self).inner, name, places, options)] });
  }

  line.put(Symbol.toPrimitive, machine.native('[Symbol.toPrimitive]', 1, (_, self, [hint]) => {
    if (!(self instanceof Obj)) return machine.fail('TypeError', `Date.prototype[Symbol.toPrimitive] called on ${nameOf(self)}`);
    if (hint !== 'string' && hint !== 'default' && hint !== 'number') return machine.fail('TypeError', `Invalid hint: ${nameOf(hint)}`);
    for (const name of hint === 'number' ? ['valueOf', 'toString'] : ['toString', 'valueOf']) {
      const turn = self.get(machine, name);
      const given = isCallable(turn) ? machine.call(turn, self, []) : self;
      if (!(given instanceof Obj)) return given;
    }
    return machine.fail('TypeError', 'Cannot convert object to primitive value');
  }), CONFIGURABLE);
}
