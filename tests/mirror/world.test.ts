/**
 * The stand-ins for what Node.js and the browser bring along are held against the originals, on random values and on those that are easy to
 * get wrong. They are plain modules, so here they run in the host like their originals do. That they run in the machine as well is shown by
 * every test that is run there.
 */

import original from 'node:assert/strict';
import assert from 'node:assert/strict';
import test from 'node:test';
import own from '../../src/mirror/world/assert.ts';
import * as page from '../../src/mirror/world/page.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

const outcome = (run: () => unknown) => {
  try {
    run();
    return 'held';
  } catch {
    return 'complained';
  }
};

class Point {
  x: unknown;
  constructor(x: unknown) {
    this.x = x;
  }
}
const KEYS = ['a', 'b', 'c'];
/** Few different parts, so that two of these are often the same and often nearly so. */
const value: Gen<unknown> = (random) => {
  const make = (depth: number): unknown => {
    const pick = Math.floor(random() * (depth > 2 ? 8 : 20));
    const few = () => Array.from({ length: Math.floor(random() * 3) }, () => make(depth + 1));
    const some = () => Object.fromEntries(KEYS.filter(() => random() < 0.4).map((key) => [key, make(depth + 1)]));
    switch (pick) {
      case 0: return 0;
      case 1: return -0;
      case 2: return NaN;
      case 3: return random() < 0.5;
      case 4: return ['', 'a', 'b'][Math.floor(random() * 3)];
      case 5: return [null, undefined][Math.floor(random() * 2)];
      case 6: return BigInt(Math.floor(random() * 2));
      case 7: return Math.floor(random() * 3);
      case 8: case 9: return new Set(few());
      case 10: case 11: return new Map(few().map((key) => [key, make(depth + 1)]));
      case 12: return new Date(Math.floor(random() * 2));
      case 13: return random() < 0.5 ? /a/g : /a/;
      case 14: return Float32Array.from({ length: 2 }, () => Math.floor(random() * 2));
      case 15: return new Point(make(depth + 1));
      case 16: return random() < 0.5 ? new Error('a') : new TypeError('a');
      case 17: case 18: return few();
      default: return some();
    }
  };
  return make(0);
};

test('the stand-in for assert holds where the original holds, and complains where it complains', () => {
  let [held, all] = [0, 0];
  forAll(gen.record({ a: value, b: value }), ({ a, b }) => {
    for (const name of ['equal', 'notEqual', 'deepEqual', 'notDeepEqual'] as const) {
      for (const [one, other] of [[a, b], [a, structuredClone(a)], [a, a]]) {
        const expected = outcome(() => original[name](one, other));
        original.equal(outcome(() => own[name](one, other)), expected, name);
        if (name === 'deepEqual') [held, all] = [held + Number(expected === 'held'), all + 1];
      }
    }
    original.equal(outcome(() => own.ok(a)), outcome(() => original.ok(a)));
  }, { runs: 3000 });
  // Chance seldom makes two of the same in one set. Each of them needs a partner that no other has.
  for (const wrap of [(...all: unknown[]) => new Set(all), (...all: unknown[]) => new Map(all.map((each) => [each, 1]))]) {
    original.equal(outcome(() => own.deepEqual(wrap([1], [1]), wrap([1], [2]))), 'complained');
    original.equal(outcome(() => own.deepEqual(wrap([1], [2], [1]), wrap([2], [1], [1]))), 'held');
  }
  original.ok(held > all / 4 && held < all, `${held} of ${all}`);
});

test('what is thrown is judged alike, whatever is expected of it', async () => {
  const thrown = [new TypeError('a cat'), new RangeError('a dog'), 'a cat', undefined, Object.assign(new Error('a cat'), { code: 7 })];
  const expected = [undefined, /cat/, /^TypeError: a/, TypeError, Error, { message: 'a cat' }, { name: 'TypeError', message: /cat/ }, { code: 7 }, (error: unknown) => error === 'a cat', () => false, 'a message'];
  for (const what of thrown) {
    const run = () => {
      throw what;
    };
    for (const wish of expected) {
      // The original refuses to guess whether a text that was thrown was meant as the message.
      if (typeof what === 'string' && wish === 'a message') continue;
      const both = [original, own].map((each) => outcome(() => each.throws(run, wish as RegExp)));
      assert.equal(both[1], both[0], `${String(what)} against ${String(wish)}`);
      const later = await Promise.all([original, own].map((each) => each.rejects(async () => run(), wish as RegExp).then(() => 'held', () => 'complained')));
      assert.equal(later[1], later[0], `${String(what)} later against ${String(wish)}`);
    }
  }
  for (const each of [original, own]) {
    assert.equal(outcome(() => each.throws(() => {})), 'complained');
    assert.equal(outcome(() => each.doesNotThrow(() => {})), 'held');
    assert.equal(outcome(() => each.doesNotThrow(() => each.fail())), 'complained');
    assert.deepEqual([outcome(() => each.match('cat', /a/)), outcome(() => each.match('cat', /b/)), outcome(() => each.doesNotMatch('cat', /a/))], ['held', 'complained', 'complained']);
  }
});

test('an address is read and spelled as a browser does it', () => {
  const letters = ['a', 'B', '7', ' ', '+', '%', '&', '=', '?', '#', '~', "'", '(', '*', '-', '_', '.', 'é', '한', '🙂', '%20', '%ED%95%9C', '%zz', '%ED%95', '%9C', '%f0%9f', '%C0%80', '%E0%80', '%f4%90'];
  const text = gen.array(gen.pick(letters), 0, 12);
  // Node.js reads an address wrong in which other letters stand beside a percent sign. A browser would never send one.
  const written = gen.array(gen.pick(letters.filter((letter) => letter.charCodeAt(0) < 128)), 0, 12);
  forAll(gen.record({ address: written, name: text, other: text }), ({ address, name, other }) => {
    const both = [URLSearchParams, page.URLSearchParams].map((Kind) => {
      const made = new Kind(address.join(''));
      const seen: unknown[] = [made.toString(), made.size, [...made]];
      made.append(name.join(''), 'x');
      made.append('a', other.join(''));
      seen.push(made.get('a'), made.getAll('a'), made.has(name.join('')), made.toString());
      made.set('a', 'first');
      made.sort();
      seen.push(made.toString());
      made.delete(name.join(''));
      made.forEach((value, key) => seen.push([key, value]));
      return [...seen, [...made.keys()], [...made.values()], new Kind(Object.fromEntries(made)).toString()];
    });
    assert.deepEqual(both[1], both[0]);
  }, { runs: 2000 });
});

test('listeners are told in order, once if they want it so, and not after they have left', () => {
  const order = gen.array(gen.record({ act: gen.int(0, 4), who: gen.int(0, 3), type: gen.int(0, 1), once: gen.pick([true, false]), capture: gen.pick([true, false]) }), 1, 25);
  forAll(order, (acts) => {
    const both = [{ EventTarget, Event }, page].map((kind) => {
      const heard: string[] = [];
      const target = new kind.EventTarget() as EventTarget;
      const listeners = [0, 1, 2, 3].map((who) => (event: Event) => {
        heard.push(`${who} ${event.type}`);
        if (who === 1) target.removeEventListener('a', listeners[2]);
        // In Node.js one that comes while its own event is being told still hears it. In a browser it does not.
        if (who === 2) target.addEventListener(event.type === 'a' ? 'b' : 'a', listeners[3]);
        if (who === 3) event.preventDefault();
        if (who === 0 && heard.length % 3 === 0) event.stopImmediatePropagation();
      });
      for (const { act, who, type, once, capture } of acts) {
        const name = 'ab'[type];
        if (act < 2) target.addEventListener(name, listeners[who], { once, capture });
        else if (act === 2) target.removeEventListener(name, listeners[who], { capture });
        else heard.push(String(target.dispatchEvent(new kind.Event(name, { cancelable: once }) as Event)));
      }
      return heard;
    });
    assert.deepEqual(both[1], both[0]);
  }, { runs: 1500 });
});

test('a copy is made like the original and shares nothing with it', () => {
  forAll(value, (one) => {
    // A class and the kind of an error are lost on the way in both, but the original keeps the name of an error.
    const plain = (each: unknown): boolean => !(each instanceof Error || each instanceof Point) && (typeof each !== 'object' || each === null
      || [...(each instanceof Map ? [...each].flat() : each instanceof Set ? each : Object.values(each))].every(plain));
    if (!plain(one)) return;
    const copy = page.structuredClone(one);
    assert.deepEqual(copy, structuredClone(one));
    if (typeof one === 'object' && one !== null) assert.notEqual(copy, one);
  }, { runs: 1500 });
  const ring: { self?: unknown; list: unknown[] } = { list: [] };
  ring.self = ring.list[0] = ring;
  const copy = page.structuredClone(ring);
  assert.ok(copy.self === copy && copy.list[0] === copy && copy !== ring);
  assert.throws(() => page.structuredClone({ run: () => 1 }));
});
