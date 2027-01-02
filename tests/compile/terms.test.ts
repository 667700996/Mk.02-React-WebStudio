/**
 * Terms are written in one form, and whatever is written alike is taken for the same without asking anyone. So a mistake in there would
 * make a false proof. Here expressions at random are compared with what the machine comes to, above all where numbers get too large.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { operate, type Operation } from '../../src/compile/graph/operate.ts';
import { createWiring } from '../../src/compile/proof/bits.ts';
import { createTerms, type Term } from '../../src/compile/proof/terms.ts';
import { createAsker } from '../../src/decide/sat/asker.ts';
import { createGates } from '../../src/decide/sat/gates.ts';
import { mulberry32 } from '../../src/lib/property.ts';
import { forAll, gen, type Random } from '../support/property.ts';

type Terms = ReturnType<typeof createTerms>;
/** An expression as a term, and what it comes to if somebody works it out without terms. */
type Both = { term: Term; width: number; work: (inputs: readonly bigint[]) => bigint };

const SUMS: readonly Operation[] = ['add', 'sub', 'mul', 'and', 'or', 'xor', 'shl', 'shr', 'sshr', 'div', 'sdiv', 'mod', 'smod'];
const TESTS: readonly Operation[] = ['eq', 'less', 'sless'];
const COUNTS: readonly Operation[] = ['above', 'below', 'ones'];
const pick = <T>(random: Random, items: readonly T[]) => items[Math.floor(random() * items.length)];
const below = (random: Random, most: bigint) => ((BigInt(Math.floor(random() * 2 ** 32)) << 32n) | BigInt(Math.floor(random() * 2 ** 32))) % most;

/** Numbers at which something happens: small ones, powers of two and their neighbours, and now and then any other. */
function number(random: Random, width: number): bigint {
  const near = (1n << below(random, BigInt(width))) + below(random, 5n) - 2n;
  return BigInt.asUintN(width, pick(random, [below(random, 12n), near, near, -below(random, 12n), below(random, 1n << BigInt(width))]));
}

function bothWays(terms: Terms, op: Operation, width: number, args: readonly Both[]): Both {
  return {
    term: terms.apply(op, width, args.map(({ term }) => term)),
    width,
    work: (inputs) => operate(op, width, args.map(({ work }) => work(inputs)), args[0].width),
  };
}

/** An expression of this width and of so many storeys. */
function expression(terms: Terms, random: Random, inputs: readonly Both[], width: number, storeys: number): Both {
  const inner = (of = width) => expression(terms, random, inputs, of, storeys - 1);
  const constant = (): Both => {
    const value = number(random, width);
    return { term: terms.number(value, width), width, work: () => value };
  };
  if (!storeys || random() < 0.15) return random() < 0.3 ? constant() : pick(random, inputs.filter((each) => each.width === width));
  const kind = random();
  if (kind < 0.12) {
    const test = bothWays(terms, pick(random, TESTS), 1, [inner(), inner()]);
    return bothWays(terms, 'choose', width, [random() < 0.3 ? bothWays(terms, 'not', 1, [test]) : test, inner(), inner()]);
  }
  if (kind < 0.18) return bothWays(terms, pick(random, COUNTS), width, [inner()]);
  if (kind < 0.4 && width === 64) return bothWays(terms, pick(random, ['wide', 'swide']), 64, [inner(32)]);
  if (kind < 0.4 && width === 32 && inputs.some((each) => each.width === 64)) return bothWays(terms, 'low', 32, [inner(64)]);
  return bothWays(terms, pick(random, SUMS), width, [inner(), random() < 0.6 ? constant() : inner()]);
}

const inputsOf = (terms: Terms, widths: readonly number[]): Both[] => widths.map((width, i) => ({ term: terms.variable(width), width, work: (inputs) => inputs[i] }));
const reading = (terms: Terms, of: readonly Both[], inputs: readonly bigint[]) => terms.createReading((variable) => inputs[of.findIndex(({ term }) => term === variable)]);

test('a term comes to what the machine comes to, with 32 and with 64 bits', () => {
  forAll(gen.int(0, 1e9), (seed) => {
    const random = mulberry32(seed);
    const terms = createTerms();
    const inputs = inputsOf(terms, [32, 32, 64]);
    const roots = Array.from({ length: 4 }, () => expression(terms, random, inputs, pick(random, [32, 64]), 4));
    for (let i = 0; i < 12; i++) {
      const values = inputs.map(({ width }) => number(random, width));
      const read = reading(terms, inputs, values);
      for (const { term, work } of roots) assert.equal(read(term), work(values), String(values));
    }
  }, { runs: 400 });
});

test('a product whose lower part is dropped is called a division only where it is one', () => {
  const random = mulberry32(5);
  const counts = { divisions: 0, others: 0 };
  for (let i = 0; i < 6000; i++) {
    const terms = createTerms();
    const [x] = inputsOf(terms, [32]);
    const isSigned = random() < 0.5;
    const constant = (value: bigint): Both => ({ term: terms.number(value, 64), width: 64, work: () => value });
    // Nearly the factor for some divisor, which may itself be too large to be one.
    const divisor = 2n + (below(random, 1n << 34n) >> below(random, 33n));
    const places = 30n + BigInt(divisor.toString(2).length) + below(random, 3n);
    const by = BigInt.asUintN(64, (1n << places) / divisor + below(random, 3n));
    const more = isSigned || random() < 0.5 ? 0n : pick(random, [by, by - 1n, number(random, 64)]);
    const product = bothWays(terms, 'add', 64, [bothWays(terms, 'mul', 64, [bothWays(terms, isSigned ? 'swide' : 'wide', 64, [x]), constant(by)]), constant(BigInt.asUintN(64, more))]);
    const dropped = bothWays(terms, isSigned ? 'sshr' : 'shr', 64, [product, constant(places)]);
    const isDivision = terms.partsOf(dropped.term).some((part) => {
      const entry = terms.entry(part);
      return entry.kind === 'apply' && (entry.op === 'div' || entry.op === 'sdiv');
    });
    counts[isDivision ? 'divisions' : 'others'] += 1;
    for (const near of [0n, divisor, -divisor, 7n * divisor, 1n << 31n, 1n << 32n, (((1n << 32n) - 1n) / divisor) * divisor, -((1n << 31n) / divisor) * divisor]) {
      for (const value of [near - 1n, near, near + 1n].map((each) => BigInt.asUintN(32, each))) {
        assert.equal(reading(terms, [x], [value])(dropped.term), dropped.work([value]), `(${value} * ${by} + ${more}) >> ${places}, ${isSigned ? 'signed' : 'plain'}`);
      }
    }
  }
  assert.ok(counts.divisions > 500 && counts.others > 500, JSON.stringify(counts));
});

test('something put in the place of a variable is the same as if it had been there from the start', () => {
  forAll(gen.int(0, 1e9), (seed) => {
    const random = mulberry32(seed);
    const terms = createTerms();
    const inputs = inputsOf(terms, [32, 32, 64]);
    const roots = Array.from({ length: 4 }, () => expression(terms, random, inputs, pick(random, [32, 64]), 4));
    const values = inputs.map(({ width }) => number(random, width));
    const known = terms.createSwap(new Map(inputs.map(({ term, width }, i) => [term, terms.number(values[i], width)])));
    for (const { term, work } of roots) assert.equal(terms.numberIn(known(term)), work(values), `${values}: all of it is known`);
    const others = inputs.map(({ width }) => expression(terms, random, inputs, width, 2));
    const put = terms.createSwap(new Map(inputs.map(({ term }, i) => [term, others[i].term])));
    const read = reading(terms, inputs, values);
    for (const { term, work } of roots) assert.equal(read(put(term)), work(others.map((other) => other.work(values))), String(values));
  }, { runs: 400 });
});

test('an equation with one unknown says what it is', () => {
  const terms = createTerms();
  const x = terms.variable(32);
  const isFive = (by: bigint, sum: bigint) => terms.apply('eq', 1, [terms.apply('mul', 32, [x, terms.number(by, 32)]), terms.number(sum, 32)]);
  const plain = terms.apply('eq', 1, [x, terms.number(883684817n, 32)]);
  assert.equal(isFive(5n, 123456789n), plain);
  assert.equal(isFive(3n, BigInt.asUintN(32, 3n * 883684817n)), plain);
  assert.notEqual(isFive(2n, BigInt.asUintN(32, 2n * 883684817n)), plain, 'twice as much is the same for another number as well');
});

test('a number that does not fit is no term', () => {
  const terms = createTerms();
  assert.throws(() => terms.number(1n << 32n, 32), /no number of 32 bits/);
  assert.throws(() => terms.number(-1n, 32), /no number of 32 bits/);
});

test('the circuit of a term comes to the same', () => {
  forAll(gen.int(0, 1e9), (seed) => {
    const random = mulberry32(seed);
    const terms = createTerms();
    const inputs = inputsOf(terms, [8, 8]);
    const roots = Array.from({ length: 4 }, () => expression(terms, random, inputs, 8, 3));
    const values = inputs.map(({ width }) => number(random, width));
    const gates = createGates();
    const wiring = createWiring(gates, terms);
    const words = roots.map(({ term }) => wiring.wordOf(term));
    inputs.forEach(({ term }, i) => wiring.wordOf(term).forEach((l, bit) => gates.require((values[i] >> BigInt(bit)) & 1n ? l : l ^ 1)));
    const asker = createAsker(gates, 10_000);
    assert.equal(asker.ask([]), 'possible');
    words.forEach((word, i) => assert.equal(word.reduce((sum, l, bit) => sum + (asker.holds(l) ? 1n << BigInt(bit) : 0n), 0n), roots[i].work(values), String(values)));
  }, { runs: 200 });
});
