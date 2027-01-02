/**
 * What this repository does not happen to contain: the places where TypeScript is hard to read, one program per line. For each of them
 * TypeScript is asked first whether it is a program at all, and then how it is cut and nested. Then real files are damaged at random, and
 * whatever comes of that, the parser has to end with a tree or with words.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { SourceError } from '../../src/mirror/language/lexer.ts';
import { parse } from '../../src/mirror/language/parse.ts';
import { forAll, gen, type Gen } from '../support/property.ts';
import { complaints, difference, ourNodes, ourTokens, read, repository, theirNodes, theirTokens } from './judge.ts';

/** An escape with four digits behind it. */
const U = '\\u';

const PROGRAMS: Record<string, string[]> = {
  'a slash divides, or begins a pattern': [
    'x = a / b / c;', 'x = /b/g.test(c);', 'x = a++ / b / c;', 'x = (a) / b / c;', 'x = [a] / b / c;', 'if (a) /b/g.exec(c);',
    '{}\n/b/g.exec(c);', 'x = {} / b / c;', 'x = typeof /b/;', 'x = /[/]/;', 'x = /[\\]/]/u;', 'x = /=/;', 'x /= /=/;',
    'x = a ? /b/ : /c/;', 'x = b\n/c/d;', 'x = /\\//;', 'function f() { return /a/; }', 'x = async / b / c;', 'x = y! / b / c;',
    'x = `${a / b}` / c / d;', 'x = /(?<n>a)\\k<n>/v;', 'x = this / 2 / 3;',
  ],
  'less than, or types': [
    'x = a < b > (c);', 'f(a < b, c > d);', 'f(a < b, c > (d));', 'x = a < b, c > d;', 'x = f<a>;', 'x = new C<a>;', 'x = new C<a>(b);',
    'x = a < b >> c;', 'x = f<<T>(x: T) => void>(g);', 'let x: A<B<C<D>>>= y;', 'let x: A<B>= y;', 'x = a<b>\n(c);', 'x = a<b>\nc;',
    'x = a<b>``;', 'x = a?.<b>(c);', 'x = a?.b<c>(d);', 'x = f<typeof y>(z)', 'x = a < b && c > d;', 'x = f(a < 0, b >= 0);',
    'x = a < (b as number) > c;', 'const f = <T,>(x: T) => x;', 'const f = <T extends object = {}>(x: T): T => x;', 'x = <T>y;',
    'x = <const>["a"];', 'x = f<{ a: 1 }>().b<c>;', 'x = (a<b>).c;', 'class A<T> extends B<T> {}',
  ],
  'words that are only sometimes keywords': [
    'async = 1;', 'async();', 'async(a, b);', 'x = async;', 'async\nfunction f() {}', 'x = async (a) => a;', 'x = async a => a;',
    'x = async\n(a);', 'x = async function* () { yield* a; };', 'x = { async, get, set, of, type };',
    'x = { async() {}, get() {}, set() {}, static() {} };',
    'x = { get a() { return 1; }, set a(v) {}, async b() {}, *c() {}, async *d() {} };', 'type = 1;', 'type\nA = 1;', 'type A = 1;',
    'type of = of;', 'of(of);', 'for (const of of of) of;', 'for (let of of xs);', 'for (let async of of);', 'declare(a);',
    'declare\nlet x;', 'namespace(a);', 'module.a = 1;', 'abstract\nclass A {}', 'let\nx = 1;', 'x.let = x.static + x.await;',
    'let as = 1, satisfies = as as any satisfies any;', 'x = as\nas;', 'let is: is;', 'import type from "a";',
    'import type, { b } from "a";', 'import type { a } from "a";', 'import { type a, type } from "a";', 'import { type as b } from "a";', 'import { type as as b } from "a";', 'import { type as as } from "a";', 'import { type as } from "a";', 'export { type as as if, type as, type type } from "a";',
    'import * as from from "from";', 'export { a as default, b as "c d" }; let a, b;', 'export * as "x y" from "a";',
    'import { "x y" as z } from "a";', 'import a from "a" with { type: "json" };', 'x = import.meta.url;', 'import("a").then(b);',
    'function f() { return new.target; }', 'x = a.delete.new.class;', 'x = { if: 1, new: 2, true: 3 }.if;', 'global.x = 1;',
    'let a = undefined as undefined;', 'infer = 1;', 'type A = asserts;', 'function f(x): asserts x {}',
    'function f(asserts): asserts is string {}', 'function f(x): x is string {}', 'class A { f(): this is B {} }',
    'function f(is): is is is {}', 'type A = { type: type; readonly: a; get: get; readonly get: 1; set(): 1; readonly?: 1 };',
  ],
  'lines that end without a semicolon, and some that do not end': [
    'class A { async\nb() {} static\nc() {} }', 'abstract\nclass A {}',
    'x\n++y', 'x\n++\ny', 'let a = b\n(c)', 'let a = b\n[c]', 'let a = b\n`c`', 'a\n!b', 'x = a\n!b', 'let x = 1\nlet y', '{ a }',
    '{ a\nb }', 'do a; while (b) c', 'do {} while (b)\nc', 'function f() { return\na }', 'if (a) b\nelse c', 'l: for (;;) { continue\nl }',
    'l: for (;;) { break l }', 'throw a', 'class A { a\nb\n*c() {} }', 'class A { get\na() { return 1 } }', 'class A { static\na }',
    'class A { a = 1\n["b"] = 2 }', 'class A { "a"\nb; }', 'type A = B\n[c]', 'type A = B\n| C', 'var a\nvar b', 'x = a\n/b/g',
    'interface A { a\nb: 1, c(); d }', 'debugger\ndebugger', ';;', '', 'x = function () {}\n(1)', 'let x\nlet\ny', 'const a = 1, b = 2\nc',
    'type A = B\ntype C = D', 'x = a /*\n*/ ++b',
  ],
  'arrows and brackets': [
    'x = (a, b);', 'x = (a, b) => a;', 'x = (a, b) => ({ a });', 'x = ({ a, b: [c] }, ...d) => {};', 'x = ({ a = 1 }) => a;',
    '({ a = 1 } = b);', '[a = 1, ...b] = c;', '({ a: b.c, ...d.e } = f);', '[a.b, [c]] = [[d]];', 'x = (a = (b = (c) => c) => b) => a;',
    'x = a ? (b) : c => d;', 'x = a ? (b) : (c) => d;', 'x = a ? (b): c => d : e;', 'x = a ? (b, c) => d : e;',
    'x = a ? (b) => (c) : d => e;', 'x = a ? b => (c) : d;', 'x = a ? { b: (c) } : d;', 'x = (a): a is b => c;', 'x = (((a)));',
    'x = () => () => {};', '(() => {})();', '(function () {})();', '(async () => { await a; })();', 'for (const [a, b] of c);',
    'for ({ a = 1 } of b);', 'for ([a.b] of c);', 'for (a.b in c);', 'for (var i = 0, j = ("a" in b); i < j; i++);',
    'for (let i = (a in b) ? 1 : 2; ;);', 'for (const x = () => { a in b; }; ;);', 'for (const a in b, c);',
    'async function f() { for await (const a of b); }', 'x = a => b, c;', 'x = a => b ? c : d;', 'x = a || (() => b);',
    '[{ a: b = 1 }, [c = d]] = e;', 'function* f() { x = yield; yield a; yield* b; yield\nc; [yield]; (yield) ? yield : yield; }',
    'x = async ({ a }) => await a;', 'let { a, ...b } = c, [d, , e = 1, ...[f]] = g;', 'try {} catch {} finally {}',
    'try {} catch ({ a }) {}', 'let f = (a: A, b?: B, ...c: C[]) => {};', 'function f(this: A) { this.b; }',
    'let { [a + b]: c, "d": e, 1: f } = g;', 'let { a: { b = 1 } = {} } = c;',
  ],
  operators: [
    'x = a + b * c ** d ** e - f;', 'x = (-a) ** b;', 'x = a ** -b;', 'x = a ?? (b || c);', 'x = (a && b) ?? c;',
    'x = a || b && c | d ^ e & f == g < h << i + j * k;', 'x = !a instanceof b;', 'x = a in b in c;', 'x = - - a + + + b;',
    'x = a - -b + +c;', 'x = typeof void delete a.b;', 'x = a >>> b >> c << d;', 'a >>>= b >>= c <<= d;', 'a ??= b ||= c &&= d;',
    'a **= b;', 'x = a ? b : c ? d : e;', 'x = a, b;', 'x = a?.b.c?.[d]?.(e).f;', 'x = (a?.b).c;', 'delete a?.b;', 'x = a?.5:1;',
    'x = a!.b![c]!(d)!;', 'x = a!++;', 'x = new a.b.c(d).e;', 'x = new new a()();', 'x = new (a())();', 'x = new (a.b().c);',
    'x = a.b`c`.d`e${f}g`;', 'x = a > b >= c;', 'x = a as b as c;', 'x = a as const;', 'x = a! as b;', 'x = a satisfies b;',
    'x = a + b as c;', 'await x; export {};', 'await (async () => 1)(); export {};', 'x = await a.b + 1; export {};',
    'x = a !== b === c != d == e;', '(a as b) = c;', 'a! += b;',
  ],
  'numbers and texts': [
    'x = [1, 1., .1, 1.1, 1e3, 1E-3, 1.e+3, .1e3, 0, 0.0, 0e0];', 'x = [0xFF, 0XaB, 0b101, 0B1, 0o17, 0O7];',
    'x = [1n, 0n, 0xFFn, 0b1n, 0o7n, 1_000n];', 'x = [1_000, 1_0.0_1, 1e1_0, 0xF_F, 0b1_0, .0_1];', 'x = 1..toString();',
    'x = 1.0.toFixed();', 'x = 1 .a;', 'x = 9007199254740993; y = 1e400; z = 5e-324;',
    "x = ['\\n\\t\\b\\v\\f\\r\\0', '\\x41', '\\u{1F600}', '\\'', \"\\\"\", '\\\\', '\\q', 'a\\\nb', 'c\\\r\nd'];", 'x = "";',
    'c\\u{64} = 2;', 'ñ = 1; 名 = ñ; $_ = 名;', `x = '${U}0041';`, `${U}0061b = 1;`, `x = '${U}d83d${U}de00';`, "x = 'a\u{2028}b';",
  ],
  'templates in templates': [
    'x = ``;', 'x = `a`;', 'x = `a${b}c${d}e`;', 'x = `${`${`${a}`}`}`;', 'x = `${{ a: `}` }.a}`;', 'x = `${() => { return `}`; }}`;',
    'x = `$ $$ \\${ \\` { }`;', 'x = `a\nb\r\nc`;', 'x = a`\\u \\x \\1`;', 'x = `${/`/}`;', 'x = `// ${a /* } */} /* `;',
    'type A = `a${B}c${`${D}`}`;', 'type A = `a`;',
  ],
  classes: [
    'class A { static a = 1; static { this.a = 2; } static static = 3; static async *b() {} }',
    'class A { #a = 1; #b() { return this.#a; } static #c; has(x) { return #a in x && !(#b in x); } get #d() { return 1; } }',
    'class A { get; set; async; static; readonly; declare = 1; static async = 2 }',
    'class A extends B { constructor(private a: B, public readonly c = 1) { super(); } }', 'class A { f(): void; f(a?: B): void {} }',
    'abstract class A { abstract a: B; abstract f(): void; protected abstract readonly c?: D; }',
    'class A<T> extends b.c<T> implements D, E<F> { [key: string]: T; }', 'x = class {};', 'x = class A extends class {} {};',
    'x = class extends f() {};', 'class A { [a] = 1; [b]() {} static [c]: D; "e" = 1; 1 = 2; }',
    'class A { a!: B; b?: C; declare c: D; override e() {} }', 'class A { "constructor"() {} }', 'class A { ;; a() {}; }',
    'export default class {}', 'export default class A {}', 'export default function () {}', 'export default async function f() {}',
    'export default abstract class A {}', 'export default (a, b);', 'export default async (a) => a;', 'export default interface A {}',
    'class A { in = 1; instanceof() {} new; }', 'class A { f?(): void {} }', 'export default [a];',
    'class A { static async f() { await this; } async *[a]() {} }',
  ],
  'types that ask': [
    'type A = B extends C ? D : E;', 'type A = B extends (infer C)[] ? C : never;',
    'type A = B extends [infer C extends string, ...infer D] ? [C, D] : never;', 'type A = B extends infer C extends string ? C : D;',
    'type A = B extends (infer C extends string ? 1 : 2) ? C : D;', 'type A = B extends () => infer R ? R : never;',
    'type A = B extends { a: infer C; b: infer C } ? C : D extends E ? F : G;', 'type A = B extends C ? D extends E ? 1 : 2 : 3;',
    'type A = B extends C ? (a: D) => E : F;', 'type A = { [K in B]: K extends C ? D : E }[F];',
  ],
  types: [
    'type A = { [K in B]: C };', 'type A = { readonly [K in keyof B as `get${K}`]?: B[K] };', 'type A = { -readonly [K in B]-?: C; };',
    'type A = { +readonly [K in B]+?: C };', 'type A = { [K in B] };', 'type A = { [key: string]: B; [a]: C; readonly [k: number]: D };',
    'type A = (a: B, c?: D, ...e: F[]) => G;', 'type A = new (a: B) => C;', 'type A = abstract new () => C;', 'type A = <T>(a: T) => T;',
    'type A = (B);', 'type A = (B | C)[];', 'type A = ((a: B) => C) | D;', 'type A = | B | C;', 'type A = & B;', 'type A = | B;',
    'type A = B & C | D;', 'type A = keyof B[];', 'type A = readonly B[][];', 'type A = unique symbol;', 'type A = B["c"][number];',
    'type A = [a: B, c?: D, ...e: F[]];', 'type A = [B, C?, ...D[]];', 'type A = [];', 'type A = typeof b.c.d;', 'type A = typeof b<C>;',
    'type A = typeof import("a");', 'type A = import("a").B<C>;', 'type A = B.C.D<E>;',
    'type A = -1 | "a" | 1n | true | null | undefined | void;', 'type A = (new () => B)[];',
    'type A = { a; b?: B; c(): D; d?<T>(a: T): T; (): E; new (f: G): H; get i(): J; set i(k); "l": M; 1: N; [o.p]: Q };',
    'type A = { new: B };', 'let a: { b: { c: D } } = { b: { c: 1 } };', 'type A<in out T, B = 1> = T;', 'function f<const T>(a: T) {}',
    'let f: (a: (b: C) => D) => (e: F) => G;', 'type A = ({ a }: B) => C;', 'type A = ([a, b]: B) => C;', 'type A = (a) => B;',
    'type A = (a, b) => C;', 'type A = (string: string) => string;', 'type A = (this: B) => C;', 'let a = b as { c: D }["c"];',
    'for (const a of b as C[]);', 'type A = { a: B, b: C, };', 'let a = <T,>() => <U,>(b: U) => c;', 'type A = object | symbol | bigint;',
  ],
  'declarations of TypeScript': [
    'interface A<T = B> extends C<T>, D.E { (): F }', 'enum A { a, b = 1, "c d" = a | b, e = "f".length }', 'const enum A { a }',
    'declare enum A { a }', 'declare const a: B, c: D;', 'declare function f(a: B): C;', 'declare class A { b: C; f(): D }',
    'declare module "a" { export const b: C; }', 'declare module "a";', 'declare global { interface A {} }',
    'namespace A.B.C { export const d = 1; }', 'namespace A { type B = 1; }', 'declare namespace A { const b: C; function d(): E; }',
    'function f(a: B): C; function f(a) {}', 'export type A = B;',
    'export type { A } from "b"; export type * from "c"; export type * as D from "e";', 'export declare const a: B;',
    'export abstract class A {}', 'export enum A {}', 'let x!: number;',
  ],
  'comments and beginnings': [
    'type /* a */ A = B; async /* b */ () => c;',
    '#!/usr/bin/env node\nx;', '/* a */ x /* b\n */ y', 'x // a', '// a\n', '/**/', 'x /* a */ + /* b */ y;', 'x = a /* / */ / b;',
    '\u{feff}x;', 'x\r\ny\rz\u{2028}w\u{2029}v', 'x\u{a0}=\u{3000}y\v+\fz;', 'x = "/*" + /\\/*/ + "*/";',
  ],
};

const TAGS: Record<string, string[]> = {
  tags: [
    'x = <a />;', 'x = <a></a>;', 'x = <></>;', 'x = <a>b</a>;', 'x = <a> {b} </a>;', 'x = <A.B.C d="e" f=\'g\' h={i} j {...k} />;',
    'x = <a-b c-d="e" />;', 'x = <a:b c:d="e" />;', 'x = <a b="&amp;&#65; \\ \n c" />;', 'x = <a>&nbsp;don\'t // no /* no */ "</a>;',
    'x = <a>{/* b */}</a>;', 'x = <a>{}</a>;', 'x = <a>{...b}</a>;', 'x = <a b=<c /> d=<>e</> />;',
    'x = <a>\n  <b>c</b>\n  <d />\n  e\n</a>;', 'x = <a>{b ? <c>{d}</c> : <>{e}</>}</a>;', 'x = a < b;', 'x = a < b > (c);',
    'x = <a>{b}{c}</a>;', 'x = <A<B>>c</A>;', 'x = <A<B> c={d} />;', 'x = <a>b</a> / c / d;', 'x = <a /> || b;',
    'const f = <T,>(x: T) => x;', 'const f = <T extends A>(x: T) => <b>{x}</b>;', 'x = <a extends={1}>b</a>;', 'x = <a>(y) = z</a>;',
    'const f = async <T,>(x: T) => <a />;', 'x = <this.a />;', 'x = <a class="b" for={c} if />;',
    'function f() { return (\n<a>\n{b.map((c) => <d key={c}>{c}</d>)}\n</a>\n); }', 'x = <a b={{ c: 1 }} />;', 'x = <a b={"}"}>{"{"}</a>;',
    'x = <a>{`${b}`}</a>;', 'x = <a>/b/ 1.2.3 @ # \\ `</a>;', 'x = <const T,>(y: T) => y;', 'x = f<A>(<b />);',
  ],
};

/** No programs, for TypeScript as well as here. */
const REFUSED = [
  'x = ;', 'x = (a;', 'x = a);', '}', '{', 'x = "a', 'x = "a\nb";', 'x = `a;', 'x = `${a`;', 'x = /a', '/* a', 'x = 1_;', 'x = 1__0;',
  'x = 0x;', 'x = 0b2;', 'x = 3in_;', 'x = 1.5n;', 'x = 1e3n;', "x = '\\u{110000}';", "x = '\\xg';", 'x = -a ** b;', 'x = a => {}.b;',
  'let 1a;', 'if a b;', 'x = { a b };', 'x = { a: };', 'f(a b);', 'class A { a b }', 'try {}', 'switch (a) { b }', 'import a;',
  'import { a };', 'export a;', 'export { a', 'new a?.b();', 'const a = ;', 'type A = ;', 'type A = B extends C;', 'type A = B[;',
  'let a: ;', 'enum A { a b }', 'interface A { a b }', 'a ++ b', 'else a;', 'case 1:', 'x = @;', 'var a b;', 'do a while', 'while () a;',
  'x = [a;', 'x = a ? b;', 'x = \\u0;', 'class A { get a }',
  'x = v\\u{61}r;', 'x = ++<A>b;', 'class A { static static a; }',
];
/** What TypeScript only objects to later on, when it checks a program, but an engine for JavaScript at once. */
const STRICT = [
  'x = a ?? b || c;', 'x = a && b ?? c;', 'x = a ?? b && c;', 'x = a?.`b`;', 'a++ = 1;', '[a, ...b, c] = d;', 'let [a, ...b, c] = d;',
  '({ a() {} } = b);', '({ a }) = b;', '({ a: 1 } = b);', '[a + b] = c;', 'const a;', 'let { a };', 'with (a) {}', 'for (let a = 1 of b);',
  'for (let a, b of c);', 'arguments = 1;', 'eval++;', 'let let = 1;', 'let static;', 'x = 017;', 'x = 08;', "x = '\\1';", 'x = `\\u`;',
  '({ a = 1 });', 'f({ a = 1 });', '({ a = 1 }) => {}, { b = 2 };', 'super;', 'function f(...a, b) {}', 'function f() { await a; }',
  'function f() { x = yield; }', 'x = a?.b = 1;', 'let eval;', 'x = 1.a;', '++a++;', 'x = (a, b) = c;', 'async (a) => { yield b; };',
  'if (a) import "b";', 'x = a\n=> b', 'function () {}', 'class {}', 'class A { static constructor }', '#a;', 'x = #a + 1;',
  'x = import.meto;', 'x = /a/gg;', 'x = /(/;', 'class A implements 1 {}',
];
const REFUSED_TAGS = [
  'x = <a>;', 'x = <a></b>;', 'x = <a>}</a>;', 'x = <a>></a>;', 'x = <a b= />;', 'x = <a><b></a></b>;', 'x = <a', 'x = <a {b} />;',
  'x = <T>(y) => z;', 'x = <a.b:c />;',
];

const programs = [[PROGRAMS, false], [TAGS, true]] as const;
for (const [all, jsx] of programs) {
  for (const [name, texts] of Object.entries(all)) {
    test(name, () => {
      for (const text of texts) {
        const theirs = read(jsx ? 'x.tsx' : 'x.ts', text);
        assert.deepEqual(complaints(theirs), [], `TypeScript cannot read ${JSON.stringify(text)}`);
        const ours = parse(text, jsx);
        assert.equal(difference(ourTokens(ours), theirTokens(theirs), text, 1), null, text);
        assert.equal(difference(ourNodes(ours), theirNodes(theirs), text), null, text);
      }
    });
  }
}

test('what is no program is refused in words, with a place', () => {
  for (const [texts, jsx] of [[REFUSED, false], [REFUSED_TAGS, true]] as const) {
    for (const text of texts) {
      assert.notEqual(complaints(read(jsx ? 'x.tsx' : 'x.ts', text)).length, 0, `TypeScript has nothing against ${JSON.stringify(text)}`);
      const isSaid = (error: unknown) => error instanceof SourceError && error.at <= text.length && /^\d+:\d+ \S+/.test(error.message);
      assert.throws(() => parse(text, jsx), isSaid, text);
    }
  }
});

test('what no engine would run is refused as well', () => {
  assert.throws(() => parse('x = <a b={} />;', true), SourceError);
  for (const text of STRICT) {
    assert.throws(() => new vm.Script(`'use strict'; ${text}`), SyntaxError, text);
    assert.throws(() => parse(text), SourceError, text);
  }
});

test('nesting without end is refused in words, and long rows are not', () => {
  const deep = ['(', '[', '{', '!', 'a(', 'x=>', '`${', 'a?', 'if(a)', 'new ', 'class{a='].map((text) => text.repeat(60_000));
  const types = ['B<', '(', 'B extends C ? '].map((text) => `type A = ${text.repeat(60_000)}`);
  for (const text of [...deep, ...types]) assert.throws(() => parse(text), SourceError, text.slice(0, 20));
  for (const text of ['<a>', '<a>{']) assert.throws(() => parse(text.repeat(60_000), true), SourceError);
  assert.equal(parse(`x = ${'a + '.repeat(60_000)}a;`).tokens.length, 120_004);
});

test('brackets that could each begin a function are not read over and over', () => {
  // Without a memory of what has failed, every level would double the work, and forty of them would not end.
  for (const [open, close] of [['(a = ', ')'], ['a ? (b) : c => ', ' : d'], ['async(a = ', ')'], ['f < (a = ', ')']]) {
    const text = `x = ${open.repeat(40)}1${close.repeat(40)};`;
    assert.equal(parse(text).program.body.length, 1);
  }
});

const known = programs.flatMap(([all, jsx]) => Object.values(all).flat().map((text) => ({ text, jsx })));
const cut = (text: string) => text.match(/\w+|\s|[^\w\s]/gu) ?? [];
const words = [...new Set(known.flatMap(({ text }) => cut(text)))];

/** One of the programs above, with one or two words of it left out, put in or exchanged, or with another program in the middle. */
const changed: Gen<{ text: string; jsx: boolean }> = (random) => {
  const { text, jsx } = gen.pick(known)(random);
  const parts: string[] = [...cut(text)];
  for (let left = gen.int(1, 2)(random); left > 0; left--) {
    const at = gen.int(0, parts.length)(random);
    const word = gen.pick(words)(random);
    const other = cut(gen.pick(known)(random).text).slice(0, -1);
    parts.splice(at, ...gen.pick<[number, ...string[]]>([[1], [0, word], [1, word], [0, ...other]])(random));
  }
  return { text: parts.join(''), jsx };
};

/**
 * Where TypeScript is wrong and a program is right: about the members `a?.#b`, about types behind `import(a).b`, `new import.meta.a`, about
 * a type that is called `asserts`, about a space before the value of an attribute, and about `[keyof T?]`, which it reads like a type from
 * an old comment. It also minds the arrow in `a ? () => (b) : c => d`.
 */
const MISTAKEN = /private identifiers|into a comment|import\(.*<|new import|asserts\s+extends|=\s+"/;

const runs = (text: string) => {
  try {
    return !!new vm.Script(`'use strict'; ${text}`);
  } catch {
    return false;
  }
};

test('a program with a few words changed is still read as TypeScript reads it', () => {
  let agreed = 0;
  forAll(changed, ({ text, jsx }) => {
    // TypeScript takes the first for a name as long as nothing is imported, the second for a constructor, and the third for the world
    // outside.
    if (/await|static\s*"constructor|global\s+\w/.test(text)) return;
    const theirs = read(jsx ? 'x.tsx' : 'x.ts', text);
    const wrong = complaints(theirs);
    let ours: ReturnType<typeof parse>;
    try {
      ours = parse(text, jsx);
    } catch (error) {
      if (!(error instanceof SourceError)) throw error;
      // An engine lets a call be given a value or counted up, and complains only when it comes to that line. And to it `a?.b<c>(d)` are two
      // comparisons, so a template may follow.
      assert.ok(wrong.length || !runs(text) || /given to this$|be changed$|be left out$/.test(error.message), error.message);
      return;
    }
    if (wrong.length) return assert.ok(runs(text) || MISTAKEN.test(`${wrong[0]} ${text}`), wrong[0]);
    assert.equal(difference(ourTokens(ours), theirTokens(theirs), text, 1), null);
    assert.equal(difference(ourNodes(ours), theirNodes(theirs), text), null);
    agreed += 1;
  }, { runs: 600 });
  assert.ok(agreed > 100);
});

const real = [...repository()].filter(([, text]) => text.length < 12_000);
const SHARDS = [
  '(', ')', '{', '}', '[', ']', '<', '>', '/', '`', '${', "'", '"', '=>', '=', ',', ';', ':', '?', '.', '...', '\\', '\n', '//', '/*', '*/',
  '#', '@', '\0', '\u{d800}', '0', '</', '/>', 'async ', 'let ', 'type ', 'class ', 'infer ', 'yield ', 'await ', 'new ', 'in ', 'as ',
];

/** A real file after one to four accidents, each of which takes something out, doubles it, turns it round or puts something in. */
const damaged: Gen<{ path: string; text: string }> = (random) => {
  const [path, whole] = gen.pick(real)(random);
  let text = whole;
  for (let left = gen.int(1, 4)(random); left > 0; left--) {
    const at = gen.int(0, text.length)(random);
    const end = at + gen.int(0, 12)(random);
    const [before, part, after] = [text.slice(0, at), text.slice(at, end), text.slice(end)];
    const turned = [...part].reverse().join('');
    text = before + gen.pick([after, part + part + after, turned + after, gen.pick(SHARDS)(random) + part + after, ''])(random);
  }
  return { path, text };
};

test('a damaged file ends in a tree or in words, and nothing of it is lost', () => {
  let trees = 0;
  let refused = 0;
  forAll(damaged, ({ path, text }) => {
    try {
      const { tokens, comments } = parse(text, path.endsWith('x'));
      let last = 0;
      for (const { at, end } of [...tokens, ...comments].sort((a, b) => a.at - b.at)) {
        assert.equal(text.slice(last, at).trim(), '');
        assert.ok(end > at);
        last = end;
      }
      assert.equal(text.slice(last).trim(), '');
      trees += 1;
    } catch (error) {
      if (!(error instanceof SourceError)) throw error;
      assert.ok(error.at >= 0 && error.at <= text.length && error.message.length < 200);
      refused += 1;
    }
  }, { runs: 400 });
  assert.ok(trees > 0 && refused > trees);
});
