/**
 * What a text means. Programs at random are run twice, once as a graph and once by somebody who walks along the text and knows nothing of
 * graphs. After that come the sentences for texts that mean nothing.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { TextError } from '../../src/ground/text/reading.ts';
import { EXAMPLES } from '../../src/compile/examples.ts';
import { build } from '../../src/compile/graph/build.ts';
import type { Graph } from '../../src/compile/graph/graph.ts';
import { inputsFor, run } from '../../src/compile/graph/run.ts';
import { optimise } from '../../src/compile/optimise.ts';
import { tidy } from '../../src/compile/passes/tidy.ts';
import { createNames } from '../../src/compile/text/names.ts';
import { textOf, writeOut } from '../../src/compile/text/write.ts';
import { mulberry32 } from '../../src/lib/property.ts';
import { forAll, gen } from '../support/property.ts';
import { programFrom, walk, type Said } from './programs.ts';

const said = (graph: Graph, inputs: readonly bigint[]): Said => {
  const outcome = run(graph, inputs, { patience: 400_000 });
  return outcome.kind === 'gives' ? outcome.value : outcome.kind;
};
/** A program at random, unless it says something that the language refuses, such as −5 without a sign. */
const readable = (seed: number): { text: string; graph: Graph } | null => {
  const text = programFrom(mulberry32(seed));
  try {
    return { text, graph: build(text) };
  } catch (error) {
    if (error instanceof TextError) return null;
    throw error;
  }
};

test('a graph does what its text says, and so does all that the optimiser makes of it', () => {
  forAll(gen.int(0, 1e9), (seed) => {
    const it = readable(seed);
    if (!it) return;
    const random = mulberry32(seed + 1);
    const inputs = Array.from({ length: 6 }, () => inputsFor(it.graph, random));
    const wanted = inputs.map((each) => walk(it.text, each));
    const first = tidy(it.graph);
    for (const graph of [it.graph, first, ...[...optimise(first)].map(({ after }) => after)]) {
      inputs.forEach((each, i) => wanted[i] !== 'still going' && assert.equal(said(graph, each), wanted[i], `${it.text} with ${each}`));
    }
  }, { runs: 300 });
});

test('what the optimiser has made can be written down, read again, and does the same', () => {
  forAll(gen.int(0, 1e9), (seed) => {
    const it = readable(seed);
    if (!it) return;
    const random = mulberry32(seed + 1);
    const names = createNames();
    const first = tidy(it.graph);
    for (const graph of [it.graph, first, ...[...optimise(first)].map(({ after }) => after)]) {
      const text = textOf(writeOut(graph, names));
      const again = build(text);
      for (let i = 0; i < 4; i++) {
        const inputs = inputsFor(graph, random);
        assert.equal(said(again, inputs), said(graph, inputs), `${text} with ${inputs}`);
      }
    }
  }, { runs: 300 });
});

test('numbers wrap around, and a sign decides how they are divided, shifted and compared', () => {
  const give = (type: string, body: string, ...inputs: bigint[]) => said(build(`fn it(${inputs.map((_, i) => `${'ab'[i]}: ${type}`).join(', ')}) -> ${type} { return ${body}; }`), inputs);
  assert.equal(give('u32', 'a + 1', 4294967295n), 0n);
  assert.equal(give('i32', 'a / 2', 4294967289n), 4294967293n, '−7 / 2 is −3');
  assert.equal(give('u32', 'a / 2', 4294967289n), 2147483644n);
  assert.equal(give('i32', 'a >> 1', 4294967289n), 4294967292n, '−7 >> 1 is −4');
  assert.equal(give('i32', 'a % 4', 4294967289n), 4294967293n, 'what is left has the sign of what is divided');
  assert.equal(give('i32', 'if a < b { 1 } else { 2 }', 4294967295n, 0n), 1n);
  assert.equal(give('u32', 'if a < b { 1 } else { 2 }', 4294967295n, 0n), 2n);
  assert.equal(give('u32', 'a << b', 1n, 33n), 2n, 'only the lower bits of a distance count');
  assert.equal(give('u64', 'rotl(a, 4) + clz(a) + ctz(a) + popcount(a)', 1n << 63n), 8n + 0n + 63n + 1n);
  assert.equal(said(build('fn it(a: i32) -> u64 { return u64(a); }'), [4294967295n]), (1n << 64n) - 1n);
  assert.equal(said(build('fn it(a: u32) -> i64 { return i64(a); }'), [4294967295n]), 4294967295n);
  assert.equal(give('i32', 'a - 2 - 3 * 4', 20n), 6n);
});

test('a block is left at its end, and a loop where it says so', () => {
  const it = build(`fn it(a: u32) -> u32 {
    var found = 0;
    block looking {
      for i in 0..10 {
        if i == 7 { break; }
        if i % 2 == 0 { continue; }
        found += i;
        if i == a { leave looking; }
      }
      found += 100;
    }
    return found;
  }`);
  assert.equal(said(it, [3n]), 4n);
  assert.equal(said(it, [5n]), 9n);
  assert.equal(said(it, [6n]), 109n);
});

test('what makes no sense is refused in words, at the place where it stands', () => {
  const refuses = (text: string, message: RegExp, place: string) => {
    assert.throws(() => build(text), (error) => {
      assert.ok(error instanceof TextError, String(error));
      assert.match(error.message, message);
      assert.equal(text.slice(error.at, error.end), place, error.message);
      return true;
    });
  };
  const inside = (body: string) => `fn it(a: u32, b: i32) -> u32 { ${body} }`;
  refuses('', /There is no function here/, '');
  for (const { text } of EXAMPLES) {
    for (let end = 0; end < text.length; end++) {
      try {
        build(text.slice(0, end));
      } catch (error) {
        assert.ok(error instanceof TextError, `cut off after ${end}: ${error}`);
      }
    }
  }
  refuses(inside('return c;'), /Nothing is called c here/, 'c');
  refuses(inside('return b;'), /u32 is needed here, and this is i32/, 'b');
  refuses(inside('return a + b;'), /u32 is needed here/, 'b');
  refuses(inside('return if a { 1 } else { 2 };'), /Compare it with something/, 'a');
  refuses(inside('return 4294967296;'), /does not fit into u32/, '4294967296');
  refuses(inside('a = 2; return a;'), /a keeps its value/, 'a = 2;');
  refuses(inside('let c = 1; let c = 2; return c;'), /something called c already/, 'let c = 2;');
  refuses(inside('return a; return 2;'), /Nothing ever comes here/, 'return 2;');
  refuses(inside('if a < 2 { return 1; }'), /can come to its end without an answer/, '}');
  refuses(inside('break; return a;'), /no loop around this/, 'break');
  refuses(inside('leave there; return a;'), /No block around this is called there/, 'leave there;');
  refuses(inside('return a < 2 < 3;'), /cannot be chained/, '<');
  refuses(`fn one(x: u32) -> u32 { return one(x); } ${inside('return one(a);')}`, /calls itself/, 'one(x)');
  refuses(inside('return min(a);'), /Write min\(a, b\)/, 'min(a)');
  refuses(inside('return true < false;'), /have no order/, 'true < false');
});
