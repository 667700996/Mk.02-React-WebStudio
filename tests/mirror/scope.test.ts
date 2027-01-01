/**
 * Where a name leads is settled twice before the linker is asked: by the generator, which knew what it meant when it wrote the name, and by
 * the checker of TypeScript. After that come the corners that chance does not find, one program for each.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { link } from '../../src/atlas/linker.ts';
import { parse } from '../../src/mirror/language/parse.ts';
import { namesOf } from '../../src/mirror/language/scope.ts';
import { forAll, mulberry32 } from '../support/property.ts';
import { compareNames, programOf } from './checker.ts';
import { complaints, ROOT } from './judge.ts';
import { program } from './programs.ts';

/** Every name with where it leads, as the scopes have it. */
function found(text: string): [number, number][] {
  const { declarations, occurrences } = namesOf(parse(text).program);
  const all = new Map(declarations.map(({ at }) => [at, at]));
  for (const { at, declaration } of occurrences) all.set(at, declaration?.at ?? -1);
  return [...all].sort(([a], [b]) => a - b);
}

test('in random programs every name leads to what it was written for', () => {
  let count = 0;
  forAll(program, ({ text, names }) => {
    assert.deepEqual(found(text), names);
    count += names.length;
  }, { runs: 400 });
  assert.ok(count > 10_000);
});

/** Holds programs against the checker, all at once. */
function check(texts: ReadonlyMap<string, string>): number {
  const linked = link(texts);
  const judge = programOf(texts, { noLib: true, types: [] });
  const checker = judge.getTypeChecker();
  let compared = 0;
  for (const [name, text] of texts) {
    const file = judge.getSourceFile(path.join(ROOT, name))!;
    assert.deepEqual(complaints(file), [], text);
    const verdict = compareNames(file, checker, linked.files.get(name)!, texts);
    assert.deepEqual(verdict.wrong, [], text);
    compared += verdict.compared;
  }
  return compared;
}

test('the checker finds the same in random programs', () => {
  const random = mulberry32(0x5c0be);
  const texts = Array.from({ length: 150 }, (_, i) => [`tests/mirror/made/${i}.ts`, `${program(random).text}\nexport {};`] as const);
  const compared = check(new Map(texts));
  assert.ok(compared > 5_000);
});

const CORNERS = [
  'let a = 1; { a; let a = 2; { a; } } a;', 'f(); function f() { g(); function g() { f(); } } g;',
  'function f() { x; { { var x = 1; } } x; } x;', 'function f(a, b = a, c = () => d) { var d = 1, a; d; } let d;',
  'let x = 1; function f(y = x) { var x = 2; return x; }', 'for (let i = 0; i < 1; i++) { let i = 2; i; } for (const a of a); let i; i;',
  'try { e; } catch (e) { e; var e_ = e; { let e = 1; e; } } e_;',
  'try {} catch { let e; e; } let a = class a { b = a; }; let b = function b() { b; }; b;',
  'switch (x) { case y: let x = 1; default: x; function y() {} } let x, y;',
  'class A { static { var a = 1; let b = a; } static { a; b; } } let a, b;',
  'class A { #a = 1; #b() { return this.#a; } static c(x: A) { return #a in x ? x.#b() : class { #a = 2; d() { return this.#a; } }; } }',
  'class A { get #a() { return 1; } set #a(v) {} b() { this.#a = this.#a; } }',
  'type A = 1; const A = 2; let b: A = A; export { A }; type C = typeof A;',
  'interface A { a: A } interface A { b: B } class B implements A { a!: A; b!: B; }',
  'function f(a: number): void; function f(a: string): void; function f(a: unknown) { a; } f;',
  'type A<T> = T extends (infer U)[] ? U : T extends { a: infer U; b: infer U } ? U : never; type U = A<U>;',
  'type A<T> = T extends [infer U extends T, infer V] ? T extends U ? V : U : 0; type U = 1; type V = 1;',
  'type A<K> = { [K in "a" | "b"]: K } & { [L in keyof K as `get${string & L}`]: L }; type L = K; type K = 1;',
  'type F = <T>(a: T, b: typeof a) => asserts a; type G = new <T>(a: T) => { [a: string]: T; b(c: T): typeof c };',
  'function f<T>(this: T, x: T): x is T { let y: T; return true; }', 'enum E { a, b = a, c = E.a } let a: E.a = E.a, E2 = E;',
  'namespace N { export const a = 1; export type T = typeof a; namespace M { a; } } N.a; let t: N.T; a;',
  'namespace N.M { const a = 1; a; } N; declare namespace P { function f(a: Q): R; type Q = 1; } type R = 1;',
  'let { a: b, [c]: d = b, ...e } = { a: 1, c, d: 2 }, c = "c"; [b, { a: d }] = [e, e];',
  'a: for (;;) { b: for (;;) { continue a; } break a; } let a, b;',
  'let a = { a: 1, get b() { return a; }, c() { return c; }, [a]: 2 }; a.b.c; let c = a?.b;', 'export default function f() { f; }',
  'export default class { a = 1; }', 'let a = 1; export default a;',
  'let a = { b: (c: number) => { c; return ({ c }) => c; } }; export { a as b, a as default };',
  'let x = async (a, ...[b, c = a]) => { for await (const d of b) { c; d; } }; x; d;',
  'let a = function* () { const b = yield a; yield* b; }; let b;', 'let a = <T,>(b: T) => <U,>(c: U, d: T) => { let e: U | T; }; let T;',
  'abstract class A<T = A<1>> { constructor(private a: T, readonly b = a) { a; b; } abstract c<T>(a: T): T; }',
  'class A<T> { a: T } class B extends A<B> { a = B; }',
  'import { a as b, type C, default as d } from "./0"; import e, * as f from "./0"; b; let c: C; d; e; f.a; let g: f.C;',
  'undefined; arguments; globalThis; let a: Array<unknown>; function f() { arguments; }',
  'let a: typeof b.c; let b = { c: { b: 1 } }; let d: (typeof b)["c"]["b"]; let e: typeof import("./0");',
  'declare const a: unique symbol; declare function b(c: typeof a): void; declare let c: { [a]: 1; readonly [d: string]: 1 };',
  'declare const a: unique symbol; declare class D { [a]: D; }',
  'declare global { interface World { a: World } }',
];

test('the checker finds the same in the corners of the language', () => {
  const texts = new Map(CORNERS.map((text, i) => [`tests/mirror/corners/${i + 1}.ts`, `${text}\nexport {};`]));
  texts.set('tests/mirror/corners/0.ts', 'export const a = 1; export type C = 1; export default C2; class C2 {}');
  texts.set('tests/mirror/corners/tags.tsx', `import * as Set from './0'; import { a as Tag } from './0';
    let Box: any, small: any, div: any; const One = { Two: Box };
    let x = <Box div={small} small><One.Two {...Box}>{div}</One.Two><small.er /><Box-er />
      <div>Box small</div><Tag /><Set.a>{<></>}</Set.a></Box>;
    const f = <T,>(Box: T) => <Box a={Box as T} />;`);
  assert.ok(check(texts) > 300);
});
