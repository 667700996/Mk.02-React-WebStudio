/**
 * # Patterns as a program meets them
 *
 * The search itself is done in `src/mirror/pattern`. Here is what a program sees of it: an object that remembers in `lastIndex` where it
 * has got to, and the methods under which a text hands itself over to a pattern. A program may change all of them. It can give a pattern
 * an `exec` of its own, and then `replace` and `split` have to ask that one and believe what it says. So each of them first looks whether
 * anything is different from how it was made, and if nothing is, goes straight to the matches without an object for each.
 */

import { nameOf, toLength, toText, toWhole } from '../convert.ts';
import { method, OutOfSteps, type Machine } from '../frame.ts';
import { compilePattern, TooManySteps, type Match, type Pattern } from '../../pattern/pattern.ts';
import { ACCESSOR, CONFIGURABLE, HIDDEN, isCallable, isConstructor, Obj, WRITABLE, type NativeBody, type Value } from '../values.ts';
import { offerWalk } from './waiting.ts';

/** What a text is to be replaced by is worked out from this. `named`: an object with the groups that have names, or undefined. */
type Found = { matched: string; text: string; at: number; groups: Value[]; named: Value };

const isDigit = (sign: string | undefined) => sign !== undefined && sign >= '0' && sign <= '9';
/** The place of the next character. In whole characters a pair counts as one. */
const after = (text: string, at: number, isWhole: boolean) => at + (isWhole && (text.codePointAt(at) ?? 0) > 0xffff ? 2 : 1);
const isWhole = (flags: string) => flags.includes('u') || flags.includes('v');

/** Puts what was found into the places that are kept for it: `$&`, `$1`, `$<name>` and the others. What means nothing stays as it is. */
export function filled(machine: Machine, template: string, { matched, text, at, groups, named }: Found): string {
  let [all, from] = ['', 0];
  for (let sign = template.indexOf('$'); sign >= 0; sign = template.indexOf('$', from)) {
    all += template.slice(from, sign);
    const next = template[sign + 1];
    from = sign + 2;
    if (next === '$') all += '$';
    else if (next === '&') all += matched;
    else if (next === '`') all += text.slice(0, at);
    else if (next === "'") all += text.slice(at + matched.length);
    else if (isDigit(next)) {
      // Two digits are one number if there are so many groups, and otherwise the second is only a digit.
      const long = isDigit(template[sign + 2]) ? Number(template.slice(sign + 1, sign + 3)) : 0;
      const number = long > 0 && long <= groups.length ? long : Number(next);
      if (number === long && long) from++;
      if (number > 0 && number <= groups.length) all += toTextOrNothing(machine, groups[number - 1]);
      else all += template.slice(sign, from);
    } else {
      const end = next === '<' && named !== undefined ? template.indexOf('>', from) : -1;
      if (end < 0) {
        all += '$';
        from = sign + 1;
        continue;
      }
      all += toTextOrNothing(machine, machine.objectOf(named).get(machine, template.slice(from, end)));
      from = end + 1;
    }
  }
  return all + template.slice(from);
}
const toTextOrNothing = (machine: Machine, value: Value) => (value === undefined ? '' : toText(machine, value));

/** By the letter of each flag, in the order in which they are written: the property that tells of it. */
const FLAGS = [
  ['d', 'hasIndices'], ['g', 'global'], ['i', 'ignoreCase'], ['m', 'multiline'], ['s', 'dotAll'],
  ['u', 'unicode'], ['v', 'unicodeSets'], ['y', 'sticky'],
] as const;

/** Ends of lines cannot stand in a pattern that is written between slashes. */
const BREAKS = new Map([['\n', '\\n'], ['\r', '\\r'], ['\u{2028}', '\\u2028'], ['\u{2029}', '\\u2029']]);

/** The pattern as it could be written between slashes. */
function shown(source: string): string {
  let [all, isInClass, isEscaped] = ['', false, false];
  for (const sign of source) {
    const spelt = BREAKS.get(sign);
    if (spelt) all += isEscaped ? spelt.slice(1) : spelt;
    else all += sign === '/' && !isInClass && !isEscaped ? '\\/' : sign;
    if (!isEscaped) isInClass = sign === '[' || (isInClass && sign !== ']');
    isEscaped = sign === '\\' && !isEscaped;
  }
  return all || '(?:)';
}

/** Signs that a backslash makes harmless, those that have a letter for it, and those that are written as a number. */
const [MARKS, SPACES, LETTERS, OTHERS] = ['^$\\.*+?()[]{}|/', '\t\n\v\f\r', 'tnvfr', ',-=<>#&!%:;@~\'`"'];
/** A text as a pattern that finds just this text, wherever it is put. */
function escaped(text: string): string {
  const spelt = (unit: number) => (unit < 256 ? `\\x${unit.toString(16).padStart(2, '0')}` : `\\u${unit.toString(16).padStart(4, '0')}`);
  const isWord = (sign: string) => isDigit(sign) || (sign.toLowerCase() >= 'a' && sign.toLowerCase() <= 'z' && sign < '{');
  return [...text].map((sign, i) => {
    const unit = sign.charCodeAt(0);
    // A letter or digit at the front could become a part of what stands before it.
    if (i === 0 && isWord(sign)) return spelt(unit);
    if (MARKS.includes(sign)) return `\\${sign}`;
    if (SPACES.includes(sign)) return `\\${LETTERS[SPACES.indexOf(sign)]}`;
    const isHalf = sign.length === 1 && unit >= 0xd800 && unit <= 0xdfff;
    return OTHERS.includes(sign) || isHalf || !sign.trim() ? spelt(unit) : sign;
  }).join('');
}

/** More patterns than a program writes down, unless it puts them together as it goes. */
const MANY = 500;

export function addPatterns(machine: Machine) {
  const { realm } = machine;
  const line = (realm.regexp = new Obj(realm.object));
  const word = (value: Value) => toText(machine, value);

  /** A literal in a loop makes an object each time, but it has to be understood only once. */
  const understood = new Map<string, Pattern>();
  function compiled(source: string, flags: string): Pattern {
    const key = `${flags}/${source}`;
    let pattern = understood.get(key);
    if (!pattern) {
      if (understood.size >= MANY) understood.clear();
      understood.set(key, (pattern = machine.borrow(() => compilePattern(source, flags))));
    }
    return pattern;
  }
  function create(pattern: Pattern, behind: Obj): Obj {
    const made = new Obj(behind, 'RegExp');
    made.inner = pattern;
    made.put('lastIndex', 0, WRITABLE);
    return made;
  }

  const made = machine.offer('RegExp', 2, line, (_, __, [from, flags], target) => {
    const sign = from instanceof Obj ? from.get(machine, Symbol.match) : undefined;
    const isPattern = sign === undefined ? from instanceof Obj && from.kind === 'RegExp' : Boolean(sign);
    if (!target && isPattern && flags === undefined && (from as Obj).get(machine, 'constructor') === made) return from;
    let [source, how] = [from, flags];
    if (from instanceof Obj && from.kind === 'RegExp') {
      const pattern = from.inner as Pattern;
      [source, how] = [pattern.source, flags === undefined ? pattern.flags : flags];
    } else if (isPattern) {
      source = (from as Obj).get(machine, 'source');
      if (flags === undefined) how = (from as Obj).get(machine, 'flags');
    }
    const behind = machine.lineOf(target, line);
    return create(compiled(source === undefined ? '' : word(source), how === undefined ? '' : word(how)), behind);
  }, {
    escape: [1, (_, __, [text]) => {
      if (typeof text !== 'string') return machine.fail('TypeError', `${nameOf(text)} is not a string`);
      return escaped(text);
    }],
  });
  made.put(Symbol.species, machine.accessor(machine.native('get [Symbol.species]', 0, (_, self) => self)), CONFIGURABLE | ACCESSOR);

  const object = (self: Value, what: string) => (self instanceof Obj ? self
    : machine.fail('TypeError', `RegExp.prototype.${what} called on incompatible receiver ${nameOf(self)}`));
  function setLast(self: Obj, at: number) {
    if (self.set(machine, 'lastIndex', at)) return;
    machine.fail('TypeError', "Cannot assign to read only property 'lastIndex' of object '[object RegExp]'");
  }

  /** A search that would never end stops the program, as it would stop the page. */
  function search(pattern: Pattern, text: string, at: number, isFixed?: boolean): Match | null {
    try {
      return pattern.match(text, at, isFixed);
    } catch (error) {
      throw error instanceof TooManySteps ? new OutOfSteps(error.message) : error;
    } finally {
      // A search goes on without a step of the machine, but not for free. Its own steps are about so much smaller.
      machine.steps -= pattern.steps >> 3;
    }
  }
  /** What `exec` does, without the object that it makes of the result. */
  function find(self: Obj, text: string): Match | null {
    const pattern = self.inner as Pattern;
    const last = toLength(machine, self.get(machine, 'lastIndex'));
    const moves = pattern.flags.includes('g') || pattern.flags.includes('y');
    const at = moves ? last : 0;
    const found = at <= text.length ? search(pattern, text, at) : null;
    if (moves) setLast(self, found ? found.end : 0);
    return found;
  }

  /** Something about each group that has a name, as an object of its own. */
  function named({ names }: Pattern, found: Match, tell: (group: number) => Value): Obj | undefined {
    if (!names.size) return undefined;
    const all = new Obj(null);
    for (const [name, groups] of names) all.put(name, tell(groups.find((group) => found.captures[group] !== undefined) ?? groups[0]));
    return all;
  }
  function told(pattern: Pattern, text: string, found: Match): Obj {
    const result = machine.list(found.captures);
    result.put('index', found.index);
    result.put('input', text);
    result.put('groups', named(pattern, found, (group) => found.captures[group]));
    if (pattern.flags.includes('d')) {
      const placeOf = (i: number) => machine.list([...found.places.subarray(2 * i, 2 * i + 2)]);
      const places = found.captures.map((each, i) => (each === undefined ? undefined : placeOf(i)));
      const indices = machine.list(places);
      indices.put('groups', named(pattern, found, (group) => places[group]));
      result.put('indices', indices);
    }
    return result;
  }

  machine.equip(line, {
    exec: [1, (_, self, [given]) => {
      if (!(self instanceof Obj) || self.kind !== 'RegExp') return machine.fail('TypeError', `Receiver is not a RegExp: ${nameOf(self)}`);
      const text = word(given);
      const found = find(self, text);
      return found && told(self.inner as Pattern, text, found);
    }],
  });
  const exec = line.own('exec')!.value as Value;
  /** Asks a pattern as the program sees it, which may have an `exec` of its own. */
  function ask(self: Obj, text: string): Obj | null {
    const turn = self.get(machine, 'exec');
    const given = machine.call(isCallable(turn) ? turn : exec, self, [text]);
    return given === null || given instanceof Obj ? given : machine.fail('TypeError', `${nameOf(given)} is not an object or null`);
  }

  const flagsOf = (self: Obj) => (isUntouched(self) ? (self.inner as Pattern).flags : word(self.get(machine, 'flags')));
  /** What is made from this one by `split` and `matchAll`, which may be of another class. */
  function makerOf(self: Obj): Value {
    const maker = self.get(machine, 'constructor');
    if (maker === undefined) return made;
    if (!(maker instanceof Obj)) return machine.fail('TypeError', 'The .constructor property is not an object');
    const species = maker.get(machine, Symbol.species) ?? made;
    return isConstructor(species) ? species : machine.fail('TypeError', 'object.constructor[Symbol.species] is not a constructor');
  }
  /** After an empty match the search would find the same again, so it goes on behind the next character. */
  function goOn(self: Obj, text: string, flags: string) {
    setLast(self, after(text, toLength(machine, self.get(machine, 'lastIndex')), isWhole(flags)));
  }
  /** Every match from the front on, of a pattern that nobody has changed. */
  function every(self: Obj, text: string): Match[] {
    const pattern = self.inner as Pattern;
    const all: Match[] = [];
    for (let at = 0; at <= text.length;) {
      const found = search(pattern, text, at);
      if (!found) break;
      all.push(found);
      at = found.captures[0] ? found.end : after(text, found.end, isWhole(pattern.flags));
    }
    setLast(self, 0);
    return all;
  }
  /** The same for one that may have been: every result, and the text that it says was found. */
  function everyResult(self: Obj, text: string, flags: string): [result: Obj, matched: string][] {
    setLast(self, 0);
    const all: [Obj, string][] = [];
    for (let result = ask(self, text); result; result = ask(self, text)) {
      const matched = word(result.get(machine, 0));
      all.push([result, matched]);
      if (!matched) goOn(self, text, flags);
    }
    return all;
  }

  const walks = offerWalk(machine, 'RegExp String Iterator');
  const bySymbol = (symbol: symbol, length: number, run: (self: Obj, text: string, args: Value[]) => Value) => {
    const name = `[${symbol.description}]`;
    line.put(symbol, machine.native(name, length, (_, self, [text, ...args]) => run(object(self, name), word(text), args)), HIDDEN);
  };

  bySymbol(Symbol.match, 1, (self, text) => {
    const isPlain = isUntouched(self);
    const flags = flagsOf(self);
    if (!flags.includes('g')) return ask(self, text);
    const all = isPlain ? every(self, text).map((found) => found.captures[0])
      : everyResult(self, text, flags).map(([, matched]) => matched);
    return all.length ? machine.list(all) : null;
  });

  bySymbol(Symbol.matchAll, 1, (self, text) => {
    const maker = makerOf(self);
    const flags = flagsOf(self);
    const own = machine.construct(maker, [self, flags]);
    setLast(own, toLength(machine, self.get(machine, 'lastIndex')));
    let isOver = false;
    return walks.over(() => {
      const result = isOver ? null : ask(own, text);
      if (!result) return null;
      if (!flags.includes('g')) isOver = true;
      else if (!word(result.get(machine, 0))) goOn(own, text, flags);
      return { value: result };
    });
  });

  bySymbol(Symbol.search, 1, (self, text) => {
    const before = self.get(machine, 'lastIndex');
    if (!Object.is(before, 0)) setLast(self, 0);
    const result = ask(self, text);
    if (!Object.is(self.get(machine, 'lastIndex'), before) && !self.set(machine, 'lastIndex', before)) setLast(self, 0);
    return result ? result.get(machine, 'index') : -1;
  });

  /** Reads from the result of a strange `exec` what is needed to replace it. */
  function readOut(result: Obj, text: string): Found {
    const count = toLength(machine, result.get(machine, 'length'));
    const matched = word(result.get(machine, 0));
    const at = Math.min(Math.max(toWhole(machine, result.get(machine, 'index')), 0), text.length);
    const groups: Value[] = [];
    for (let i = 1; i < count; i++) {
      const group = result.get(machine, i);
      groups.push(group === undefined ? undefined : word(group));
    }
    return { matched, text, at, groups, named: result.get(machine, 'groups') };
  }
  bySymbol(Symbol.replace, 2, (self, text, [by]) => {
    const template = isCallable(by) ? null : word(by);
    const isPlain = isUntouched(self);
    const flags = flagsOf(self);
    const isAll = flags.includes('g');
    const pattern = self.inner as Pattern;
    const one = <Result>(result: Result | null) => (result ? [result] : []);
    const takeOut = (found: Match): Found => {
      const [matched, ...groups] = found.captures;
      return { matched: matched!, text, at: found.index, groups, named: named(pattern, found, (group) => found.captures[group]) };
    };
    const strange = () => (isAll ? everyResult(self, text, flags).map(([result]) => result) : one(ask(self, text)));
    const results = isPlain ? (isAll ? every(self, text) : one(find(self, text))).map((found) => () => takeOut(found))
      : strange().map((result) => () => readOut(result, text));
    let [all, from] = ['', 0];
    for (const read of results) {
      const found = read();
      const { matched, at, groups } = found;
      const instead = template === null
        ? word(machine.call(by, undefined, [matched, ...groups, at, text, ...(found.named === undefined ? [] : [found.named])]))
        : filled(machine, template, found);
      // A strange `exec` may go backwards. What lies behind is done with.
      if (at < from) continue;
      all += text.slice(from, at) + instead;
      from = at + matched.length;
    }
    return all + text.slice(from);
  });

  bySymbol(Symbol.split, 2, (self, text, [limit]) => {
    const isPlain = isUntouched(self);
    const maker = isPlain ? made : makerOf(self);
    const flags = flagsOf(self);
    const pattern = self.inner as Pattern;
    const own = isPlain ? null : machine.construct(maker, [self, flags.includes('y') ? flags : `${flags}y`]);
    const most = limit === undefined ? 2 ** 32 - 1 : toWhole(machine, limit) >>> 0;
    const parts: Value[] = [];
    if (!most) return machine.list(parts);

    /** The next match that begins at `at` or later. One that may have been changed is asked about each place by itself. */
    function next(at: number): { index: number; end: number; groups: () => Value[] } | null {
      if (!own) {
        const found = search(pattern, text, at, false);
        return found && { index: found.index, end: found.end, groups: () => found.captures.slice(1) };
      }
      for (let index = at; index < text.length; index = after(text, index, isWhole(flags))) {
        setLast(own, index);
        const result = ask(own, text);
        if (!result) continue;
        const end = Math.min(toLength(machine, own.get(machine, 'lastIndex')), text.length);
        const count = () => Math.max(0, toLength(machine, result.get(machine, 'length')) - 1);
        return { index, end, groups: () => Array.from({ length: count() }, (_, i) => result.get(machine, i + 1)) };
      }
      return null;
    }
    if (!text) return machine.list((own ? ask(own, text) : search(pattern, text, 0, true)) ? [] : [text]);
    let [from, at] = [0, 0];
    for (let found = next(at); found && found.index < text.length; found = next(at)) {
      if (found.end === from) {
        at = after(text, found.index, isWhole(flags));
        continue;
      }
      parts.push(text.slice(from, found.index));
      if (parts.length === most) return machine.list(parts);
      for (const group of found.groups()) {
        parts.push(group);
        if (parts.length === most) return machine.list(parts);
      }
      from = at = found.end;
    }
    return machine.list([...parts, text.slice(from)]);
  });

  machine.equip(line, {
    test: [1, (_, self, [given]) => {
      const pattern = object(self, 'test');
      const text = word(given);
      return (isUntouched(pattern) ? find(pattern, text) : ask(pattern, text)) !== null;
    }],
    toString: method(0, (_, self) => {
      const pattern = object(self, 'toString');
      return `/${word(pattern.get(machine, 'source'))}/${word(pattern.get(machine, 'flags'))}`;
    }),
  });

  const getter = (name: string, run: NativeBody) => {
    line.put(name, machine.accessor(machine.native(`get ${name}`, 0, run)), CONFIGURABLE | ACCESSOR);
  };
  /** Something about a pattern. The object behind all patterns is none itself, and has an answer of its own. */
  const about = (name: string, tell: (pattern: Pattern) => Value, usual: Value) => getter(name, (_, self) => {
    if (self === line) return usual;
    return self instanceof Obj && self.kind === 'RegExp' ? tell(self.inner as Pattern)
      : machine.fail('TypeError', `RegExp.prototype.${name} getter called on non-RegExp object`);
  });
  for (const [flag, name] of FLAGS) about(name, ({ flags }) => flags.includes(flag), undefined);
  about('source', ({ source }) => shown(source), '(?:)');
  getter('flags', (_, self) => {
    const pattern = object(self, 'flags');
    return FLAGS.filter(([, name]) => pattern.get(machine, name)).map(([flag]) => flag).join('');
  });

  /** How a pattern looks that was only made, and what stands behind it. */
  const fresh = create(compiled('', ''), line).shape;
  const settled = [line, made].map((each) => ({ each, shape: each.shape, values: [...each.values] }));
  function isUntouched(self: Obj): boolean {
    return self.kind === 'RegExp' && self.proto === line && self.shape === fresh
      && settled.every(({ each, shape, values }) => each.shape === shape && values.every((value, i) => each.values[i] === value));
  }
}
