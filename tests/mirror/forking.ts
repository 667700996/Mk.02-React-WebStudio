/**
 * Random programs that do nothing but choose. A few variables are given one of two things, or nothing at all, by conditions in loops, in
 * loops that are left early, in `switch`, in `try` and in functions that return before they are done. Everything ends, whatever is turned
 * round on the way, and at the end all variables are logged.
 */

import type { Gen } from '../support/property.ts';

/** How many statements may lie in each other. */
const DEEP = 3;

export const forking: Gen<string> = (random) => {
  const upTo = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]): T => from[upTo(from.length)];
  const NAMES = ['a', 'b', 'c', 'd'];
  let count = 0;
  const number = (): string => pick<() => string>([
    () => String(upTo(9)), () => pick(NAMES), () => `(${pick(NAMES)} + ${upTo(5)})`, () => `(${condition()} ? ${pick(NAMES)} : ${upTo(9)})`, () => `least(${pick(NAMES)}, ${upTo(9)})`,
  ])();
  const condition = (): string => {
    const one = () => `${pick(NAMES)} ${pick(['<', '>', '===', '!=='])} ${upTo(7)}`;
    return random() < 0.3 ? `${one()} ${pick(['&&', '||'])} ${one()}` : one();
  };
  const give = () => `${pick(NAMES)} ${pick(['=', '+=', '='])} ${number()};`;

  function statement(depth: number, inLoop: boolean): string {
    const block = (isLoop = inLoop) => `{ ${Array.from({ length: 1 + upTo(3) }, () => statement(depth - 1, isLoop)).join(' ')} }`;
    const kinds: (() => string)[] = [give, give, () => `${pick(NAMES)}++;`];
    // What a function would have done that was not called is not known, so it is always called.
    if (depth === DEEP) kinds.push(() => `raise(${number()});`);
    if (depth) kinds.push(
      () => `if (${condition()}) ${block()}`,
      () => `if (${condition()}) ${block()} else ${block()}`,
      () => `for (let i${count} = 0; i${count} < ${1 + upTo(3)}; i${count++}++) ${block(true)}`,
      () => `for (const each of [${number()}, ${number()}]) { if (each > ${upTo(6)}) ${pick(NAMES)} = each; ${statement(depth - 1, true)} }`,
      () => `try { ${statement(depth - 1, inLoop)} if (${condition()}) throw ${number()}; ${give()} } catch (error) { ${pick(NAMES)} = error; } ${random() < 0.3 ? `finally ${block()}` : ''}`.replace(/} (finally|$)/, '} $1'),
      () => `switch (${pick(NAMES)}) { case ${upTo(5)}: ${give()} ${random() < 0.5 ? 'break;' : ''} case ${upTo(5)}: ${give()} break; default: ${give()} }`,
      () => `{ let tries = 0; do { ${give()} } while (tries++ < 2 && (${condition()})); }`,
      () => `${pick(NAMES)} = ((x) => { let y = ${upTo(9)}; if (x > ${upTo(6)}) return y; if (x === ${upTo(6)}) y = x; return y + 1; })(${number()});`,
      () => `${condition()} && (${pick(NAMES)} = ${number()});`,
    );
    if (inLoop) kinds.push(() => `if (${condition()}) ${pick(['break', 'continue'])};`);
    return pick(kinds)();
  }

  return `
let a = 1, b = 4, c = 2, d = 6;
const least = (one, other) => { let found = one; if (other < one) found = other; return found; };
const raise = (to) => { if (to > 5) return; if (to > d) d = to; };
${Array.from({ length: 4 + upTo(6) }, () => statement(DEEP, false)).join('\n')}
log(a); log(b); log(c); log(d);
`;
};
