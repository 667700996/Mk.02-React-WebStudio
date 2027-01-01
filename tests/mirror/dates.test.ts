/**
 * Dates, held against those of the host. The days and years are also held against a calendar that is walked through day by day, which knows
 * nothing but how long a month is. For the rest the same text is run by the machine and by the host, and both have to say the same. The
 * host is told to live without a time zone, as the machine does.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createMachine } from '../../src/mirror/machine/builtins/all.ts';
import { addDates, dateOf, dayOf } from '../../src/mirror/machine/builtins/dates.ts';
import { addLocale } from '../../src/mirror/machine/builtins/locale.ts';
import { createProgram } from '../../src/mirror/machine/program.ts';
import { forAll, type Gen } from '../support/property.ts';

process.env.TZ = 'UTC';

const shown = (value: unknown) => (typeof value === 'object' && value ? 'object' : typeof value === 'function' ? 'function'
  : Object.is(value, -0) ? '-0' : typeof value === 'string' ? JSON.stringify(value) : String(value));

function inMachine(text: string): string[] {
  const machine = createMachine(1_000_000);
  addDates(machine);
  addLocale(machine);
  const lines: string[] = [];
  machine.globals.put('log', machine.native('log', 0, (_, __, args) => void lines.push(args.map(shown).join(' '))));
  createProgram(machine, { resolve: (name) => name, read: () => text }).start('main');
  return lines;
}
function inHost(text: string): string[] {
  const lines: string[] = [];
  new Function('log', `'use strict'; ${text}`)((...args: unknown[]) => void lines.push(args.map(shown).join(' ')));
  // The host names the time zone in the language of whoever owns it.
  return lines.map((line) => line.replace(/GMT\+0000 \(.*?\)/g, 'GMT+0000 (Coordinated Universal Time)'));
}
const TOOLS = `
const attempt = (run) => { try { log(run()); } catch (error) { log('thrown', error.name); } };
const spoken = (value) => ({ valueOf() { log('asked', value); return value; } });
`;
const agree = (text: string) => assert.deepEqual(inMachine(TOOLS + text), inHost(TOOLS + text));

test('a calendar that is walked through day by day has the same days', () => {
  let day = dayOf(-801, 0);
  for (let year = -801; year <= 2801; year++) {
    const isLong = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    [31, isLong ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].forEach((length, month) => {
      assert.equal(dayOf(year, month), day);
      for (const date of [1, length]) assert.deepEqual(dateOf(day + date - 1), [year, month, date]);
      day += length;
    });
  }
  assert.equal(dayOf(1970, 0), 0);
  assert.equal(dayOf(2026, 0), 20_454);
});

const PARTS = ['FullYear', 'Month', 'Date', 'Hours', 'Minutes', 'Seconds', 'Milliseconds'];
const MONTHS = ['January', 'february', 'Mar', 'APR', 'May', 'jun', 'July', 'Aug', 'Sept', 'Oct', 'November', 'Dec'];

/** A date, and then a few things that are asked of it or changed in it. */
const program: Gen<string> = (random) => {
  const upTo = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]): T => from[upTo(from.length)];
  const wild = () => pick(['NaN', 'undefined', 'null', 'Infinity', '"12"', '"x"', 'true', '1e9', '-1e9', '1e17', '8.64e15', '-0.5', 'spoken(3)', 'spoken(NaN)']);
  /** V8 12 does not ask the later arguments of a setter if the date is none. The standard says that it has to. */
  const quiet = (text: string) => text.replace(/spoken\((.*?)\)/g, '$1');
  const part = () => (random() < 0.15 ? wild() : String(random() < 0.3 ? (random() - 0.5) * 2000 : upTo(70) - 6));
  const year = () => (random() < 0.1 ? wild() : String(pick([upTo(100), 1900 + upTo(200), upTo(4000), upTo(600_000) - 300_000])));
  const parts = (most: number) => [year(), ...Array.from({ length: upTo(most) }, part)].join(', ');
  const time = () => (random() < 0.1 ? wild() : String(pick([1, 1e5, 2e3]) * Math.floor((random() - 0.5) * 8.64e10)));
  const begin = () => pick([time, () => `${year()}, ${parts(8)}`, () => JSON.stringify(written(random)), () => `new Date(${time()})`, () => `Date.UTC(${parts(8)})`])();
  const zone = () => pick(['', 'UTC']);
  const change = () => {
    const i = upTo(PARTS.length);
    return `date.set${zone()}${PARTS[i]}(${i ? Array.from({ length: upTo(6) }, (_, at) => (at ? quiet(part()) : part())).join(', ') : parts(4)})`;
  };
  const steps = [
    change, change, change,
    () => `date.setTime(${time()})`,
    () => `date.setYear(${year()})`,
    () => `date.${pick(['toJSON', 'getYear', 'getTimezoneOffset', 'valueOf', 'toGMTString'])}()`,
    () => `Date.parse(${JSON.stringify(written(random))})`,
    () => `[date + 1, date - 1, \`\${date}\`, date == date.toString(), date < 5][${upTo(5)}]`,
    () => `date.${pick(['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'])}('en-GB', { timeZone: ${pick(['"UTC"', '"Asia/Seoul"', '"America/New_York"'])} })`,
  ];
  const all = ['getTime', ...['', 'UTC'].flatMap((each) => ['Day', ...PARTS].map((name) => `get${each}${name}`)), 'toISOString', 'toString', 'toUTCString', 'toDateString', 'toTimeString'];
  return `const date = new Date(${begin()});
    const tell = () => { ${all.map((name) => `attempt(() => date.${name}());`).join(' ')} };
    tell(); ${Array.from({ length: 1 + upTo(4) }, () => `attempt(() => ${pick(steps)()}); attempt(() => date.toISOString());`).join('\n')} tell();`;
};

/** A date as a text, in any of the forms that are read. Now and then a part of it is one that no date has. */
function written(random: () => number): string {
  const upTo = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]): T => from[upTo(from.length)];
  const two = (n: number) => String(n).padStart(2, '0');
  const [month, date, hour, minute, second] = [upTo(random() < 0.05 ? 14 : 12) + 1, upTo(random() < 0.1 ? 33 : 31) + 1, upTo(random() < 0.1 ? 26 : 24), upTo(random() < 0.05 ? 62 : 60), upTo(60)];
  const year = pick([upTo(100), 1900 + upTo(200), 1000 + upTo(9000)]);
  const clockWith = (minute: number) => `${two(hour)}:${two(minute)}${pick(['', `:${two(second)}`, `:${two(second)}.${upTo(100_000)}`])}`;
  // Outside of the form of the standard V8 drops minutes that no hour has. That is not promised here, so it is not asked for.
  const clock = clockWith(minute % 60);
  const shift = `${pick(['+', '-'])}${two(upTo(15))}`;
  const full = pick([String(year).padStart(4, '0'), `${pick(['+', '-'])}${String(upTo(280_000)).padStart(6, '0')}`]);
  const name = pick(MONTHS);
  const day = pick([`${date} ${name} ${year}`, `${name} ${date}, ${year}`, `${year} ${name} ${date}`, `${month}/${date}/${year}`, `${1000 + year}/${month}/${date}`, `${two(date)}-${name}-${1000 + year}`, `${name} ${1000 + year}`, `Thu, ${date} ${name} ${year}`]);
  const loose = pick(['', ` ${clock}`, ` ${clock} GMT${shift}00 (Somewhere)`, ` ${clock} ${pick(['AM', 'pm'])}`, ` ${clock} Z`, ` ${clock} ${shift}:30`]);
  return pick([
    `${full}-${two(month)}-${two(date)}T${clockWith(minute)}${pick(['', 'Z', `${shift}:30`])}`, `${full}-${two(month)}-${two(date)}`, pick([full, `${full}-${two(month)}`]),
    day + loose, day + loose, day + loose, pick(['', 'yesterday', '1 2 3 4', '12:30', 'Jan', '2026-1', '1 Jan 2026 soon', '-000000-01-01T00:00Z']),
  ]);
}

test('random programs see in their dates what they see in those of the host', () => {
  forAll(program, agree, { runs: 500 });
});

test('everything has the name, the length and the rights that it has in the host', () => {
  const text = `
    for (const target of [Date, Date.prototype, Intl.NumberFormat, Intl.NumberFormat.prototype, Intl.DateTimeFormat, Intl.DateTimeFormat.prototype]) {
      for (const key of Reflect.ownKeys(target)) {
        const { value, get, writable, enumerable, configurable } = Object.getOwnPropertyDescriptor(target, key);
        const turn = get ?? value;
        log(key, typeof turn, turn?.name, typeof turn === 'function' ? turn.length : turn, typeof get, writable, enumerable, configurable);
      }
    }
    log(Date.prototype.toGMTString === Date.prototype.toUTCString);`;
  assert.deepEqual(inMachine(text).sort(), inHost(text).sort());
});

test('the clock begins where it always begins, and goes on only while the program waits', () => {
  assert.deepEqual(inMachine(`
    const begin = Date.now();
    log(begin, +new Date(), Date(), typeof Date());
    let sum = 0; for (let i = 0; i < 1000; i++) sum += i;
    log(Date.now() - begin);
    setTimeout(() => log(new Date().toISOString(), new Intl.DateTimeFormat().format()), 90_061_001);
    log(new Date(2026, 6, 15, 12).getTimezoneOffset(), new Date(2026, 6, 15, 12).toISOString());`), [
    '1767225600000 1767225600000 "Thu Jan 01 2026 00:00:00 GMT+0000 (Coordinated Universal Time)" "string"', '0', '0 "2026-07-15T12:00:00.000Z"',
    '"2026-01-02T01:01:01.001Z" "1/2/2026"',
  ]);
});

const CASES: Record<string, string> = {
  'a date becomes what it is asked to be': `
    const date = new Date(86400000);
    for (const hint of ['string', 'number', 'default', 'boolean', undefined]) attempt(() => date[Symbol.toPrimitive](hint));
    log(date + date, date - 1, \`\${date}\`, [date < 86400001, date == 86400000, date == date.toString()][0]);
    const odd = new Date(5); odd.toString = () => ({}); log(odd + ''); odd.valueOf = undefined; attempt(() => odd + '');
    attempt(() => Date.prototype[Symbol.toPrimitive].call({ toString: () => 'own' }, 'string')); attempt(() => Date.prototype[Symbol.toPrimitive].call(5, 'string'));
    log(date.toJSON(), new Date(NaN).toJSON(), Date.prototype.toJSON.call({ toISOString: () => 'mine' }), Date.prototype.toJSON.call({ valueOf: () => NaN }));
    attempt(() => Date.prototype.toJSON.call({}));`,
  'only dates are dates': `
    class Day extends Date { next() { return new this.constructor(this.getTime() + 86400000); } }
    const day = new Day('2024-02-28'); log(day.next().toISOString(), day.next().next() instanceof Day, Object.prototype.toString.call(day), Object.prototype.toString.call(Object.create(day)));
    for (const name of ['getTime', 'setTime', 'toISOString', 'toString', 'getDay', 'setHours', 'toLocaleString', 'valueOf']) { attempt(() => Date.prototype[name].call({}, 1)); attempt(() => Object.create(new Date())[name](1)); }
    attempt(() => Date.prototype.getTime()); attempt(() => new Date(Symbol.iterator)); attempt(() => new Date(5n)); attempt(() => Date.UTC()); attempt(() => Date.parse());
    log(new Date(new Date(7)).getTime(), new Date({ valueOf: () => 8 }).getTime(), new Date({ toString: () => '1970-01-01', valueOf: undefined }).getTime(), new Date(undefined).getTime(), new Date(null).getTime(), new Date([]).getTime());`,
  'a date is read up to the last one that there is, and no further': `
    for (const text of ['T00:00', 'T10:59', 'T10:60', 'T10:10:59', 'T10:10:60', 'T23:59', 'T24:00', 'T24:00:01', 'T24:01', 'T24:00:00.001', 'T25:00', 'T00:00+23:59', 'T00:00-23:59']) log(text, Date.parse('2026-01-01' + text));
    for (const text of ['2026-00', '2026-13', '2026-01-00', '2026-01-31', '2026-02-31', '2026-01-32', '1/1/49', '1/1/50', '1/1/99', '1/1/100', '0/1/2026', '12/1/2026', '13/1/2026', '1/0/2026', '31/1/2026', '1/31/2026', '32/1/5', '1/1/2026 24:00', '1/1/2026 24:00:01', '1/1/2026 12:59:59']) log(text, Date.parse(text));
    for (const parts of [[-1, 0], [0, 0], [99, 0], [99.9, 0], [100, 0], [2020, 1e9], [1e9, 0], [1e9, -12e9], [275760, 8, 13], [275760, 8, 13, 0, 0, 0, 1], [-271821, 3, 20], [-271821, 3, 19, 23, 59, 59, 999]]) log(new Date(...parts).getTime(), Date.UTC(...parts));`,
  'numbers and dates are written as people write them': `
    for (const value of [0, -0, 1234567.891, -5, NaN, Infinity, 1e21, 12345678901234567890n]) {
      log(value.toLocaleString('en-US'), value.toLocaleString('de-DE'), value.toLocaleString(['hi-IN', 'en-US']), value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
      log(new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR' }).format(value), new Intl.NumberFormat('en-US', { notation: 'compact' }).format(value));
    }
    log(Object(1e6).toLocaleString('en-US'), new Intl.NumberFormat('en-US').format.length); attempt(() => Number.prototype.toLocaleString.call(new Date(0), 'en-US')); attempt(() => Number.prototype.toLocaleString.call('5', 'en-US'));
    attempt(() => (5).toLocaleString('no such language')); attempt(() => (5).toLocaleString('en-US', { style: 'currency' })); attempt(() => (5).toLocaleString('en-US', { maximumFractionDigits: 500 })); attempt(() => (5).toLocaleString('en-US', null));
    const percent = new Intl.NumberFormat('en-US', { style: 'percent' }); const { format } = percent;
    log(format(0.256), percent.format === percent.format, percent.resolvedOptions().style, percent.formatRange(0.1, 0.2), format('0.5'), format({ valueOf: () => 0.75 }));
    for (const { type, value } of percent.formatToParts(-12.5)) log(type, value);
    attempt(() => format(Symbol.iterator)); attempt(() => Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, 'format').get.call({})); attempt(() => percent.formatRange(1));
    const long = Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeStyle: 'long', timeZone: 'UTC' });
    log(long.format(new Date(0)), long.format(86400000), long.resolvedOptions().timeZone, long instanceof Intl.DateTimeFormat); attempt(() => long.format(NaN)); attempt(() => long.format(new Date(NaN)));
    for (const { type, value, source } of long.formatRangeToParts(0, new Date(1e10))) log(type, value, source);
    log(new Date(0).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), new Date(NaN).toLocaleDateString('en-US'), new Date(0).toLocaleTimeString('ko-KR'));
    for (const name of Intl.NumberFormat.supportedLocalesOf(['en-US', 'xx-XX', 'ko'])) log(name); for (const name of Intl.getCanonicalLocales(['EN-us', 'KO'])) log(name);`,
};
for (const [name, text] of Object.entries(CASES)) test(name, () => agree(text));

test('a program that names no language is answered in that of the United States', () => {
  assert.deepEqual(inMachine("log((1234.5).toLocaleString(), new Date(0).toLocaleString(), new Intl.NumberFormat().format(1e6), new Intl.DateTimeFormat().resolvedOptions().timeZone);"),
    [[(1234.5).toLocaleString('en-US'), new Date(0).toLocaleString('en-US'), (1e6).toLocaleString('en-US'), 'UTC'].map(shown).join(' ')]);
});
