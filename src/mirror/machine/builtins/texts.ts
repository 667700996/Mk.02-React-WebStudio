/** Texts. What needs a pattern is handed to the pattern, which may be an object of the program that only behaves like one. */

import { nameOf, toNumber, toPlace, toText, toWhole } from '../convert.ts';
import { method, type Machine, type Method } from '../frame.ts';
import { HIDDEN, isCallable, Obj, type Value } from '../values.ts';
import { filled } from './patterns.ts';
import { offerWalk } from './waiting.ts';

/** Longer texts than this are refused, as by the engine below. */
const LONGEST = 2 ** 29 - 24;

export function addTexts(machine: Machine) {
  const { realm } = machine;
  realm.string = new Obj(realm.object, 'string');
  realm.string.inner = '';
  const word = (value: Value) => toText(machine, value);
  const whole = (value: Value) => toWhole(machine, value);
  const text = (self: Value, what: string): string => (self === undefined || self === null
    ? machine.fail('TypeError', `String.prototype.${what} called on null or undefined`) : word(self));

  machine.offer('String', 1, realm.string, (_, __, args, target) => {
    const value = args.length ? args[0] : '';
    if (!target) return typeof value === 'symbol' ? value.toString() : word(value);
    const box = machine.wrap(word(value));
    box.proto = machine.lineOf(target, realm.string);
    return box;
  }, {
    fromCharCode: [1, (_, __, args) => args.map((value) => String.fromCharCode(toNumber(machine, value))).join('')],
    fromCodePoint: [1, (_, __, args) => args.map((value) => machine.borrow(() => String.fromCodePoint(toNumber(machine, value)))).join('')],
    raw: [1, (_, __, [pieces, ...between]) => {
      const raw = machine.objectOf(machine.objectOf(pieces).get(machine, 'raw'));
      const length = whole(raw.get(machine, 'length'));
      let all = '';
      for (let i = 0; i < length; i++) all += word(raw.get(machine, i)) + (i + 1 < length && i < between.length ? word(between[i]) : '');
      return all;
    }],
  });

  function filling(own: string, [length, filler]: Value[]): string {
    const missing = whole(length) - own.length;
    const fill = filler === undefined ? ' ' : word(filler);
    if (missing > LONGEST) return machine.fail('RangeError', 'Invalid string length');
    return missing > 0 && fill ? fill.repeat(Math.ceil(missing / fill.length)).slice(0, missing) : '';
  }
  /** Methods that need no more than the text and simple values. */
  const simple: Record<string, readonly [length: number, run: (own: string, args: Value[]) => Value]> = {
    at: [1, (own, [place]) => own.at(whole(place))],
    charAt: [1, (own, [place]) => own.charAt(whole(place))],
    charCodeAt: [1, (own, [place]) => own.charCodeAt(whole(place))],
    codePointAt: [1, (own, [place]) => own.codePointAt(whole(place))],
    concat: [1, (own, args) => own + args.map(word).join('')],
    indexOf: [1, (own, [part, first]) => own.indexOf(word(part), whole(first))],
    lastIndexOf: [1, (own, [part, last]) => {
      const [sought, place] = [word(part), toNumber(machine, last)];
      return own.lastIndexOf(sought, Number.isNaN(place) ? Infinity : place);
    }],
    slice: [2, (own, [first, last]) => own.slice(toPlace(machine, first, own.length), toPlace(machine, last, own.length, own.length))],
    substring: [2, (own, [first, last]) => own.substring(whole(first), last === undefined ? own.length : whole(last))],
    substr: [2, (own, [first, count]) => {
      const at = toPlace(machine, first, own.length);
      return own.slice(at, count === undefined ? own.length : at + Math.max(0, whole(count)));
    }],
    toLowerCase: [0, (own) => own.toLowerCase()],
    toUpperCase: [0, (own) => own.toUpperCase()],
    toLocaleLowerCase: [0, (own) => own.toLowerCase()],
    toLocaleUpperCase: [0, (own) => own.toUpperCase()],
    trim: [0, (own) => own.trim()],
    trimStart: [0, (own) => own.trimStart()],
    trimEnd: [0, (own) => own.trimEnd()],
    normalize: [0, (own, [form]) => {
      const asked = form === undefined ? 'NFC' : word(form);
      return machine.borrow(() => own.normalize(asked));
    }],
    isWellFormed: [0, (own) => own.isWellFormed()],
    toWellFormed: [0, (own) => own.toWellFormed()],
    localeCompare: [1, (own, [other, language]) => own.localeCompare(word(other), typeof language === 'string' ? language : 'en')],
    repeat: [1, (own, [times]) => {
      const count = whole(times);
      if (count < 0 || count === Infinity) return machine.fail('RangeError', `Invalid count value: ${nameOf(times)}`);
      return count * own.length > LONGEST ? machine.fail('RangeError', 'Invalid string length') : own.repeat(count);
    }],
    padStart: [1, (own, args) => filling(own, args) + own],
    padEnd: [1, (own, args) => own + filling(own, args)],
  };
  for (const [name, [length, run]] of Object.entries(simple)) machine.equip(realm.string, { [name]: [length, (_, self, args) => run(text(self, name), args)] });

  /** Whether something takes itself for a pattern. */
  const isPattern = (value: Value): value is Obj => {
    if (!(value instanceof Obj)) return false;
    const sign = value.get(machine, Symbol.match);
    return sign === undefined ? value.kind === 'RegExp' : Boolean(sign);
  };
  /** These refuse a pattern, because they would not do what somebody who hands them one expects. */
  const plainly = (name: string, run: (own: string, part: string, place: Value) => boolean): Method => [1, (_, self, [part, place]) => {
    const own = text(self, name);
    if (isPattern(part)) return machine.fail('TypeError', `First argument to String.prototype.${name} must not be a regular expression`);
    return run(own, word(part), place);
  }];

  /** Lets the first argument do the work itself if it wants to, as patterns do. */
  function handed(self: Value, part: Value, sign: symbol, name: string, rest: Value[]): { given: Value } | null {
    if (self === undefined || self === null) text(self, name);
    if (!(part instanceof Obj)) return null;
    const turn = part.get(machine, sign);
    return turn === undefined || turn === null ? null : { given: machine.call(turn, part, [self, ...rest]) };
  }
  const wantsOne = (part: Value) => isPattern(part) && !word(part.get(machine, 'flags')).includes('g');
  const asked = (name: 'match' | 'matchAll' | 'search'): Method => [1, (_, self, [part]) => {
    if (name === 'matchAll' && wantsOne(part)) return machine.fail('TypeError', 'String.prototype.matchAll called with a non-global RegExp argument');
    const done = handed(self, part, Symbol[name], name, []);
    if (done) return done.given;
    const pattern = machine.construct(machine.globals.get(machine, 'RegExp'), [part, name === 'matchAll' ? 'g' : undefined]);
    return machine.call(pattern.get(machine, Symbol[name]), pattern, [text(self, name)]);
  }];
  const replacer = (name: 'replace' | 'replaceAll'): Method => [2, (_, self, [part, by]) => {
    if (name === 'replaceAll' && wantsOne(part)) return machine.fail('TypeError', 'replaceAll must be called with a global RegExp');
    const done = handed(self, part, Symbol.replace, name, [by]);
    if (done) return done.given;
    const [own, sought] = [text(self, name), word(part)];
    const instead = isCallable(by) ? null : word(by);
    let [all, from] = ['', 0];
    for (let at = own.indexOf(sought); at >= 0; at = own.indexOf(sought, at + Math.max(1, sought.length))) {
      all += own.slice(from, at);
      all += instead === null ? word(machine.call(by, undefined, [sought, at, own])) : filled(machine, instead, { matched: sought, text: own, at, groups: [], named: undefined });
      from = at + sought.length;
      // An empty text is found once more behind the last letter, and then for ever.
      if (name === 'replace' || at >= own.length) break;
    }
    return all + own.slice(from);
  }];
  const own = (self: Value): string => (typeof self === 'string' ? self : self instanceof Obj && self.kind === 'string' ? (self.inner as string)
    : machine.fail('TypeError', "String.prototype.toString requires that 'this' be a String"));
  machine.equip(realm.string, {
    includes: plainly('includes', (own, part, place) => own.includes(part, whole(place))),
    startsWith: plainly('startsWith', (own, part, place) => own.startsWith(part, whole(place))),
    endsWith: plainly('endsWith', (own, part, place) => own.endsWith(part, place === undefined ? own.length : whole(place))),
    match: asked('match'),
    matchAll: asked('matchAll'),
    search: asked('search'),
    replace: replacer('replace'),
    replaceAll: replacer('replaceAll'),
    split: [2, (_, self, [part, most]) => {
      const done = handed(self, part, Symbol.split, 'split', [most]);
      if (done) return done.given;
      const all = text(self, 'split');
      const limit = most === undefined ? 2 ** 32 - 1 : toNumber(machine, most) >>> 0;
      return machine.list(part === undefined ? [all].slice(0, limit) : all.split(word(part), limit));
    }],
    toString: method(0, (_, self) => own(self)),
    valueOf: method(0, (_, self) => own(self)),
  });

  const walk = offerWalk(machine, 'String Iterator');
  realm.string.put(Symbol.iterator, machine.native('[Symbol.iterator]', 0, (_, self) => {
    const letters = text(self, '[Symbol.iterator]')[Symbol.iterator]();
    return walk.over(() => {
      const { value, done } = letters.next();
      return done ? null : { value };
    });
  }), HIDDEN);
}
