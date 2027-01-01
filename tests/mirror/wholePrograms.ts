/**
 * Random programs that run. They declare, call, throw, wait and give out values, with every kind of statement inside every other, and tell
 * on the way what they see. Two things keep them from running for ever: each turn of a loop and each call costs a little of something that
 * runs out, and what gets too long is cut off before it is kept.
 */

import type { Gen } from '../support/property.ts';

/** Stands before each program. */
const LIMITS = `
// No two engines find the same words for a mistake.
Error.prototype.toString = function () { return this.name; };
let left = 400;
const spend = () => { if (--left < 0) throw new RangeError('spent'); return true; };
const keep = (value) => (typeof value === 'string' && value.length > 30 ? 'long' : typeof value === 'bigint' && (value > 2n ** 70n || value < -(2n ** 70n)) ? 1n : value);
const brief = (value, depth = 0) => {
  if (typeof value !== 'object' || value === null) return show(value);
  if (depth > 2) return 'deep';
  const parts = [];
  for (const key of Object.keys(value)) parts.push(key + ':' + brief(value[key], depth + 1));
  return (Array.isArray(value) ? 'list' + value.length : value instanceof Error ? value.name : 'object') + '(' + parts.join() + ')';
};
const say = (...values) => { log(...values.map((value) => brief(value))); };
`;

const SIMPLE = ['0', '1', '(-1)', '2', '7', '0.5', 'NaN', '(-0)', '1e9', "''", "'a'", "'12'", "'b c'", 'true', 'false', 'null', 'undefined', '3n', '(-5n)'];
const TWO = ['+', '-', '*', '/', '%', '**', '<', '>', '<=', '>=', '==', '!=', '===', '!==', '&', '|', '^', '<<', '>>', '>>>'];
const GIVING = ['=', '+=', '-=', '*=', '|=', '&&=', '||=', '??='];

type Place = {
  /** Names that can be read, and among them those that can be given something else. */
  names: string[];
  free: string[];
  /** What a statement may do here. */
  labels: string[];
  isLoop: boolean;
  isFunction: boolean;
  isGenerator: boolean;
  isAsync: boolean;
};

export const wholePrograms: Gen<string> = (random) => {
  const upTo = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]): T => from[upTo(from.length)];
  const chance = (part: number) => random() < part;
  let count = 0;
  const fresh = (letter = 'v') => `${letter}${count++}`;
  const several = (most: number, each: () => string, between = ', ') => Array.from({ length: upTo(most + 1) }, each).join(between);

  /** Deeper down there are only simple things. */
  function expression(place: Place, depth: number): string {
    if (depth <= 0 || chance(0.2)) return place.names.length && chance(0.65) ? pick(place.names) : pick(SIMPLE);
    const inner = () => expression(place, depth - 1);
    const key = () => pick(['.a', '.b', '[0]', '[1]', '.length', `[${inner()}]`]);
    const kinds: (() => string)[] = [
      () => `(${inner()} ${pick(TWO)} ${inner()})`,
      () => `(${inner()} ${pick(TWO)} ${inner()})`,
      () => `(${pick(['!', '-', '+', '~', 'typeof ', 'void '])}${inner()})`,
      () => `(${inner()} ${pick(['&&', '||', '??', ','])} ${inner()})`,
      () => `(${inner()} ? ${inner()} : ${inner()})`,
      () => `[${several(3, () => pick([inner, inner, () => `...[${inner()}, ${inner()}]`, () => ''])())}]`,
      () => `({ ${several(3, () => pick([() => `a: ${inner()}`, () => `b: ${inner()}`, () => `[${inner()}]: ${inner()}`, () => `...${inner()}`, () => `b(x) { return [this === undefined, x]; }`])())} })`,
      () => `(${inner()})${pick(['', '?'])}${key().replace(/^\[/, '.[')}`.replace(/\)\.\[/, ')[').replace('?.[', '?.['),
      () => `\`${pick(['', 'x', 'y z'])}\${${inner()}}\${${inner()}}\``,
      // Alone, for V8 puts it behind what follows it if something is spread before.
      () => `({ get a() { spend(); return ${expression({ ...place, isGenerator: false, isAsync: false }, depth - 1)}; } })`,
      () => `(${inner()} instanceof ${pick(['Object', 'Array', 'Error', 'Function'])})`,
      () => `('a' in Object(${inner()}))`,
      () => `(${maker(place, depth - 1)})(${several(3, () => pick([inner, () => `...[${inner()}]`])())})`,
      () => `[${inner()}, ${inner()}, ${inner()}].${pick(['map', 'filter', 'some', 'every', 'flatMap', 'find', 'reduce'])}(${maker(place, depth - 1, false)})`,
    ];
    if (place.free.length) {
      const target = () => pick(place.free);
      kinds.push(
        () => `(${target()} ${pick(GIVING)} keep(${inner()}))`,
        () => pick([`(${target()}++)`, `(--${target()})`]),
        () => `([${target()}, ${target()} = ${inner()}] = [${inner()}, ${inner()}])`,
        () => `({ a: ${target()}, ...${target()} } = { a: ${inner()}, b: ${inner()} })`,
      );
    }
    if (place.isGenerator) kinds.push(() => `(yield ${inner()})`, () => `(yield* [${inner()}, ${inner()}])`);
    if (place.isAsync) kinds.push(() => `(await ${inner()})`, () => `(await Promise.resolve(${inner()}).then(${maker(place, 0, false)}))`);
    return pick(kinds)();
  }

  /** What stands for a parameter or after a declaration, and the names in it. */
  function target(place: Place, depth: number): { text: string; names: string[] } {
    if (depth <= 0 || chance(0.6)) {
      const name = fresh();
      return { text: name, names: [name] };
    }
    const names: string[] = [];
    const part = () => {
      const { text, names: more } = target(place, depth - 1);
      names.push(...more);
      return chance(0.4) ? `${text} = ${expression(place, 1)}` : text;
    };
    const rest = () => {
      if (chance(0.6)) return [];
      names.push(fresh());
      return [`...${names.at(-1)}`];
    };
    const text = chance(0.5)
      ? `[${[...Array.from({ length: upTo(3) }, () => (chance(0.15) ? '' : part())), ...rest()].join(', ')}]`
      : `{ ${[...['a', 'b'].slice(upTo(2)).map((key) => `${key}: ${part()}`), ...rest()].join(', ')} }`;
    return { text, names };
  }

  /** A function as an expression. */
  function maker(place: Place, depth: number, mayBeOdd = true): string {
    // What is missing is made good before the function begins, where nobody can wait or give out anything.
    const before: Place = { ...place, isGenerator: false, isAsync: false };
    const params = Array.from({ length: upTo(3) }, () => target(before, 1));
    const own = params.flatMap(({ names }) => names);
    const kind = mayBeOdd ? pick(['arrow', 'arrow', 'plain', 'generator', 'async']) : 'arrow';
    const inside: Place = { names: [...place.names, ...own], free: [...place.free, ...own], labels: [], isLoop: false, isFunction: true, isGenerator: kind === 'generator', isAsync: kind === 'async' };
    const given = params.map(({ text }) => (chance(0.25) ? `${text} = ${expression(before, 1)}` : text)).join(', ');
    const body = `{ spend(); ${block(inside, depth, 2)} return ${expression(inside, depth)}; }`;
    if (kind === 'arrow') return chance(0.5) ? `(${given}) => (spend(), ${expression({ ...inside }, depth)})` : `(${given}) => ${body}`;
    if (kind === 'plain') return `function ${chance(0.5) ? fresh('f') : ''}(${given}) ${body}`;
    if (kind === 'async') return `(...all) => (async (${given}) => ${body})(...all).catch((error) => say(error))`;
    return `(...all) => [...(function* (${given}) ${body})(...all)]`;
  }

  function classText(place: Place, depth: number): string {
    const inside = { ...place, labels: [], isLoop: false, isFunction: true, isGenerator: false, isAsync: false };
    const value = () => expression(inside, depth);
    const members = [
      () => `a = ${value()};`, () => `static a = ${value()};`, () => `#p = ${value()}; get b() { return this.#p; } set b(x) { this.#p = x; say('set', x); }`,
      () => `m(x = ${value()}) { ${block(inside, depth - 1, 1)} return [x, this.a]; }`, () => `static { say(this.name, ${value()}); }`, () => `['c' + ${upTo(3)}]() { return super.toString === undefined; }`,
    ].filter(() => chance(0.4)).map((each) => each());
    return `{ ${members.join(' ')} }`;
  }

  /** Statements one after the other, each of which sees what those before it have declared. */
  function block(outer: Place, depth: number, most: number): string {
    const place = { ...outer, names: [...outer.names], free: [...outer.free] };
    return several(most, () => statement(place, depth), ' ');
  }

  function statement(place: Place, depth: number): string {
    const value = (deep = 2) => expression(place, Math.min(depth, deep));
    const inner = (more: Partial<Place> = {}) => `{ ${block({ ...place, ...more }, depth - 1, 3)} }`;
    const kinds: (() => string)[] = [
      () => `say(${value(3)}, ${value()});`,
      () => `${value(3)};`.replace(/^(?=[{]|function|class|async|let)/, '0, '),
      () => {
        const word = pick(['let', 'let', 'const', 'var']);
        const { text, names } = target(place, 2);
        const line = `${word} ${text} = ${value(3)};`;
        place.names.push(...names);
        if (word !== 'const') place.free.push(...names);
        return line;
      },
    ];
    if (depth > 0) {
      const loop = (head: (name: string) => string, names: string[] = []) => {
        const label = chance(0.3) ? fresh('l') : null;
        const inside = { isLoop: true, labels: label ? [...place.labels, label] : place.labels, names: [...place.names, ...names] };
        return `${label ? `${label}: ` : ''}${head(inner(inside))}`;
      };
      const [name, other] = [fresh(), fresh()];
      kinds.push(
        () => `if (${value()}) ${inner()}${chance(0.5) ? ` else ${inner()}` : ''}`,
        () => loop((body) => `for (let ${name} = 0; ${name} < ${1 + upTo(4)} && spend(); ${name}++) ${body}`, [name]),
        () => loop((body) => `for (const ${name} of [${value()}, ${value()}, ${value()}]) ${body}`, [name]),
        () => loop((body) => `for (const ${name} of ${value()}) ${body}`, [name]),
        () => loop((body) => `for (const ${name} in ${value()}) ${body}`, [name]),
        () => loop((body) => `for (const [${name}, ${other} = ${value()}] of [[${value()}], [${value()}, ${value()}]]) ${body}`, [name, other]),
        () => `{ let ${name} = 0; ${loop((body) => `do ${body} while (++${name} < 3 && spend());`, [name])} }`,
        () => `try ${inner()} catch (${name}) { say(${name}); ${block({ ...place, names: [...place.names, name] }, depth - 1, 2)} }${chance(0.4) ? ` finally ${inner({ labels: [], isLoop: false })}` : ''}`,
        () => `try ${inner()} finally ${inner()}`,
        () => `switch (${value()}) { ${several(4, () => `${chance(0.8) ? `case ${value()}` : 'case 1'}: ${inner()}${chance(0.5) ? ' break;' : ''}`, ' ')} default: ${inner()} }`,
        () => {
          const given = fresh('f');
          const inside = { ...place, names: [...place.names, name], free: [...place.free, name], labels: [], isLoop: false, isFunction: true, isGenerator: false, isAsync: false };
          const line = `function ${given}(${name}) { spend(); ${block(inside, depth - 1, 3)} return ${expression(inside, 1)}; }`;
          place.names.push(given);
          return line;
        },
        () => {
          const given = fresh('C');
          const line = `class ${given}${chance(0.3) ? ' extends Object' : ''} ${classText(place, Math.min(1, depth - 1))} say(new ${given}(), ${given}.a);`;
          place.names.push(given);
          return line;
        },
        () => inner(),
      );
      if (place.isAsync) kinds.push(() => loop((body) => `for await (const ${name} of [${value()}, Promise.resolve(${value()})]) ${body}`, [name]));
    }
    if (place.isLoop) kinds.push(() => `if (${value()}) ${pick(['break', 'continue'])};`);
    if (place.labels.length) kinds.push(() => `if (${value()}) ${pick(['break', 'continue'])} ${pick(place.labels)};`);
    if (place.isFunction) kinds.push(() => `if (${value()}) return ${value()};`);
    kinds.push(() => `if (${value()}) throw ${pick([value(), `new TypeError('t')`])};`);
    return pick(kinds)();
  }

  const top: Place = { names: [], free: [], labels: [], isLoop: false, isFunction: false, isGenerator: false, isAsync: true };
  const lines = Array.from({ length: 3 + upTo(6) }, () => statement(top, 3));
  return `${LIMITS}${lines.join('\n')}\nsay(${top.names.slice(0, 8).join(', ')});`;
};
