/**
 * The language, from text to gates. A chip is run on random numbers and compared with the same sum done in ordinary arithmetic, and every
 * mistake a text can have is answered with the place where it stands.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { TextError } from '../../src/ground/text/reading.ts';
import { compile as chip } from '../../src/silicon/language/build.ts';
import { parse } from '../../src/silicon/language/parse.ts';
import type { Expression } from '../../src/silicon/language/syntax.ts';
import { depthsOf, feedsOf } from '../../src/silicon/logic/circuit.ts';
import { createSimulator } from '../../src/silicon/logic/simulate.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

/** The outputs of a chip without memory, for these inputs. */
function run(text: string, inputs: bigint[]): bigint[] {
  const circuit = chip(text);
  const simulator = createSimulator(circuit);
  circuit.inputs.forEach((input, i) => simulator.put(input, inputs[i]));
  simulator.settle();
  return circuit.outputs.map(({ bits }) => simulator.number(bits));
}

/** An expression over x and y, both eight bits wide, as text and as what it has to come to. */
type Sum = { text: string; value: (x: bigint, y: bigint) => bigint };
const byte = (n: bigint) => BigInt.asUintN(8, n);
const signed = (n: bigint) => BigInt.asIntN(8, n);
const PAIRS: Record<string, (a: bigint, b: bigint) => bigint> = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '&': (a, b) => a & b, '|': (a, b) => a | b, '^': (a, b) => a ^ b,
  '<<': (a, b) => (b > 7n ? 0n : a << b), '>>': (a, b) => a >> b, '>>>': (a, b) => signed(a) >> b,
};
const ASKED: Record<string, (a: bigint, b: bigint) => boolean> = {
  '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
};
const sums = (depth: number): Gen<Sum> => (r) => {
  if (depth === 0) return gen.pick<Sum>([{ text: 'x', value: (x) => x }, { text: 'y', value: (_, y) => y }])(r);
  const [a, b, c] = [sums(depth - 1)(r), sums(depth - 1)(r), sums(depth - 1)(r)];
  const shape = r();
  if (shape < 0.6) {
    const sign = gen.pick(Object.keys(PAIRS))(r);
    return { text: `(${a.text} ${sign} ${b.text})`, value: (x, y) => byte(PAIRS[sign](a.value(x, y), b.value(x, y))) };
  }
  if (shape < 0.7) return { text: `(~${a.text})`, value: (x, y) => byte(~a.value(x, y)) };
  if (shape < 0.8) return { text: `(-${a.text})`, value: (x, y) => byte(-a.value(x, y)) };
  if (shape < 0.85) return { text: `[${a.text}[2:0], ${b.text}[7:3]]`, value: (x, y) => byte((a.value(x, y) << 5n) | (b.value(x, y) >> 3n)) };
  const sign = gen.pick(Object.keys(ASKED))(r);
  return { text: `(if ${a.text} ${sign} ${b.text} { ${b.text} } else { ${c.text} })`, value: (x, y) => (ASKED[sign](a.value(x, y), b.value(x, y)) ? b : c).value(x, y) };
};

test('whatever is written comes to what arithmetic says', () => {
  forAll(gen.record({ sum: sums(2), x: gen.int(0, 255), y: gen.int(0, 255) }), ({ sum, x, y }) => {
    const text = `chip it(x: 8, y: 8) -> (z: 8) { let a = ${sum.text}; z = a; }`;
    assert.deepEqual(run(text, [BigInt(x), BigInt(y)]), [sum.value(BigInt(x), BigInt(y))], text);
  }, { runs: 400 });
});

test('operators bind as in arithmetic, and yes and no least of all', () => {
  /** Every pair in brackets, so that two ways to write the same can be compared. */
  const shape = (e: Expression): string => {
    switch (e.kind) {
      case 'binary': return `(${shape(e.left)} ${e.operator} ${shape(e.right)})`;
      case 'not': return `${e.asked ? 'not ' : '~'}${shape(e.of)}`;
      case 'minus': return `-${shape(e.of)}`;
      case 'name': return e.name;
      case 'number': return String(e.value);
      case 'call': return `${e.name}<${e.sizes.map(shape)}>(${e.inputs.map(shape)})`;
      default: return e.kind;
    }
  };
  const read = (text: string) => {
    const [statement] = parse(`chip it() -> (z) { z = ${text}; }`).chips[0].body;
    return statement.kind === 'give' ? shape(statement.value) : '';
  };
  assert.equal(read('a + b * c - d'), '((a + (b * c)) - d)');
  assert.equal(read('a | b ^ c & ~d == e'), '((a | (b ^ (c & ~d))) == e)');
  assert.equal(read('a < b and not c == d or e implies f implies g'), '((((a < b) and not (c == d)) or e) implies (f implies g))');
  assert.equal(read('f<W - 1>(a) + g<(a > b)>(-c)'), '(f<(W - 1)>(a) + g<(a > b)>(-c))');
  assert.equal(read('a < b + (c)'), '(a < (b + c))');
  assert.equal(read('0x1F + 0b1_01 + 1_000'), '((31 + 5) + 1000)');
});

test('a chip that puts itself into itself adds in a tree, and as well as one bit after the other', () => {
  const carries = `
    chip carries<W>(make: W, pass: W) -> (g, p) {
      if W == 1 { g = make[0]; p = pass[0]; }
      else {
        let H = W / 2;
        let low = carries<H>(make[H - 1:0], pass[H - 1:0]);
        let high = carries<W - H>(make[W - 1:H], pass[W - 1:H]);
        g = high.g | high.p & low.g;
        p = high.p & low.p;
      }
    }`;
  const tree = chip(`${carries} chip tree<W = 24>(a: W, b: W) -> (over) { over = carries<W>(a & b, a | b).g; }`);
  const row = chip(`
    chip row<W = 24>(a: W, b: W) -> (over) {
      wire c: W + 1;
      c[0] = 0;
      for i in 0..W { c[i + 1] = a[i] & b[i] | c[i] & (a[i] | b[i]); }
      over = c[W];
    }`);
  const depth = ({ nodes }: typeof tree) => Math.max(...depthsOf(nodes));
  assert.ok(depth(tree) <= 12 && depth(row) >= 24, `${depth(tree)} and ${depth(row)}`);
  const simulators = [tree, row].map((circuit) => ({ circuit, simulator: createSimulator(circuit) }));
  forAll(gen.record({ a: gen.int(0, 2 ** 24 - 1), b: gen.int(0, 2 ** 24 - 1) }), ({ a, b }) => {
    for (const { circuit, simulator } of simulators) {
      [a, b].forEach((n, i) => simulator.put(circuit.inputs[i], BigInt(n)));
      simulator.settle();
      assert.equal(simulator.number(circuit.outputs[0].bits), a + b >= 2 ** 24 ? 1n : 0n);
    }
  });
});

test('registers and memories do from one tick to the next what a program would do', () => {
  const circuit = chip(`chip it<D = 5>(write, at: 3, value: 4, back) -> (seen: 4, writes: 4, last: 4) {
    memory cell: D of 4;
    reg done: 4 = 9;
    if write and at < D { cell[at] <- value; done <- done + 1; }
    if back { done <- 9; }
    seen = cell[at];
    writes = done;
    last = before(value);
  }`);
  const simulator = createSimulator(circuit);
  const deed = gen.record({ write: gen.int(0, 1), at: gen.int(0, 7), value: gen.int(0, 15), back: gen.pick([0, 0, 0, 1]) });
  forAll(gen.array(deed, 0, 30), (deeds) => {
    simulator.reset();
    const cells = [0, 0, 0, 0, 0];
    let [writes, last] = [9, 0];
    for (const { write, at, value, back } of deeds) {
      [write, at, value, back].forEach((n, i) => simulator.put(circuit.inputs[i], BigInt(n)));
      simulator.settle();
      assert.deepEqual(circuit.outputs.map(({ bits }) => Number(simulator.number(bits))), [cells[at] ?? 0, writes, last]);
      if (write && at < 5) {
        cells[at] = value;
        writes = (writes + 1) % 16;
      }
      if (back) writes = 9;
      last = value;
      simulator.tick();
    }
  });
});

test('what is built in does what its name says', () => {
  const text = `chip it(a: 6, b: 6) -> (w: 9, s: 9, r: 18, some, every, uneven, below, bits: 5, first_one, up: 4) {
    w = wide(a, 9); s = signed(a, 9); r = repeat(3, a);
    some = any(a); every = all(a); uneven = odd(a); below = less_signed(a, b);
    bits = width([a, b]) + log2(33) + log2(1) + log2(2); first_one = first(); up = [a, b][8:5];
  }`;
  const six = (n: bigint) => BigInt.asIntN(6, n);
  forAll(gen.record({ a: gen.int(0, 63), b: gen.int(0, 63) }), (given) => {
    const [a, b] = [BigInt(given.a), BigInt(given.b)];
    const ones = [...given.a.toString(2)].filter((digit) => digit === '1').length;
    assert.deepEqual(run(text, [a, b]).map(Number), [
      a, BigInt.asUintN(9, six(a)), a * 0b1000001000001n, a !== 0n, a === 63n, ones % 2, six(a) < six(b), 12 + 6 + 0 + 1, 1, (((a << 6n) | b) >> 5n) & 15n,
    ].map(Number));
  });
  const { registers } = chip('chip it() -> (z) { z = first() or first(); }');
  assert.deepEqual(registers.map(({ name, start }) => [name, start]), [['first', 1n]]);
});

test('what is known while the chip is built comes to the same as in any other program', () => {
  type Known = { text: string; value: bigint };
  const yes = (truth: boolean) => (truth ? 1n : 0n);
  const signs: Record<string, (a: bigint, b: bigint) => bigint> = {
    '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b, '&': (a, b) => a & b, '|': (a, b) => a | b, '^': (a, b) => a ^ b,
    and: (a, b) => yes(a !== 0n && b !== 0n), or: (a, b) => yes(a !== 0n || b !== 0n), implies: (a, b) => yes(a === 0n || b !== 0n),
    '==': (a, b) => yes(a === b), '!=': (a, b) => yes(a !== b), '<': (a, b) => yes(a < b), '<=': (a, b) => yes(a <= b), '>': (a, b) => yes(a > b), '>=': (a, b) => yes(a >= b),
  };
  const sum = (depth: number): Gen<Known> => (r) => {
    if (depth === 0 || r() < 0.2) {
      const value = BigInt(gen.int(0, 5)(r));
      return { text: String(value), value };
    }
    const [a, b] = [sum(depth - 1)(r), sum(depth - 1)(r)];
    const sign = gen.pick(Object.keys(signs))(r);
    if ((sign === '/' || sign === '%') && b.value === 0n) return a;
    return { text: `(${a.text} ${sign} ${b.text})`, value: signs[sign](a.value, b.value) };
  };
  forAll(gen.record({ known: sum(4), by: gen.int(0, 6) }), ({ known: { text, value }, by }) => {
    // Once as a value, and once as a size, which is worked out by itself.
    assert.deepEqual(run(`chip it() -> (z: 40, wide_enough) { let n = ${text}; z = wide(n, 40); wide_enough = width(wide(0, ${text} & 15 | 16)) == (n & 15 | 16); }`, []), [BigInt.asUintN(40, value), 1n]);
    assert.deepEqual(run(`chip it() -> (left: 48, right: 48) { let n = ${text}; left = wide(n << ${by}, 48); right = wide(n >> ${by}, 48); }`, []), [BigInt.asUintN(48, value << BigInt(by)), BigInt.asUintN(48, value >> BigInt(by))]);
  }, { runs: 300 });
});

test('a choice between plain numbers is as wide as the place it goes to', () => {
  assert.deepEqual(run('chip it(a: 2) -> (z: 5) { z = match a { 0 => 30, 1 => if a == 1 { 7 } else { 8 }, _ => 1 }; }', [1n]), [7n]);
  assert.deepEqual(run('chip it(a) -> (z: 3) { reg r: 3 = 6; r <- if a { 1 } else { 2 }; z = r; }', [1n]), [6n]);
  assert.throws(() => chip('chip it(a) -> (z) { let b = if a { 1 } else { 0 }; z = b; }'), /not known how wide/);
});

test('what comes up in each round of a loop has a name of its own', () => {
  const { registers, wires } = chip(`chip part(a) -> (b) { reg r: 1; r <- a; b = r; }
    chip it(a: 3) -> (z: 3) { for i in 0..3 { reg r: 1; r <- a[i]; z[i] = r ^ part(a[i]); } }`);
  assert.deepEqual(registers.map(({ name }) => name), ['r[0]', 'part[0].r', 'r[1]', 'part[1].r', 'r[2]', 'part[2].r']);
  assert.equal(new Set(wires.map(({ name }) => name)).size, wires.length);
});

test('a text that would take for ever to build is refused before long', () => {
  // Two of itself at each of forty levels.
  const twice = 'chip f<N>(a) -> (z) { if N == 0 { z = a; } else { z = f<N - 1>(a) ^ f<N - 1>(not a); } } chip it(a) -> (z) { z = f<40>(a); }';
  // Loops that do nothing take their time all the same.
  const idle = 'chip it(a) -> (z) { z = a; for i in 0..400 { for j in 0..900 { for k in 0..4096 { } } } }';
  // So does work from which no gate comes.
  const folded = 'chip it(a) -> (z) { z = a; for i in 0..4000 { let x = wide(0, 4096) & wide(a, 4096); let y = wide(0, 4096) * wide(a, 4096); } }';
  for (const text of [twice, idle, folded]) assert.throws(() => chip(text), (error: unknown) => error instanceof TextError && /too long to build/.test(error.message));
});

test('two chips of a kind have two names, and what was a tick ago is remembered once', () => {
  const text = 'chip count(up) -> (n: 2) { reg n_now: 2; if up { n_now <- n_now + 1; } n = n_now; } chip it(a, b) -> (z, same) { z = count(a) == count(b); same = before(z) == before(z) and before(a); }';
  assert.deepEqual(chip(text).registers.map(({ name }) => name), ['count.n_now', 'count 2.n_now', 'before a']);
});

test('no gate is built twice, none without need, and each knows the words that asked for it', () => {
  const text = 'chip it(a: 8, b: 8) -> (x: 8, y: 8, same) { x = a + b; y = b + a; let unused = a * b; same = x == y; }';
  const { nodes, sites, outputs } = chip(text);
  assert.deepEqual(outputs[0].bits, outputs[1].bits);
  assert.deepEqual(outputs[2].bits, [0]);
  assert.ok(nodes.count < 1 + 16 + 8 * 5, String(nodes.count));
  const seen = new Set<string>();
  for (let node = 0; node < nodes.count; node++) {
    const feeds = feedsOf(nodes, node);
    if (!feeds.length) continue;
    assert.ok(feeds.every((wire) => wire >> 1 < node && wire > 1));
    assert.ok(!seen.has(String([nodes.kind[node], feeds])));
    seen.add(String([nodes.kind[node], feeds]));
    const { at, end } = sites[nodes.site[node]];
    assert.equal(text.slice(at, end), 'a + b');
  }
});

test('what cannot be built is answered with the place and a way out', () => {
  const wrong: [text: string, at: string | null, message: RegExp][] = [
    ['chip it(a: 4) -> (z: 4) { z = a + c; }', 'c', /Nothing is called c/],
    ['chip it(a: 4) -> (z: 4) { z = [a, a]; }', '[a, a]', /4 bits are needed here, and this has 8/],
    ['chip it(a: 4) -> (z: 4) { z = a + wide(a, 5); }', 'a + wide(a, 5)', /One side has 4 bits and the other 5/],
    ['chip it(a: 4) -> (z) { z = a[4]; }', 'a[4]', /from 0 to 3/],
    ['chip it(a: 4) -> (z: 4) { wire c: 4; c[1] = c[0]; z = c; }', 'c[0]', /read before it is given a value/],
    ['chip it(a: 4) -> (z: 4) { z[2:0] = a[2:0]; }', 'z: 4', /z\[3\] is not given a value, though other bits are/],
    ['chip it(a) -> (z) { z = a; z = a; }', 'z', /has a value already/],
    ['chip it(a) -> (z) { reg r: 1; r = a; z = r; }', 'r', /“<-”/],
    ['chip it(a) -> (z) { z <- a; }', 'z', /remembers nothing/],
    ['chip it(a) -> (z) { if a { z = 1; } }', 'z', /cannot stand under a condition/],
    ['chip it(a) -> (z) { z = it(a); }', 'it(a)', /without an end/],
    ['chip it(a: 2) -> (z) { z = match a { 0 | 1 => 1, 2 => 0 }; }', 'match a { 0 | 1 => 1, 2 => 0 }', /“_” stands for all others/],
    ['chip it(a: 2) -> (z) { z = match a { 0 | 1 => 1, 1 => 0, _ => 0 }; }', '1', /dealt with before/],
    ['chip it(a: 2) -> (z) { z = match a { 0 => 1, 3 => 1, -1 => 0, 1 => 0 }; }', '-1', /dealt with before/],
    ['chip it(a: 2) -> (z) { z = a == 4; }', 'a == 4', /4 does not fit into 2 bits/],
    ['chip it(a: 2) -> (z) { z = a; }', 'a', /1 bit are needed|1 bit/],
    ['chip it(a: 2) -> (z) { z = if a { 1 } else { 0 }; }', 'a', /Yes or no is asked/],
    ['chip it(a: 2) -> (z: 2) { z = a / 2; }', 'a / 2', /no gate that divides/],
    ['chip it(a: 2) -> (z: 2) { z = a < 1 < 2; }', '<', /cannot be chained\. Say both, with “and”/],
    ['chip it(a) -> (z) { z = a }', '}', /“;” was expected here/],
    ['chip it(a) -> (z) { z = a; ', ';', /but the text ends/],
    ['chip it(a) -> (z) { z = 12ab; }', '12a', /cannot go on with letters/],
    ['chip it(a) -> (z) { z = a § a; }', '§', /means nothing here/],
    ['chip two() -> (x, y) { x = 0; y = 1; } chip it(a) -> (z) { z = two(); }', 'two()', /Say which one: \.x, \.y/],
    ['chip it(a: 9) -> (z) { z = a[1 >> 5000]; }', '1 >> 5000', /0 to 4096 places/],
    ['chip it(a: 9) -> (z) { z = a[1 >> (0 - 1)]; }', '1 >> (0 - 1)', /0 to 4096 places/],
    ['chip it(a) -> (z: 5000) { z = 0; }', '5000', /from 1 to 4096/],
    ['chip it<W>(a: W) -> (z: W) { z = a; }', 'W', /<W = 8>/],
    ['chip it(a) -> (z) { z = 🙂; }', '🙂', /“🙂” means nothing/],
    ['chip it(a: 4096) -> (z: 4096) { z = a * a; }', 'a * a', /more than 100,000 gates/],
    ['let a = 1 << 4000; let b = a * a * a * a; let c = b * b; let d = c * c; let e = d * d; chip it(a) -> (z) { z = a; }', 'd * d', /more than 65,536 bits/],
    [`chip it(a) -> (z) { z = ${'('.repeat(50_000)}a; }`, '(', /nested too deep/],
    [`chip it(a) -> (z) { z = a${' ^ a'.repeat(50_000)}; }`, null, /nested too deep/],
    ['chip it(a: 4096) -> (z) { z = any(repeat(4096, a)); }', 'repeat(4096, a)', /row of 16,777,216 bits/],
    ['chip it(a: 4096) -> (z) { z = any([a, a]); }', '[a, a]', /row of 8,192 bits/],
  ];
  for (const [text, place, message] of wrong) {
    assert.throws(() => chip(text), (error: unknown) => {
      assert.ok(error instanceof TextError, String(error));
      assert.match(error.message, message);
      assert.equal(text.slice(error.at, error.end), place ?? text.slice(error.at, error.end), error.message);
      return true;
    }, text);
  }
});
