/**
 * Random programs in which numbers travel far. They are put into lists, objects, maps and typed arrays, handed to functions, kept by
 * closures, given out by generators, thrown and caught, and taken out again somewhere else. At the end a few of them are logged.
 *
 * Which way is taken depends on few of them, so that most can be changed without going another way. What is set up in front of all that
 * ends with a call of `begin`.
 */

import type { Gen } from '../support/property.ts';

export const tangled: Gen<string> = (random) => {
  const upTo = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]): T => from[upTo(from.length)];
  let count = 0;
  const fresh = () => `v${count++}`;
  const numbers: string[] = ['one', 'two'];
  /** Lists of at least three numbers. */
  const lists: string[] = ['row'];

  function number(depth = 2): string {
    if (!depth || random() < 0.3) return random() < 0.75 ? pick(numbers) : String(upTo(90));
    const inner = () => number(depth - 1);
    const list = () => (random() < 0.5 ? pick(lists) : `[${inner()}, ${inner()}, ${inner()}]`);
    return pick<() => string>([
      () => `(${inner()} ${pick(['+', '-', '*', '^'])} ${inner()})`,
      () => `(${inner()} ${pick(['+', '-'])} ${inner()})`,
      () => `${list()}[${upTo(3)}]`,
      () => `(-${inner()})`,
      () => `Math.max(${inner()}, ${inner()})`,
      () => `((x, { y }) => x - y)(${inner()}, { y: ${inner()} })`,
      () => `${list()}.reduce((sum, x) => sum + x${random() < 0.5 ? ', 0' : ''})`,
      () => `(flag ? ${inner()} : ${inner()})`,
      () => `(${pick(['none', '(flag && none)'])} ?? ${inner()})`,
      () => `${list()}.at(${upTo(6) - 3})`,
      () => `[...${list()}].${pick(['pop', 'shift'])}()`,
      () => `fold(${list()}, ${inner()})`,
      () => `JSON.parse(JSON.stringify({ a: [${inner()}] })).a[0]`,
      () => `[...give(${list()})][${upTo(3)}]`,
      () => `new Point(${inner()}, ${inner()}).${pick(['x', 'y', 'sum', 'secret()'])}`,
      () => `new Map([[1, ${inner()}], [2, ${inner()}]]).get(${1 + upTo(2)})`,
      () => `Object.values({ a: ${inner()}, b: ${inner()} })[${upTo(2)}]`,
      () => `({ ...{ a: ${inner()} }, b: ${inner()} }).${pick(['a', 'b'])}`,
      () => `caught(() => { throw ${inner()}; })`,
    ])();
  }
  const list = (): string => pick<() => string>([
    () => `[${number()}, ${number()}, ${number()}]`,
    () => `${pick(lists)}.map((x${random() < 0.5 ? ', i' : ''}) => x + ${random() < 0.5 ? number(1) : '1'})`,
    () => `${pick(lists)}.slice()`,
    () => `${pick(lists)}.concat(${number(1)})`,
    () => `[...${pick(lists)}, ${number(1)}]`,
    () => `[...Float64Array.from(${pick(lists)})]`,
    () => `[...${pick(lists)}].reverse()`,
    () => `Array.from(${pick(lists)}, (x) => x * 2)`,
    () => `[...${pick(lists)}.entries()].map(([, x]) => x)`,
    () => `[...give(${pick(lists)})]`,
  ])();

  function statement(depth: number): string {
    const inner = () => Array.from({ length: 1 + upTo(2) }, () => statement(depth - 1)).join(' ');
    /** What is declared in a block is not seen outside. */
    const block = () => {
      const [before, lengths] = [numbers.length, lists.length];
      const text = inner();
      numbers.length = before;
      lists.length = lengths;
      return `{ ${text} }`;
    };
    const kinds: (() => string)[] = [
      () => {
        const [value, name] = [number(3), fresh()];
        numbers.push(name);
        return `let ${name} = ${value};`;
      },
      () => {
        const [value, name] = [list(), fresh()];
        lists.push(name);
        return `const ${name} = ${value};`;
      },
      () => `${pick(numbers)} ${pick(['=', '+=', '-='])} ${number()};`,
      () => `${pick(numbers)}++;`,
      () => `${pick(lists)}[${upTo(3)}] = ${number()};`,
      () => `box.${pick(['a', 'b'])} = ${number()};`,
      () => `${pick(numbers)} = box.${pick(['a', 'b'])};`,
      () => `bump(${number(1)});`,
      () => `${pick(numbers)} = kept();`,
      () => `table.set(${upTo(3)}, ${number()});`,
      () => `${pick(numbers)} = table.get(${upTo(3)}) ?? 0;`,
      () => `shared[${upTo(6)}] = ${number()};`,
      () => `bytes.setInt${pick(['8', '16', '32'])}(${upTo(16)}, ${number()});`,
      () => `${pick(numbers)} = bytes.getInt16(${upTo(18)});`,
      () => `wide.set(${pick(lists)}.slice(0, 2), ${upTo(2)});`,
      () => `wide.fill(${number(1)}, ${upTo(3)});`,
      () => `${pick(numbers)} = wide[${upTo(3)}];`,
      () => `[${pick(numbers)}, ${pick(numbers)}] = [${number(1)}, ${number(1)}];`,
      () => `log(${number(1)});`,
      () => `log(${pick(numbers)});`,
    ];
    if (depth) kinds.push(
      () => `if (${pick(['flag', '!flag', 'two > one'])}) ${block()}${random() < 0.5 ? ` else ${block()}` : ''}`,
      () => `for (let i = 0; i < ${1 + upTo(3)}; i++) ${block()}`,
      () => `try ${block()} finally ${block()}`,
      () => {
        const name = fresh();
        numbers.push(name);
        const text = block();
        numbers.splice(numbers.indexOf(name), 1);
        return `for (const ${name} of ${pick(lists)}) ${text.replace('{', `{ let copy = ${name}; log(copy); `)}`.replace(`const ${name}`, `let ${name}`);
      },
    );
    return pick(kinds)();
  }

  const body = Array.from({ length: 6 + upTo(10) }, () => statement(2)).join('\n');
  return `
const flag = true, none = undefined;
let one = 3, two = 5;
const row = [7, 11, 13];
const box = { a: 1, b: 2 };
const table = new Map([[0, 4], [1, 6]]);
const memory = new ArrayBuffer(24), shared = new Int32Array(memory), wide = new Int32Array(memory, 8, 3), bytes = new DataView(memory, 4);
let secret = 1;
const bump = (by) => { secret += by; }, kept = () => secret;
class Point { #s; constructor(x, y) { this.x = x; this.y = y; this.#s = x * 2; } get sum() { return this.x + this.y; } secret() { return this.#s; } }
function* give(list) { for (const each of list) yield each + 1; }
const fold = (list, start) => { let sum = start; for (const each of list) sum = sum * 2 + each; return sum; };
const caught = (run) => { try { run(); return 0; } catch (error) { return error; } };
begin();
${body}
${numbers.map((name) => `log(${name});`).join(' ')}
${lists.map((name) => `log(${name}[${upTo(3)}]);`).join(' ')}
`;
};
