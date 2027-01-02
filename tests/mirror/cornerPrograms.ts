/** Programs that go into the corners of the language, one corner each. They tell what they see, so two engines can be held against each other. */

export const PROGRAMS: Record<string, string> = {
  'simple values and how one becomes another': `
    tell(typeof undefined, typeof nowhere, void 0, null ?? 1, 0 || 2, 0 ?? 3, 1 && 2, '5' * '2', '5' + 2, [] + {}, [] == false);
    tell(null == undefined, null == 0, '1' == 1, NaN != NaN, 1 < 2 < 3, 3 > 2 > 1, '10' < '9', 10 < '9', 5 % -3, -5 % 3, 2 ** 3 ** 2);
    tell(~5, 1 << 33, -1 >>> 0, -1 >> 1, 5 & 3, 5 | 3, 5 ^ 3, 1n << 70n, 7n / 2n, -7n % 3n, 1n < 2, 2n == 2);
    attempt(() => 1n + 1); attempt(() => +1n); attempt(() => 1n / 0n); attempt(() => 2n ** -1n); attempt(() => Symbol() + '');
    const asked = { [Symbol.toPrimitive](hint) { return hint; } };
    tell(asked + '', \`\${asked}\${0}\`, +asked, asked * 1, asked < 1);
  `,
  'names, where they can be seen and when': `
    attempt(() => nowhere); attempt(() => { const c = 1; c = 2; }); attempt(() => { early; let early = 1; }); attempt(() => typeof early2, 1);
    var twice = 1; var twice; tell(twice);
    const keepers = []; for (let i = 0; i < 3; i++) keepers.push(() => i++);
    tell(keepers.map((each) => each()), keepers.map((each) => each()));
    tell(later()); function later() { return 'up here already'; }
    { function inner() { return 1; } tell(inner()); }
    switch (1) { case 0: let between; case 1: attempt(() => between); }
  `,
  'functions, what they are given and what they are called on': `
    function told(a, b) { arguments[0] = 9; const inside = () => arguments[1]; return [a, arguments.length, [...arguments], inside()]; }
    tell(told(1, 2, 3), told.length, told.name, told.call(0, 1), told.apply(0, [1, 2]));
    const bound = told.bind(null, 7); tell(bound(8), bound.name, bound.length);
    const fills = ({ a, b } = {}, [c] = [9], ...rest) => [a, b, c, rest]; tell(fills(), fills({ a: 1 }, [2], 3, 4), fills.length);
    function Made(a) { this.a = a; return undefined; } tell(new Made(1), Made.prototype.constructor === Made, (function () { return this; })());
    function Odd() { return { odd: new.target === Odd }; } tell(new Odd(), Odd().odd, String((x) => x + 1));
    const deep = (n) => (n ? deep(n - 1) + 1 : 0); tell(deep(500)); attempt(() => { const endless = () => endless(); endless(); });
  `,
  'taking things apart': `
    const { a = 1, b: { c: [, d = 4] = [] } = {}, ...others } = { a: null, e: 5, f: 6 }; tell(a, d, others);
    let p, q; [p, q] = [1, 2]; [p, q] = [q, p]; tell(p, q);
    const to = {}; ({ x: to.y, z: to['w'] = 3 } = { x: 1 }); tell(to);
    const [first = tell('asked'), , ...rest] = [undefined, 2, 3, 4]; tell(first, rest);
    attempt(() => { const { x } = null; }); attempt(() => { const [x] = {}; }); attempt(() => { const [x] = 5; });
    const shut = { [Symbol.iterator]() { return { next: () => ({ value: 1, done: false }), return() { tell('shut'); return {}; } }; } };
    const [one, two] = shut; tell(one, two); attempt(() => { const [x = (() => { throw 1; })()] = [undefined]; });
  `,
  'objects, their properties and what stands behind them': `
    const o = { a: 1, get b() { return this.a + 1; }, set b(v) { this.a = v; }, ['c' + 1]: 3, 2: 'two', ...{ e: 5, a: 9 } }; o.b = 4; tell(o);
    const fixed = {}; Object.defineProperty(fixed, 'x', { value: 1 }); attempt(() => { fixed.x = 2; }); attempt(() => { delete fixed.x; });
    Object.freeze(fixed); attempt(() => { fixed.y = 1; }); tell(Object.isFrozen(fixed), Reflect.ownKeys({ b: 1, 2: 1, a: 1, 1: 1, [Symbol.iterator]: 1 }));
    const child = Object.create({ inherited: 1 }, { own: { value: 2, enumerable: true }, hidden: { value: 3 } });
    tell(child, child.hidden, child.inherited, 'inherited' in child, Object.hasOwn(child, 'inherited')); for (const key in child) tell(key);
    const up = { f() { return super.toString === Object.prototype.toString; }, __proto__: { z: 1 } }; tell(up.f(), up.z);
    let none = null; tell(none?.a.b.c, none?.[1], none?.(), o.a?.toFixed(1)); attempt(() => none.a); attempt(() => none.a());
  `,
  'classes and what nobody else can see of them': `
    class A {
      #x = 1; static count = 0; static #secret = 5; static { A.count = A.#secret + 1; }
      get x() { return this.#x; } set x(v) { this.#x = v; } #twice() { return this.#x * 2; } m() { return this.#twice(); } static is(o) { return #x in o; }
    }
    class B extends A { y = super.m(); constructor() { super(); this.x = 7; } m() { return super.m() + 1; } }
    const b = new B(); tell(b, b.x, b.m(), A.count, A.is(b), A.is({}), B.name, Object.getPrototypeOf(B) === A);
    attempt(() => A()); attempt(() => A.prototype.m.call({})); attempt(() => { class C extends 5 {} }); attempt(() => { class C extends A { constructor() {} } new C(); });
    const Named = class Inner { static self() { return Inner; } 'quoted key' = 1; [1 + 2] = 3; }; tell(Named.self() === Named, Named.name, new Named());
    class List extends Array { sum() { return this.reduce((x, y) => x + y, 0); } } const list = List.from([1, 2, 3]); tell(list.sum(), list.map((x) => x * 2) instanceof List);
    class Wrong extends Error { constructor(m) { super(m, { cause: 7 }); this.name = 'Wrong'; } } tell(new Wrong('hi'), String(new Wrong('hi')), String(b.m));
  `,
  'loops, labels and ways out of them': `
    outer: for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { if (j === 1) continue outer; if (i === 2) break outer; tell(i, j); }
    const both = () => { try { return 1; } finally { return 2; } }; tell(both());
    const through = () => { for (const x of [1, 2]) { try { continue; } finally { tell('on the way ' + x); } } return 'end'; }; tell(through());
    try { try { throw 1; } finally { tell('between'); } } catch (x) { tell(x); } try { throw 2; } catch { tell('unnamed'); }
    switch (3) { case 1: tell('a'); default: tell('d'); case 2: tell('b'); break; case 4: tell('c'); }
    for (const x in 'ab') tell(x); for (const x in null) tell(x); for (const x in { 2: 0, 1: 0, b: 0, a: 0 }) tell(x);
    let n = 0; do { n++; if (n === 2) continue; if (n > 3) break; } while (n < 10); tell(n); a: { b: { break a; } tell('never'); }
  `,
  'generators': `
    const f = function* () { try { const x = yield 1; tell(x); yield* [2, 3]; return 4; } finally { tell('over'); } };
    const g = f(); tell(g.next(), g.next('given'), g.next(), g.return(9), g.next()); tell([...f()]); const [only] = f(); tell(only);
    const h = (function* () { try { yield 1; } catch (e) { tell('caught', e); yield 2; } })(); h.next(); tell(h.throw(5), h.next());
    function* late(a = tell('first')) { tell('then'); return yield; } const l = late(); tell('now'); l.next(); tell(l.next(4));
    tell([...(function* () { const r = yield* (function* () { yield 1; return 2; })(); yield r; })()]); attempt(() => { const self = (function* () { self.next(); })(); self.next(); });
  `,
  'what is waited for, and in which order': `
    const late = new Promise((done) => setTimeout(() => done('late'), 5)); setTimeout(() => tell('sooner'), 1); tell('first'); Promise.resolve().then(() => tell('soon')); queueMicrotask(() => tell('as soon'));
    const a = async () => { tell('inside'); await null; tell('after'); throw new TypeError('x'); }; try { await a(); } catch (e) { tell(e); } tell(await late);
    tell(await Promise.all([1, Promise.resolve(2)]), await Promise.allSettled([Promise.reject(1), 2]), await Promise.race([new Promise(() => {}), 3]));
    try { await Promise.any([Promise.reject(1)]); } catch (e) { tell(e, e.errors); } Promise.reject(1).finally(() => tell('anyway')).catch((e) => tell('caught', e));
    const count = async (name) => { for (let i = 0; i < 3; i++) { await null; tell(name, i); } };
    await Promise.all([count('a'), count('b'), (async () => { tell(await { then(done) { tell('asked'); done('like a promise'); } }); })()]);
    class Mine extends Promise {} tell(Mine.resolve(1).then(() => 1) instanceof Mine); const ends = Promise.withResolvers(); ends.resolve(4); tell(await ends.promise);
  `,
  'generators that wait': `
    const inner = async function* () { try { yield 'a'; yield 'b'; return 'end'; } finally { tell('inner over'); } };
    const g = async function* () { try { const x = yield* [Promise.resolve(1), 2]; tell('x', x); const y = yield* inner(); tell('y', y); } finally { tell('over'); } };
    for await (const v of g()) tell(v); for await (const v of g()) { tell(v); if (v === 'a') break; }
    const h = g(); tell(await h.next(), await h.return(Promise.resolve('r')), await h.next()); 
    // With yield* V8 does not wait for this promise, though the standard asks for it.
    const k = (async function* () { try { yield 1; } finally { tell('over'); } })(); await k.next();
    try { await k.return(Promise.reject(new TypeError('no'))); } catch (e) { tell(e); } const n = g(); tell(await Promise.all([n.next(), n.next(), n.next(), n.next()]));
    const shut = { [Symbol.iterator]() { let i = 0; return { next: () => ({ value: Promise.resolve(i++), done: i > 3 }), return() { tell('shut'); return {}; } }; } };
    for await (const x of shut) { tell(x); break; } try { for await (const x of [Promise.reject(7)]) tell(x); } catch (e) { tell(e); }
  `,
  'lists': `
    const a = [1, 2, 3, 4, 5]; tell(a.splice(1, 2, 'x', 'y', 'z'), a, a.slice(-2), a.at(-1), a.concat([9, [8]], 7), [1, [2, [3, [4]]]].flat(Infinity), a.join('+'));
    tell(a.reverse(), a.fill(0, 1, 3), a.copyWithin(0, 3), a.lastIndexOf(0), [NaN].includes(NaN), [NaN].indexOf(NaN), ['1', '2', '3'].map(parseInt));
    const holes = [, 1, , 2]; tell(holes, holes.map((x) => x), holes.findLastIndex((x) => x === undefined), Object.keys(holes)); holes[7] = 1; delete holes[7]; tell(holes); holes.length = 2; tell(holes);
    tell([5, 1, 10].sort(), ['b', undefined, 'a', , 'c'].sort(), [3, 1, 2].toSorted((x, y) => y - x), [1, 2, 3].with(1, 9), [1, 2, 3].toSpliced(1, 1), [...[7, 8].entries()]);
    attempt(() => { a.length = -1; }); attempt(() => new Array(-1)); attempt(() => Object.freeze([1]).push(2)); tell(Array.from({ length: 3 }, (_, i) => i * i), Array.of(7), new Array(3));
    tell(Array.prototype.map.call('ab', (x) => x + x), [].concat.apply([], [[1], [2, [3]]]), Object.groupBy([1, 2, 3], (x) => (x % 2 ? 'odd' : 'even')), String([null, undefined, 1, [2, [3]]]));
  `,
  'maps and sets, also while they are gone through': `
    const m = new Map([[1, 'a'], [NaN, 'b'], [-0, 'c']]); tell(m, m.get(NaN), m.get(0), m.size, m.delete(1), m.delete(1), [...m.keys()]); for (const [k] of m) { tell(k); if (k !== 9) m.set(9, 1); }
    const s = new Set([1, 2, 3]); const t = new Set([2, 3, 4]); tell(s.union(t), s.intersection(t), s.difference(t), s.symmetricDifference(t), s.isSubsetOf(t), s.isSupersetOf(new Set([1])), s.isDisjointFrom(new Set([9])));
    for (const x of s) if (x < 20) { s.delete(x); s.add(x + 10); } tell(s, Map.groupBy([1, 2, 3], (x) => x % 2));
    const k = {}; const w = new WeakMap([[k, 1]]); tell(w.get(k), w.has({}), w.delete(k), w.has(k)); attempt(() => w.set(1, 1)); attempt(() => Map()); attempt(() => new Map([1]));
  `,
  'numbers and their texts': `
    tell(Math.max(), Math.min(1, '0'), Math.hypot(3, 4), Math.round(-0.5), Math.trunc(-1.5), Math.clz32(1), Math.imul(3, -5), Number('0x1f'), Number(' 12 '), Number('1_0'), Number(null), Number(12n), Number([5]), Number({}));
    tell((25).toString(2), (0.1).toFixed(20), (1e21).toFixed(2), (1234.5678).toPrecision(3), (1234.5678).toExponential(2), parseInt('12px'), parseInt('z', 36), parseFloat('3.14abc'), isNaN('x'), Number.isInteger(5.0));
    attempt(() => (1).toString(1)); attempt(() => (1).toFixed(101)); attempt(() => BigInt(1.5)); attempt(() => BigInt('12')); attempt(() => BigInt('zz')); attempt(() => BigInt.asIntN(8, 255n)); attempt(() => new BigInt(1)); attempt(() => Number.prototype.valueOf.call('x'));
  `,
  'JSON': `
    tell(JSON.parse('{"a":[1,2,{"b":null}],"c":"x\\\\n","d":-1.5e3,"1":true,"__proto__":1}'), JSON.parse(' [ ] '), JSON.parse('[1,2,3]', (k, v) => (typeof v === 'number' ? v * 2 : v)), JSON.parse('{"a":1,"b":2}', (k, v) => (k === 'a' ? undefined : v)));
    for (const text of ['{a:1}', '[1,]', '', '01', '"', '"\\t"', '[1 2]', '{"a" 1}', 'nul', '1 1']) attempt(() => JSON.parse(text));
    tell(JSON.stringify({ a: 1, b: [1, undefined, () => 1], c: undefined, d: NaN, e: 'q"\\n', f: { toJSON(k) { return 'J' + k; } }, g: new Map([[1, 2]]), h: null }));
    tell(JSON.stringify([1, [2, { x: 1 }], {}, []], null, 2), JSON.stringify({ b: 1, a: 2, c: { a: 3, d: 4 } }, ['a', 'c']), JSON.stringify({ a: 1, b: 2 }, (k, v) => (k === 'a' ? undefined : v), '--'), JSON.stringify(undefined), JSON.stringify([Object(1), Object(false)]));
    attempt(() => JSON.stringify(1n)); attempt(() => { const a = {}; a.a = a; return JSON.stringify(a); });
  `,
  'names that are gone before their turn comes': `
    const o = { a: 1, b: 2, c: 3 }; for (const k in o) { log(k); delete o.b; o.z = 1; } const l = [1, 2, 3];
    for (const k in l) { log(k); l.pop(); } for (const k in new Proxy({ a: 1, b: 2 }, { ownKeys(t) { log('keys'); return Reflect.ownKeys(t) }, getOwnPropertyDescriptor(t, k) { log('own', String(k)); return Reflect.getOwnPropertyDescriptor(t, k) } })) log(k);
    for (const k in Object.create({ x: 1, y: 2 }, { x: { value: 1, enumerable: false, configurable: true } })) log(k); for (const k in null) log(k);
    for (const k in 'ab') log(k);
  `,
  'a chain in brackets, and what it is called on': `
    const o = { n: { f() { return this === o.n } }, r() { return this === o } }; tell((o?.n.f)(), (o?.r)(), (o.r)(), (o?.n?.['f'])());
    attempt(() => (null?.x)()); attempt(() => { const u = undefined; return (u?.a.b)?.(); });
    const A = class{ #s() { return this.v } v = 3; t() { return (this?.#s)() } }; tell(new A().t());
  `,
  'parameters that ask for each other too early': `
    attempt(() => ((a = b, b) => a)()); attempt(() => ((a = a) => a)()); attempt(() => ((a, b = a) => b)(4)); attempt(() => ((a = () => b, b = 2) => a())());
    attempt(() => (({ x = y }, y) => x)({}, 1)); attempt(() => (([x = 1, z = x], y = z) => [x, y, z])([]));
  `,
  'what is made while the variables of a loop begin': `
    const fs = []; for (let i = 0, inc = () => i++; i < 3; inc()) { fs.push(() => i); if (fs.length > 5) break; i++ } tell(fs.map(f => f()));
    const gs = []; for (let i = 0, g = () => i; i < 3; i++) gs.push(g, () => i); tell(gs.map(f => f()));
  `,
  'a variable with the name of a parameter': `
    tell((function(a, f = () => a) { var a = 9; return [f(), a] })(1), (function(a, f = () => a) { var a; a++; return [f(), a] })(1),
    (function(a, f = () => a) { a = 9; return [f(), a] })(1), (function(a, { b } = { b: () => a }) { if (a) { var a = 5 } const g = () => a; return [b(), g()] })(1),
    (function(a) { var a = 7; return [a, arguments[0]] })(1), (function(a, f = () => a) { function a() {} return [f(), typeof a] })(1));
  `,
  'what cannot be written or taken away': `
    attempt(() => { undefined = 1 }); attempt(() => { NaN = 1 }); attempt(() => { Infinity++ }); attempt(() => (function me() { me = 1 })());
    attempt(() => (function me() { try { me = 1 } catch { return typeof me } })()); attempt(() => { delete 'abc'[0] });
    attempt(() => { delete 'abc'.length }); attempt(() => delete 'abc'[9]); attempt(() => { 'abc'.length = 1 });
    attempt(() => { 'abc'[0] = 'x' }); attempt(() => { (1).x = 1 }); attempt(() => { Symbol().x = 1 }); attempt(() => { 'abc'[7] = 'x' });
  `,
  'the texts of a template, which nobody can change': `
    const t = (s) => s; const s = t\`a\${1}b\`; tell(Object.isFrozen(s), Object.isFrozen(s.raw), Array.isArray(s));
    attempt(() => { s.length = 0 }); attempt(() => { s.push(1) });
  `,
  'what a function was given, which is no list': `
    (function(a) { tell(Array.isArray(arguments), Object.prototype.toString.call(arguments), arguments, arguments.length, Object.keys(arguments), [...arguments], Array.from(arguments), arguments instanceof Array, JSON.stringify(arguments));
    attempt(() => arguments.callee); a = 9; tell(arguments[0]); arguments[0] = 5; tell(a, arguments[1]); delete arguments[0];
    tell(arguments); })(1, 2);
  `,
  'the classes of the other kinds of functions': `
    const kinds = [async() => {}, function*() {}, async function*() {}, () => {}, class{}];
    tell(kinds.map(f => f.constructor.name), kinds.map(f => Object.prototype.toString.call(f)), kinds.map(f => f instanceof Function));
    const G = kinds[1].constructor;
    tell([...new G('a', 'yield a; yield a+1')(3)], await new (kinds[0].constructor)('return await 5')(), Object.getPrototypeOf(G) === Function);
    const g = kinds[1];
    tell(Object.getPrototypeOf(g).prototype === Object.getPrototypeOf(g.prototype), Object.getPrototypeOf(g.prototype).constructor === Object.getPrototypeOf(g));
    tell(String(new G('yield 1')).length, G.length, kinds[0].hasOwnProperty('prototype'));
  `,
  'names that two things share, one inside the other': `
    class B { m() { B = 1; } static n() { B += 1; } get() { return B; } } attempt(() => new B().m()); attempt(() => B.n());
    const Kept = B, C = class D { static set() { D = 2; } }; tell(new B().get() === Kept); attempt(() => C.set()); B = 3; tell(B);
    let x = [7]; attempt(() => { for (let x of [x]) tell(x); }); attempt(() => { for (const x in { [x]: 1 }) tell(x); });
    const later = []; attempt(() => { for (let y of (later.push(() => y), [1, 2])) later.push(() => y); }); for (const each of later) attempt(() => tell(each()));
    const f = () => { var e = 0; try { throw 1; } catch (e) { var e = 2; tell(e); { var e = 3; } tell(e); (() => { var e = 4; tell(e); })(); } tell(e); }; f();
    const g = () => { try { throw [1, 2]; } catch ([e]) { var h = e; } tell(h); try { throw 5; } catch (e) { var { e } = { e: 6 }; tell(e); } tell(e); }; g();
  `,
  'ways out of what has a name and is no loop, and private names that nobody asks for': `
    p: try { tell(1); break p; } catch {} finally { tell(2); } q: if (true) { tell(3); if (tell) break q; tell(4); } r: { s: { break r; } tell(5); }
    a: b: for (let i = 0; i < 3; i++) { for (;;) { if (i === 1) continue a; if (i === 2) break b; break; } tell(i); } c: switch (1) { case 1: for (;;) break c; default: tell(6); }
    d: with1: do { tell(7); continue d; } while (false); e: try { f: try { break e; } finally { tell(8); } } finally { tell(9); }
    class A { #h = 0; } class B extends A { #q = 1; static #z = 2; } tell(new B, Object.keys(new B), new (class { #one; #two = 2; has(o) { return #two in o; } })().has(new A));
    const { proxy, revoke } = Proxy.revocable([1], {}); tell(Array.isArray(proxy)); revoke(); attempt(() => Array.isArray(proxy));
  `,
  'what is held weakly, and lists of another class': `
    const s = Symbol('s'), map = new WeakMap([[s, 1]]), set = new WeakSet([s]); tell(map.get(s), set.has(s), new WeakRef(s).deref() === s);
    for (const key of [Symbol.for('s'), 1, 'a', null]) { attempt(() => map.set(key, 1)); attempt(() => set.add(key)); tell(map.has(key)); }
    const asked = []; class L extends Array { constructor(...given) { asked.push(given.length === 1 ? given[0] : given.length); super(...given); } }
    const l = L.from([1, 2, 3, 4]); asked.length = 0;
    tell(l.map((n) => n * 2), l.slice(1, 3), l.splice(1, 2), l.filter(() => true), l.concat([5]), l.flat(), l.flatMap((n) => [n, n]), asked);
  `,
};
