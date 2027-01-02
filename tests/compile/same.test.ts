/**
 * Whether two programs are the same. What is called the same has to do the same, and where a difference is claimed it has to show. To see
 * that it is not believed too easily, programs are broken on purpose.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from '../../src/compile/graph/build.ts';
import { blocksOf, copyOf, nodeAt, addNumber, type Graph, type Op } from '../../src/compile/graph/graph.ts';
import { readAs } from '../../src/compile/graph/operate.ts';
import { agree, inputsFor, run } from '../../src/compile/graph/run.ts';
import { widthOf } from '../../src/compile/language/syntax.ts';
import { optimise, prove } from '../../src/compile/optimise.ts';
import { multiplierFor, signedMultiplierFor } from '../../src/compile/passes/divide.ts';
import { tidy } from '../../src/compile/passes/tidy.ts';
import { compare, type Sameness } from '../../src/compile/proof/same.ts';
import { toolFor } from '../../src/compile/rules/apply.ts';
import { readRule } from '../../src/compile/rules/rule.ts';
import { mulberry32 } from '../../src/lib/property.ts';
import type { Random } from '../support/property.ts';
import { programFrom } from './programs.ts';

const wanted = (inputs: string, body: string, result = 'u32') => build(`fn it(${inputs}) -> ${result} { ${body} }`);
/** Runs both on many inputs, and on those that a verdict names. */
function holdsUp(one: Graph, other: Graph, verdict: Sameness, random: Random) {
  if (verdict.kind === 'different') assert.ok(!agree(run(one, verdict.inputs), run(other, verdict.inputs)), 'a difference that does not show');
  if (verdict.kind === 'same') {
    for (let i = 0; i < 40; i++) {
      const inputs = inputsFor(one, random);
      assert.ok(agree(run(one, inputs, { patience: 20_000 }), run(other, inputs, { patience: 20_000 })), `called the same, and with ${inputs} they are not`);
    }
  }
}
/** Programs at random that the language takes. */
function* programs(count: number, isShort: boolean) {
  for (let seed = 0; count > 0; seed++) {
    const text = programFrom(mulberry32(seed), isShort);
    let graph: Graph;
    try {
      graph = tidy(build(text));
    } catch {
      continue;
    }
    count -= 1;
    yield { text, graph, random: mulberry32(seed + 7) };
  }
}

test('no step of the optimiser is called wrong, and nearly all are proven', () => {
  let [proven, open] = [0, 0];
  for (const { text, graph, random } of programs(70, true)) {
    for (const step of optimise(graph)) {
      const verdict = prove(step);
      assert.notEqual(verdict.kind, 'different', `${step.kind} in ${text}`);
      holdsUp(step.before, step.after, verdict, random);
      if (verdict.kind === 'same') proven += 1;
      else open += 1;
    }
  }
  assert.ok(proven > 80 && open <= proven / 25, `${proven} proven, ${open} open`);
});

/** One small mistake of the kind that an optimiser could make. */
function broken(graph: Graph, random: Random): Graph | null {
  const found = copyOf(graph);
  const all = blocksOf(found);
  const [, block] = all[Math.floor(random() * all.length)];
  if (block.end.kind === 'fork' && random() < 0.3) {
    block.end = { ...block.end, yes: block.end.no, no: block.end.yes };
    return found;
  }
  const ids = [...block.body, ...block.merges];
  if (!ids.length) return null;
  const id = ids[Math.floor(random() * ids.length)];
  const node = nodeAt(found, id);
  const other: Partial<Record<Op, Op>> = { add: 'sub', sub: 'add', less: 'sless', sless: 'less', shr: 'sshr', sshr: 'shr', div: 'sdiv', sdiv: 'div', and: 'or', or: 'xor', eq: 'less' };
  const number = node.inputs.findIndex((input) => nodeAt(found, input).op === 'number' && nodeAt(found, input).type !== 'bool');
  if (number >= 0 && random() < 0.6) {
    const { value, type, site } = nodeAt(found, node.inputs[number]);
    found.nodes[id] = { ...node, inputs: node.inputs.with(number, addNumber(found, BigInt.asUintN(widthOf(type), value + 1n), type, site)) };
  } else if (other[node.op]) found.nodes[id] = { ...node, op: other[node.op]! };
  else if (node.inputs.length === 2 && node.op !== 'merge') found.nodes[id] = { ...node, inputs: node.inputs.toReversed() };
  else return null;
  return found;
}

test('a mistake in a program is found, and where it makes no difference that is what is said', () => {
  const counts = { same: 0, different: 0, open: 0 };
  for (const { text, graph, random } of programs(110, true)) {
    const wrong = broken(graph, random);
    if (!wrong) continue;
    const verdict = compare(graph, wrong);
    counts[verdict.kind] += 1;
    try {
      holdsUp(graph, wrong, verdict, random);
    } catch (error) {
      throw new Error(`${(error as Error).message}\n${text}`);
    }
  }
  assert.ok(counts.different > 30 && counts.open < counts.different / 4, JSON.stringify(counts));
});

test('one input out of four billion is enough', () => {
  const plain = wanted('x: u32', 'return x;');
  const verdict = compare(plain, wanted('x: u32', 'return if x * x * 3 + x * 7 == 0x12345670 { 0 } else { x };'));
  assert.ok(verdict.kind === 'different');
  const [x] = verdict.inputs;
  assert.equal(BigInt.asUintN(32, x * x * 3n + x * 7n), 0x12345670n);
  // Nobody reaches this number in a few rounds, and it is found in front of the loop.
  const late = compare(wanted('x: u32', 'var n = x; while n > 3 { n /= 3; } return n;'), wanted('x: u32', 'var n = x; while n > 3 { n /= 3; } return if x * 5 == 123456789 { 7 } else { n };'));
  assert.ok(late.kind === 'different' && BigInt.asUintN(32, late.inputs[0] * 5n) === 123456789n);
});

test('a rule that is wrong for one number is never proven, whatever stands around it', () => {
  const wrong = toolFor(readRule('x * 5 == C => false'), ['i32', 'u32']);
  const rare = 'if a * 5 == 123456789 { 1 } else { 0 }';
  const verdicts = { same: 0, different: 0, open: 0 };
  for (let seed = 0, tried = 0; tried < 24; seed++) {
    const random = mulberry32(seed);
    // Variables that always hold the same where a loop begins, without a word about it in the text, are what the induction has to find.
    const text = programFrom(random, true)
      .replace('{\n', '{\nvar p = 6; var q = 3; var r = 4;\n')
      .replace(/for (\w+) in .*\{/g, (line, i) => `${line} p += (${i} * ${i}) & 2; q ^= (${i} * (${i} + 1)) & 1; r = r & r;`)
      .replace(/return (.*);\n\}$/, (_, value) => `return (${rare}) + (p & q & r) + (${value});\n}`);
    let graph: Graph;
    try {
      graph = tidy(build(text));
    } catch {
      continue;
    }
    const step = optimise(graph, [wrong]).next().value;
    if (!step || step.kind !== 'own') continue;
    tried += 1;
    const verdict = prove(step);
    verdicts[verdict.kind] += 1;
    for (let i = 0; i < 20; i++) {
      const inputs = inputsFor(graph, random).with(0, 883684817n);
      if (verdict.kind === 'same') assert.ok(agree(run(step.before, inputs), run(step.after, inputs)), text);
    }
    holdsUp(step.before, step.after, verdict, random);
  }
  assert.ok(verdicts.different > 12, JSON.stringify(verdicts));
});

test('a difference is told with small numbers if there are any', () => {
  const halves = compare(wanted('x: i32', 'return x / 2;', 'i32'), wanted('x: i32', 'return x >> 1;', 'i32'));
  assert.ok(halves.kind === 'different');
  assert.equal(readAs(halves.inputs[0], 'i32'), -1n);
  const thrice = compare(wanted('x: u64', 'return x * 3 / 3;', 'u64'), wanted('x: u64', 'return x;', 'u64'));
  assert.ok(thrice.kind === 'different');
  assert.equal(thrice.inputs[0], (1n << 64n) / 3n + 1n, 'the first for which the product does not fit');
});

test('loops are compared without counting their rounds', () => {
  const sum = wanted('n: u32, k: u32', 'var s = 0; for i in 0..n { s += i * k; } return s;');
  const added = wanted('n: u32, k: u32', 'var s = 0; var step = 0; for i in 0..n { s += step; step += k; } return s;');
  const verdict = compare(sum, added);
  assert.equal(verdict.kind, 'same');
  const off = compare(sum, wanted('n: u32, k: u32', 'var s = 0; var step = 0; for i in 0..n { step += k; s += step; } return s;'));
  assert.ok(off.kind === 'different' && agree(run(sum, off.inputs), run(added, off.inputs)), 'the right one is right there as well');
  // One goes on for ever where the other gives an answer. No run can show that, so nothing is claimed.
  const endless = compare(wanted('n: u32', 'var i = n; while i != 0 { i -= 1; } return 5;'), wanted('n: u32', 'var i = n; while i != 0 { i -= 2; } return 5;'));
  assert.notEqual(endless.kind, 'same');
});

test('a product of 64 bits is no division by a number that does not exist', () => {
  // By 2863311532, that is, and with a sign there is no such number. Read as the one below zero it was once believed.
  const product = wanted('x: i32, y: i32', 'if y != 12345 { return 0; } return (i64(x) * 3) >> 33;', 'i64');
  const divided = wanted('x: i32, y: i32', 'if y != 12345 { return 0; } return i64(x / ~1431655764) + i64(x >> 31);', 'i64');
  const verdict = compare(product, divided);
  assert.ok(verdict.kind === 'different' && verdict.inputs[1] === 12345n);
  holdsUp(product, divided, verdict, mulberry32(1));
  assert.notEqual(compare(product, wanted('x: i32, y: i32', 'if y != 12345 { return 0; } return if x < 0 { -1 } else { 0 };', 'i64')).kind, 'different');
});

test('nothing impossible is taken for given, from which anything would follow', () => {
  // Three things meet in one `and`, and it is zero whenever the loop begins a round. Once it was worked out from two of them.
  const program = (last: string) => wanted('x: u32, y: u32, n: u32', `
    var a = 6; var b = 3; var c = 4; var s = 0;
    for i in 0..n { s += a & b & c; let t = (i * i) & 2; a += t; b += t; c += t; }
    return ${last};`);
  const verdict = compare(program('if x * 5 == 123456789 and y * 5 == 123456789 { 7 } else { s }'), program('s'));
  assert.ok(verdict.kind === 'different' && verdict.inputs[0] === 883684817n && verdict.inputs[1] === 883684817n);
});

test('a number that the programs name themselves is tried, however long the way to it is', () => {
  const program = (last: string) => wanted('x: i32, y: i32', `var v = x; for i in 0..(x & 7) { v ^= (i / 10 & (i ^ v)) + ${last}; v ^= 5 * v + 1; } return v * y;`, 'i32');
  const verdict = compare(program('if x * 5 == 123456789 { 1 } else { 0 }'), program('0'));
  assert.ok(verdict.kind === 'different' && verdict.inputs[0] === 883684817n);
});

test('the proofs of a step lead from the program before it to the one after it without a gap', () => {
  let longest = 0;
  const texts = ['fn it(a: u32) -> u32 { var s = a; for i in 0..3 { s = (s - 5) * s + i; } return s; }'];
  for (const graph of [...texts.map((text) => tidy(build(text))), ...[...programs(60, false)].map((each) => each.graph)]) {
    let now = graph;
    for (const { before, after, links } of optimise(graph)) {
      assert.equal(before, now);
      assert.equal(links[0].one, before);
      assert.equal(links.at(-1)!.other, after);
      links.slice(1).forEach(({ one }, i) => assert.equal(one, links[i].other));
      longest = Math.max(longest, links.length);
      now = after;
    }
  }
  assert.equal(longest, 3);
});

test('a loop that no random number reaches is compared all the same', () => {
  const behind = (loop: string) => wanted('x: u32, k: u32', `var s = 0; if x * 5 == 123456789 { ${loop} } return s;`);
  const plain = behind('for i in 0..k { s += i * x; }');
  assert.equal(compare(plain, behind('var at = 0; for i in 0..k { s += at; at += x; }')).kind, 'same');
  const other = compare(plain, behind('var at = 0; for i in 0..k { at += x; s += at; }'));
  assert.ok(other.kind === 'different' && BigInt.asUintN(32, other.inputs[0] * 5n) === 123456789n && other.inputs[1] > 0n);
});

test('to stop is an answer as well', () => {
  const careful = wanted('a: u32, b: u32', 'check b != 0; return a / b;');
  assert.equal(compare(careful, wanted('a: u32, b: u32', 'return a / b;')).kind, 'same');
  const careless = compare(careful, wanted('a: u32, b: u32', 'return if b == 0 { 0 } else { a / b };'));
  assert.ok(careless.kind === 'different' && careless.inputs[1] === 0n && careless.runs[0].kind === 'stops');
});

test('dividing by multiplying is right at the numbers where it would go wrong first', () => {
  const top = (1n << 32n) - 1n;
  const divisors = [3n, 5n, 6n, 7n, 9n, 10n, 11n, 13n, 25n, 100n, 125n, 625n, 641n, 1000n, 10_000n, 1_000_000_007n, 2_147_483_647n, 2_147_483_649n, 4_294_967_294n, top];
  const random = mulberry32(3);
  for (let i = 0; i < 400; i++) divisors.push(2n + (BigInt(Math.floor(random() * 2 ** 32)) >> BigInt(Math.floor(random() * 30))));
  for (const d of divisors.filter((each) => each & (each - 1n))) {
    const { by, more, places } = multiplierFor(d);
    assert.ok(top * by + more < 1n << 64n, `${d}: it all fits`);
    for (const x of [0n, 1n, d - 1n, d, d + 1n, 2n * d - 1n, (top / d) * d - 1n, (top / d) * d, top - 1n, top]) {
      if (x <= top) assert.equal((x * by + more) >> places, x / d, `${x} / ${d}`);
    }
    if (d > 2_147_483_647n) continue;
    const signed = signedMultiplierFor(d);
    const low = -(1n << 31n);
    for (const x of [low, low + 1n, (low / d) * d, (low / d) * d + 1n, (low / d) * d - 1n, -d - 1n, -d, 1n - d, -1n, 0n, 1n, d - 1n, d, -low - 1n]) {
      if (x >= low && x < -low) assert.equal(((x * signed.by) >> signed.places) + (x < 0n ? 1n : 0n), x / d, `${x} / ${d}`);
    }
  }
});
