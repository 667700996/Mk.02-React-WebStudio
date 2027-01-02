/**
 * Each step of the optimiser on its own, on functions so small that one can see whether it did the right thing. What goes in and what comes
 * out is written in the same language.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from '../../src/compile/graph/build.ts';
import { blockAt, nodeAt, START, type Graph } from '../../src/compile/graph/graph.ts';
import { shapeOf } from '../../src/compile/graph/shape.ts';
import { divideFaster } from '../../src/compile/passes/divide.ts';
import { flatten } from '../../src/compile/passes/flatten.ts';
import { hoist } from '../../src/compile/passes/hoist.ts';
import { settleKnown } from '../../src/compile/passes/known.ts';
import { reduce } from '../../src/compile/passes/reduce.ts';
import { tidy } from '../../src/compile/passes/tidy.ts';
import { unroll } from '../../src/compile/passes/unroll.ts';
import { createTerms, dividesBy, dividesSigned, type Term } from '../../src/compile/proof/terms.ts';
import { applyRules } from '../../src/compile/rules/apply.ts';
import { bookTools } from '../../src/compile/rules/book.ts';
import { createNames } from '../../src/compile/text/names.ts';
import { textOf, writeOut } from '../../src/compile/text/write.ts';

/** What stands between the braces after a step, in one line. */
function after(step: (graph: Graph) => Graph, body: string, inputs = 'a: u32, b: u32', result = 'u32') {
  const graph = tidy(step(tidy(build(`fn it(${inputs}) -> ${result} { ${body} }`))));
  return textOf(writeOut(graph, createNames())).replace(/^.*\{\n|\n\}\n?$/g, '').replace(/\s+/g, ' ').trim();
}

test('what has no effect is gone before anything else is done', () => {
  assert.equal(after((graph) => graph, 'let unused = a * a; var c = a; c = 3; if true { c += a; } return c;'), 'let c = 3 + a; return c;');
  // Two that always get the same values are one, and it is not simply the first of these values.
  assert.equal(after((graph) => graph, 'var c = 1; var d = 1; if a < b { c = a * b; d = c; } return c ^ d;'), 'var c: u32 = 1; if a < b { c = a * b; } return c ^ c;');
});

test('what is the same in every run is known, also around a loop', () => {
  assert.equal(after(settleKnown, 'let c = 2 * 3; if c > 10 { return a / 0; } return a + c;'), 'return a + 6;');
  // Nothing but the loop itself could change it, and only if it had been changed already.
  assert.equal(after(settleKnown, 'var s = 7; for i in 0..a { if s != 7 { s = i; } } return s * 2;'), 'var i: u32 = 0; while i < a { i = i + 1; } return 14;');
});

test('rules are used until none fits, and nothing is worked out twice', () => {
  const step = (graph: Graph) => applyRules(graph, bookTools()).graph;
  assert.equal(after(step, 'return (a + 0) * 1 + (a ^ a) + a * 8;'), 'return a + (a << 3);');
  assert.equal(after(step, 'let x = a * b + 1; let y = b * a + 1; return x - y + a * b;'), 'return a * b;');
  assert.equal(after(step, 'if a > 5 { if a > 5 { return 1; } return 2; } return 3;'), 'if a > 5 { return 1; } return 3;');
});

test('a loop is written out if it is known how often it goes round', () => {
  const graph = tidy(build('fn it(a: u32) -> u32 { var s = a; for i in 0..3 { s = s * s + i; } return s; }'));
  const found = unroll(graph)!;
  assert.deepEqual(found.rounds.map(({ count }) => count), [3]);
  assert.equal(shapeOf(tidy(found.graph)).loops.length, 0);
  assert.equal(unroll(tidy(build('fn it(a: u32) -> u32 { var s = 0; for i in 0..a { s += i; } return s; }'))), null);
  assert.equal(unroll(tidy(build('fn it(a: u32) -> u32 { var s = a; for i in 0..1000 { s += i; } return s; }'))), null, 'that would be too much');
});

test('a branch becomes a choice, unless one of its ways may have to stop', () => {
  const step = (graph: Graph) => flatten(graph).graph;
  assert.equal(after(step, 'var m = a; if a < b { m = b; } return m;'), 'let m = if a < b { b } else { a }; return m;');
  assert.match(after(step, 'var m = a; if b != 3 { m = a / b; } return m;'), /if b != 3 \{ check b != 0; m = a \/ b; \}/);
});

test('what stays the same leaves the loop, but no division goes where nobody has looked at its divisor', () => {
  const step = (graph: Graph) => hoist(graph).graph;
  assert.match(after(step, 'var s = 0; for i in 0..a { s += i ^ (b * 7); } return s;'), /^let t = b \* 7;.*while.*s \+ \(i \^ t\)/);
  assert.match(after(step, 'var s = 0; for i in 0..a { s += i ^ (7 / b); } return s;'), /while i < a \{ check .*7 \/ b.*\}/);
  // Out of two loops at once, if neither changes it.
  assert.match(after(step, 'var s = 0; for i in 0..a { for j in 0..i { s += (b * b) ^ j; } } return s;'), /^let t = b \* b;/);
});

test('a counter times something is added up along with the counter', () => {
  const text = after((graph) => reduce(graph).graph, 'var s = 0; for i in 0..a { s ^= i * b; } return s;');
  const [, loop] = /while (.*)\}/.exec(text)!;
  assert.ok(!loop.includes('*'), text);
});

test('a division by a number that is known becomes a multiplication, in the signed and the plain way', () => {
  const step = (graph: Graph) => divideFaster(graph).graph;
  assert.equal(after(step, 'return a / 10;'), 'return u32((u64(a) * 0x33333333 + 0x33333333) >> 33);');
  assert.equal(after(step, 'return a / 7;', 'a: i32', 'i32'), 'let t = i32((i64(a) * 0x92492493) >> 34) + i32(u32(a) >> 31); return t;');
  assert.equal(after(step, 'return a / 8;', 'a: i32', 'i32'), 'return (a + i32(u32(a >> 31) >> 29)) >> 3;', 'below zero it is rounded up');
  assert.equal(after(step, 'return a / b;'), 'check b != 0; return a / b;');
});

test('the shape of a graph: who rules whom, and which blocks are a loop', () => {
  const graph = tidy(build('fn it(a: u32) -> u32 { var s = 0; for i in 0..a { for j in 0..i { s += j; } if s > 9 { s -= 9; } } return s; }'));
  const { loops, ruler, rules, order } = shapeOf(graph);
  assert.equal(loops.length, 2);
  const [outer, inner] = loops.toSorted((one, other) => other.blocks.size - one.blocks.size);
  assert.ok([...inner.blocks].every((at) => outer.blocks.has(at)));
  for (const { head, back, before, blocks } of loops) {
    assert.deepEqual(new Set(blockAt(graph, head).from), new Set([back, before]));
    assert.ok([...blocks].every((at) => rules(head, at)) && !blocks.has(before));
  }
  for (const at of order) assert.ok(at === START || rules(ruler[at], at));
  for (const at of order) for (const id of blockAt(graph, at).body) assert.ok(nodeAt(graph, id).inputs.every((input) => nodeAt(graph, input) !== null));
});

test('what is the same looks the same, in many cases at once', () => {
  const terms = createTerms();
  const [x, y] = [terms.variable(32), terms.variable(32)];
  const n = (value: bigint) => terms.number(value, 32);
  const op = (name: Parameters<typeof terms.apply>[0], ...args: Term[]) => terms.apply(name, ['eq', 'less', 'sless'].includes(name) ? 1 : 32, args);
  const pairs: [Term, Term][] = [
    [op('mul', op('add', x, y), op('add', x, y)), op('add', op('add', op('mul', x, x), op('mul', y, y)), op('mul', n(2n), op('mul', x, y)))],
    [op('sub', x, y), op('add', x, op('add', op('not', y), n(1n)))],
    [op('shl', x, n(3n)), op('mul', x, n(8n))],
    [op('mod', x, n(10n)), op('sub', x, op('mul', op('div', x, n(10n)), n(10n)))],
    [op('div', op('div', x, n(5n)), n(2n)), op('div', x, n(10n))],
    [op('and', x, n(7n)), op('mod', x, n(8n))],
    [op('eq', op('add', x, n(5n)), op('add', y, n(5n))), op('eq', y, x)],
  ];
  for (const [i, [one, other]] of pairs.entries()) assert.equal(one, other, `pair ${i}`);
  assert.notEqual(op('div', op('mul', x, n(3n)), n(3n)), x, 'the product may not fit');
  assert.notEqual(op('sdiv', x, n(2n)), op('sshr', x, n(1n)));
});

test('a multiplication that looks like a division is one only if it is right for every number', () => {
  const most = (1n << 32n) - 1n;
  assert.equal(dividesBy(0xaaaaaaabn, 0n, 33n, most), 3n);
  assert.equal(dividesBy(0xaaaaaaaan, 0n, 33n, most), null, 'one too small, and three thirds would be none');
  assert.equal(dividesBy(0xaaaaaaadn, 0n, 33n, most), null, 'a little too large, and it goes wrong near the end');
  assert.equal(dividesBy(0xaaaaaaadn, 0n, 33n, 1000n), 3n, 'for small numbers it is good enough');
  assert.equal(dividesSigned(0x92492493n, 34n), 7n);
  assert.equal(dividesSigned(0x92492492n, 34n), null);
});
