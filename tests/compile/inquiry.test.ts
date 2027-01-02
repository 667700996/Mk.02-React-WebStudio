/**
 * What the page says of a function and of a rule, from the text to the words, and what the optimiser is good for.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { answerTo, deedsOf, everyInput, proofOf, readNumber, rulingOf, shown } from '../../src/compile/answer.ts';
import { EXAMPLES, RULES, TYPES } from '../../src/compile/examples.ts';
import { blocksOf, nodeAt, type Graph } from '../../src/compile/graph/graph.ts';
import { run } from '../../src/compile/graph/run.ts';
import { shapeOf } from '../../src/compile/graph/shape.ts';
import { inquire, learn, lookInto, NOTHING, tryRule, type Inquiry } from '../../src/compile/inquiry.ts';
import { toolFor } from '../../src/compile/rules/apply.ts';
import { BOOK } from '../../src/compile/rules/book.ts';
import { judge } from '../../src/compile/rules/judge.ts';
import { readRule } from '../../src/compile/rules/rule.ts';
import { laidOver } from '../../src/compile/text/living.ts';
import { textOf } from '../../src/compile/text/write.ts';

const example = (name: string) => EXAMPLES.find((each) => each.name === name)!;
const inquiryInto = (name: string) => lookInto(example(name).text, example(name).rule);
const last = ({ program, steps }: Inquiry): Graph => (steps.at(-1)?.stage ?? program!.stage).graph;
const opsIn = (graph: Graph) => blocksOf(graph).flatMap(([, { body }]) => body.map((id) => nodeAt(graph, id).op as string));

test('every example is proven step by step, or its rule is what goes wrong', () => {
  for (const { name, rule, inputs } of EXAMPLES) {
    const inquiry = inquiryInto(name);
    const { answer, words } = answerTo(inquiry);
    assert.equal(answer, rule ? 'Not any more.' : 'Yes, always.', `${name}: ${words}`);
    const bits = inputs.map((value) => BigInt.asUintN(32, value));
    const [before, after] = [run(inquiry.program!.stage.graph, bits), run(last(inquiry), bits)];
    assert.ok(after.work < before.work, `${name} is not faster`);
    if (!rule) assert.deepEqual({ ...after, work: 0 }, { ...before, work: 0 });
  }
});

test('the optimiser does what its steps are called after', () => {
  const sum = last(inquiryInto('A check sum'));
  assert.equal(shapeOf(sum).loops.length, 0);
  assert.equal(blocksOf(sum).length, 1, 'nothing is decided any more');
  assert.equal(run(sum, [65n]).kind === 'gives' && (run(sum, [65n]) as { value: bigint }).value, 0xd3d99e8bn, 'the CRC-32 of an A');
  for (const name of ['A weekday', 'Digits', 'A picture']) assert.ok(!opsIn(last(inquiryInto(name))).some((op) => /div|mod/.test(op)), `${name} still divides`);
  const day = (...date: bigint[]) => run(last(inquiryInto('A weekday')), date.map((each) => BigInt.asUintN(32, each)));
  for (const [year, month, date] of [[1969, 7, 20], [2000, 2, 29], [1900, 3, 1], [2100, 12, 31]]) {
    const wanted = BigInt(new Date(Date.UTC(year, month - 1, date)).getUTCDay());
    const given = day(BigInt(year), BigInt(month), BigInt(date));
    assert.ok(given.kind === 'gives' && given.value === wanted, `${year}-${month}-${date}`);
  }
  // In the inner loop of the picture one multiplication is left that the text asks for, and one that divides.
  const picture = last(inquiryInto('A picture'));
  const { loops } = shapeOf(picture);
  const inner = blocksOf(picture).filter(([at]) => loops[0].blocks.has(at)).flatMap(([, { body }]) => body.map((id) => nodeAt(picture, id).op));
  assert.equal(inner.filter((op) => op === 'mul').length, 2);
  const facts = inquiryInto('A picture').steps.flatMap((step) => step.facts.map((pair) => pair.join(' = ')));
  assert.deepEqual(facts, ['y2 = y * wide'], 'what the induction rests on is told once');
});

test('what was decided on the way is not asked again', () => {
  const { steps } = lookInto('fn gcd(a: u32, b: u32) -> u32 { var x = a; var y = b; while y != 0 { let r = x % y; x = y; y = r; } return x; }');
  const text = textOf(steps.at(-1)!.stage.lines);
  assert.ok(!text.includes('check'), text);
  assert.equal(blocksOf(steps.at(-1)!.stage.graph).some(([, { end }]) => end.kind === 'stop'), false);
});

test('each rule of the book is right for exactly those types that it is used for', () => {
  for (const { text, types } of BOOK) {
    const reading = readRule(text);
    for (const type of TYPES) assert.equal(judge(reading, type).kind === 'same', types.includes(type), `${text} for ${type}`);
  }
});

test('a rule that somebody brings is told where it fails, in the numbers it fails with', () => {
  const rulings = (text: string) => {
    const inquiry = [...tryRule(text)].reduce(learn, NOTHING);
    return TYPES.map((type) => rulingOf(inquiry.trial!, type).words);
  };
  assert.deepEqual(rulings('x / 2 => x >> 1'), ['wrong if x = −1', 'always true', 'wrong if x = −1', 'always true']);
  assert.deepEqual(rulings('x + 1 > x => true').slice(0, 2), ['wrong if x = 2,147,483,647', 'wrong if x = 4,294,967,295']);
  assert.deepEqual(rulings('x % C => x & (C - 1) if popcount(C) == 1').slice(0, 2), ['wrong if x = −1 and C = 2', 'always true']);
  // Wrong for two numbers of 32 bits together, one of which only the condition names.
  const hidden = rulings('if y == 12345 { (i64(i32(x)) * 3) >> 33 } else { 0 } => if y == 12345 { i64(i32(x) / ~1431655764) + i64(i32(x) >> 31) } else { 0 }');
  for (const words of hidden) assert.match(words, /^wrong if .*12,345/);
  assert.deepEqual(rulings('if c { x } else { y } => y').slice(0, 1), ['wrong if c = true, x = 0 and y = 1']);
  assert.deepEqual(rulings('x >> A >> B => x >> A + B')[1], 'wrong if x = 1, A = 1 and B = 31');
  assert.equal(rulings('1 + 1 => 3')[0], 'always wrong');
  // A rule may have nothing to say, or only to some types.
  assert.deepEqual(new Set(rulings('x % C => 0 if C != C')), new Set(['no number meets the condition']));
  assert.deepEqual(rulings('x / -1 => -x'), ['always true', '-1 does not fit into u32', 'always true', '-1 does not fit into u64']);
  for (const text of RULES) assert.ok(readRule(text), text);
  for (const [text, complaint] of [['x => 2', /fit everything/], ['x + 1 => y', /y does not stand on the left/], ['x + 1 =>', /./], ['x + y => y + x if y > 2', /Only a number that is known/]] as const) {
    const [news] = [...tryRule(text)];
    assert.ok(news.kind === 'rule refused' && complaint.test(news.refusal.complaint), text);
  }
  // What a condition says of a large number depends on its sign.
  const large = lookInto('fn it(a: u32) -> u32 { return a + 3000000000; }', 'x + C => x - (0 - C) if C > 5');
  assert.equal(large.steps[0].kind, 'own');
  // Rules that undo each other come to an end.
  const swap = lookInto('fn it(a: u32, b: u32) -> u32 { return a - b; }', 'x - y => -(y - x)');
  assert.ok(swap.done);
  // So does one that puts there what it has found.
  const same = lookInto('fn it(a: u32, b: u32) -> u32 { return a + b; }', 'x + y => (x + y) * 1');
  assert.ok(same.done && same.steps.every(({ verdict }) => verdict?.kind === 'same'));
  assert.ok(toolFor(readRule('x + 0 => x'), TYPES).forms.length === 2, 'with and without a sign this rule is the same');
});

test('the answer is never more than what is known', () => {
  const text = 'fn it(a: u32) -> u32 { return a * 8 / 8 + a % 8; }';
  const news = [...inquire(text, null, () => 0)];
  assert.equal(answerTo(NOTHING).answer, 'Reading.');
  const midway = news.slice(0, 2).reduce(learn, NOTHING);
  assert.equal(answerTo(midway).answer, 'Looking.');
  assert.equal(proofOf(midway.steps[0]), 'Being proven.');
  const whole = news.reduce(learn, NOTHING);
  assert.match(answerTo(whole).words, /for all 4,294,967,296 inputs/);
  assert.equal(everyInput(lookInto('fn it(a: u64, b: bool) -> u64 { return a; }').program!.stage.graph), '2⁶⁵');
  // One step that stays open is enough to say so, and a difference outweighs it.
  const open = learn({ ...whole, steps: [...whole.steps, whole.steps[0]] }, { kind: 'verdict', verdict: { kind: 'open' }, facts: [] });
  assert.equal(answerTo(open).answer, 'Not settled.');
  const wrong = lookInto('fn it(a: i32) -> i32 { return a / 2; }', 'x / 2 => x >> 1');
  assert.match(answerTo(wrong).words, /With a = −1 there was 0, and now there is −1\. Your rule did that, in step 1/);
  assert.deepEqual(deedsOf(wrong.steps[0]), [{ what: 'x / 2 => x >> 1', count: 1 }]);
  // A text that is no function leaves what was there, and says that it is about the one before.
  const refused = [...inquire('fn it(', null, () => 0)].reduce(learn, whole);
  assert.equal(answerTo(refused).answer, 'Not a function yet.');
  assert.equal(refused.program, whole.program);
  assert.equal(answerTo(lookInto('fn it(a: u32) -> u32 { return a; }')).answer, 'Nothing to do.');
  assert.equal(learn(whole, { kind: 'failed' }).done, true);
});

test('a line stays the same line while the program changes around it', () => {
  for (const { text, rule } of EXAMPLES) {
    const { program, steps } = lookInto(text, rule);
    const stages = [program!.stage, ...steps.map(({ stage }) => stage)];
    for (const [i, { lines }] of stages.slice(1).entries()) {
      const before = stages[i].lines;
      const rows = laidOver(before, lines);
      assert.equal(new Set(rows.map(({ line }) => line.key)).size, rows.length, 'no two lines are about the same');
      assert.deepEqual(rows.filter(({ state }) => state !== 'gone').map(({ line }) => line), lines, 'without what is gone it is the new program');
      // And without what is new it is the old one, if each line says again what it said.
      const old = rows.filter(({ state }) => state !== 'new').map(({ line, was }) => `${line.key} ${was ?? line.text}`);
      assert.deepEqual(old.toSorted(), before.map(({ key, text }) => `${key} ${text}`).toSorted());
      for (const { state, from } of rows) assert.ok(from === null || (state === 'new' && before.some(({ key }) => key === from)));
    }
  }
  // What leaves the inner loop of the picture comes out of the line that did it there.
  const { steps } = inquiryInto('A picture');
  const at = steps.findIndex(({ kind }) => kind === 'hoist');
  const moved = laidOver(steps[at - 1].stage.lines, steps[at].stage.lines).filter(({ from }) => from);
  const depthOf = (key: string) => steps[at - 1].stage.lines.find((line) => line.key === key)!.depth;
  assert.deepEqual(moved.map(({ line, from }) => [line.text, depthOf(from!) - line.depth]), [['let t = light * 12;', 2], ['let t2 = y * wide;', 1]]);
  assert.deepEqual(laidOver(null, steps[0].stage.lines).map(({ state }) => state).filter((state) => state !== 'kept'), []);
});

test('a number is taken as it is written, and only if it fits', () => {
  for (const [text, type, bits] of [
    ['12', 'u32', 12n], [' −5 ', 'i32', 4294967291n], ['-5', 'i64', (1n << 64n) - 5n], ['0xffffffff', 'i32', 4294967295n], ['0xFF', 'u32', 255n], ['4294967295', 'u32', 4294967295n], ['true', 'bool', 1n], ['False', 'bool', 0n],
    ['-5', 'u32', null], ['4294967296', 'u32', null], ['2147483648', 'i32', null], ['0x100000000', 'i32', null], ['1.5', 'i32', null], ['', 'u32', null], ['1', 'bool', null], ['true', 'u32', null], ['-true', 'bool', null],
  ] as const) assert.equal(readNumber(text, type), bits, `${text} as ${type}`);
  for (const value of [0n, 1n, 2147483647n, 2147483648n, 4294967295n]) for (const type of ['i32', 'u32'] as const) assert.equal(readNumber(shown(value, type), type), value);
});
