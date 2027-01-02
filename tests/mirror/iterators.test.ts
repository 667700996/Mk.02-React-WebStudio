/**
 * Iterators that are made of others are lazy, so what matters is not only what comes out of a chain but who was asked for what, and when, and
 * who was told that it is over. The program writes all of that down, in the machine and in the engine that runs these tests.
 */

import test from 'node:test';
import { agree } from '../support/engines.ts';
import { forAll, gen } from '../support/property.ts';

/** Gives out numbers, tells when it is asked and when it is closed, and may throw at either. */
const TELLING = `
  const telling = (name, count, trouble) => {
    let i = 0;
    return Object.setPrototypeOf({
      next(...given) { log(name, 'next', given.length); if (trouble === 'next' && i === 2) throw new RangeError(name); return i < count ? { value: i++, done: false } : { value: 'end', done: true }; },
      return(...given) { log(name, 'return', given.length); if (trouble === 'return') throw new SyntaxError(name); return trouble === 'odd' ? 1 : {}; },
    }, Iterator.prototype);
  };
`;

test('a chain of helpers asks for no more than it needs, and closes what it leaves', () => {
  const TURNS = ['(x, i) => x * 10 + i', '(x) => x % 2', '(x, i) => i < 2', '(x) => { if (x === 2) throw new TypeError("turn"); return x; }', '() => undefined'];
  const INNER = ['(x) => [x, x + 1]', '(x) => telling("inner", 2)', '(x) => x > 1 ? [] : telling("inner", 3, "return")', '(x) => "ab"', '(x) => new Set([x])', '(x) => 5'];
  const link = (random: () => number): string => {
    const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)];
    const name = pick(['map', 'filter', 'take', 'drop', 'flatMap'] as const);
    return `.${name}(${name === 'take' || name === 'drop' ? pick(['0', '1', '2', '2.9', '"3"', 'Infinity']) : pick(name === 'flatMap' ? INNER : TURNS)})`;
  };
  const end = gen.pick([
    '.toArray()', '.reduce((a, b, i) => a + "," + b + i)', '.reduce((a, b) => [a, b], 0)', '.forEach((x, i) => log(x, i))', '.some((x) => x > 2)', '.every((x) => x < 2)', '.find((x) => x === 1)',
    '.return()', '[Symbol.toStringTag]',
  ]);
  const trouble = gen.pick(['', '', '', 'next', 'return', 'odd']);
  forAll(gen.record({ count: gen.int(0, 5), trouble, chain: gen.array(link, 0, 4), end }), ({ count, trouble: what, chain, end: last }) => {
    agree(`${TELLING}
      attempt(() => telling('outer', ${count}, '${what}')${chain.join('')}${last});
      const slow = (() => { try { return telling('again', ${count}, '${what}')${chain.join('')}; } catch (error) { log(error.name); } })();
      if (slow) for (const way of ['next', 'next', 'return', 'next', 'return']) attempt(() => slow[way]());`);
  }, { runs: 400 });
});

test('the class of iterators, and what may be made into one', () => {
  agree(`${TELLING}
    class Steps extends Iterator { n = 0; next() { return { value: this.n++, done: this.n > 4 }; } }
    tell([...new Steps()], new Steps().map((x) => x * 2).toArray(), new Steps() instanceof Iterator, Object.prototype.toString.call(new Steps()));
    attempt(() => new Iterator()); attempt(() => Iterator()); tell(Iterator.name, Iterator.length, (function* () {})() instanceof Iterator);
    tell(Iterator.from('a🙂').toArray(), Iterator.from([1, 2]).next(), Iterator.from({ next: () => ({ done: true, value: 7 }) }).next());
    const plain = { next() { return { value: this === plain, done: false }; } };
    const wrapped = Iterator.from(plain); tell(wrapped.next(), wrapped.return(), wrapped === plain, Iterator.from(wrapped) === wrapped);
    attempt(() => Iterator.from(5)); attempt(() => Iterator.from({}).next()); attempt(() => Iterator.from({ [Symbol.iterator]: () => 1 }));
    for (const bad of [undefined, NaN, -1, 'x', {}]) attempt(() => [].values().take(bad));
    attempt(() => [].values().map(1)); attempt(() => [].values().reduce((a) => a)); attempt(() => Iterator.prototype.map.call(1, () => 1));
    const naturals = function* () { try { for (let i = 0; ; i++) yield i; } finally { log('put away'); } };
    tell(naturals().filter((x) => x % 7 === 3).map((x) => x ** 2).drop(1).take(3).toArray());
    const own = naturals().map(() => own.next()); attempt(() => own.next());
    for (const name of ['map', 'flatMap', 'take', 'toArray', 'reduce']) tell(Iterator.prototype[name].name, Iterator.prototype[name].length);
    const helper = [1].values().map((x) => x); tell(String(helper), Object.keys(helper), typeof helper.throw, [...Object.getOwnPropertyNames(Object.getPrototypeOf(helper))]);`);
});

test('a list of what has to be waited for', () => {
  agree(`
    const later = (value, wait) => new Promise((resolve) => setTimeout(resolve, wait, value));
    const said = (promise) => promise.then((value) => tell(value), (error) => log('thrown', show(error)));
    await said(Array.fromAsync([later(1, 30), 2, later(3, 10)]));
    await said(Array.fromAsync((async function* () { yield 1; yield later(2, 5); })(), async (x, i) => [x, i]));
    await said(Array.fromAsync({ length: 2, 0: later('a', 1), 1: 'b' }, function (x) { return [x, this.of]; }, { of: 'me' }));
    await said(Array.fromAsync((function* () { try { yield 1; yield 2; } finally { log('closed'); } })(), () => { throw new TypeError(); }));
    await said(Array.fromAsync([1, Promise.reject(new RangeError())])); await said(Array.fromAsync(null)); await said(Array.fromAsync([], 1)); await said(Array.fromAsync(new Set([1])));`);
});

test('nothing is ever given back, and nobody is told that it was', () => {
  agree(`
    const registry = new FinalizationRegistry(() => log('never')); const key = {};
    tell(registry.register({}, 1, key), registry.unregister(key), registry.unregister(key), new WeakRef(key).deref() === key);
    attempt(() => new FinalizationRegistry()); attempt(() => registry.register(1)); attempt(() => registry.register(key, key)); attempt(() => registry.unregister(1));
    tell([registry, new WeakRef(key), Reflect].map((each) => Object.prototype.toString.call(each)));`);
});
