/**
 * What the page says of a chip, from the text to the words. Everything it says is held against what is known of the chip: how it was
 * built here, and at which tick it fails.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { answerTo, standing } from '../../src/silicon/answer.ts';
import { begin, inquire, learn, NO_CHIP, type Inquiry, type News } from '../../src/silicon/inquiry.ts';
import { compile } from '../../src/silicon/language/build.ts';
import { createTries } from '../../src/silicon/prove/tries.ts';

const newsOf = (text: string) => {
  let clock = 0;
  return [...inquire(text, () => (clock += 1000))];
};
const follow = (news: Parameters<typeof learn>[1][], from: Inquiry = begin(NO_CHIP)) => news.reduce(learn, from);
const wholly = (text: string) => follow(newsOf(text));
const chip = (body: string, inputs = 'a: 2') => `chip it(${inputs}) -> (z: 5) { reg n: 5; n <- n + 1; z = n; ${body} }`;

test('the answer says when it fails, and in how many ticks it cannot', () => {
  const { answer, words } = answerTo(wholly(chip('never n == 30;')));
  assert.equal(answer, 'Yes, at tick 31.');
  assert.match(words, /no way to do it in 30 ticks/);
  assert.match(answerTo(wholly(chip('never a == 2;'))).words, /at once/);
  assert.match(answerTo(wholly(chip('always a == 1; always n < 5;'))).words, /at once/);
  for (const [claims, said] of [['always n <= 31;', 'The claim holds'], ['always n <= 31; always a <= 3;', 'Both claims hold'], ['always n <= 31; always a <= 3; always a >= 0;', 'All 3 claims hold']] as const) {
    assert.ok(answerTo(wholly(chip(claims))).words.startsWith(`${said} for ever, whatever goes in. The proof has `), said);
  }
  assert.equal(answerTo(wholly(chip('always n + 1 != n;'))).answer, 'No, never.');
  assert.equal(answerTo(wholly(chip(''))).answer, 'It claims nothing.');
});

test('what is assumed is named where it matters, and told apart from what cannot be met', () => {
  assert.match(answerTo(wholly(chip('assume a == 1; never a == 2;'))).words, /as long as it keeps to what is assumed/);
  assert.equal(answerTo(wholly(chip('assume a == 1 and a == 2; always a == 3;'))).answer, 'It cannot begin.');
  const ends = answerTo(wholly(chip('assume n < 7; always n < 9;')));
  assert.equal(ends.answer, 'It ends at tick 8.');
  assert.match(ends.words, /7 ticks before/);
  // Nothing is said of ticks at which a claim was too hard to settle.
  const hard = follow([{ kind: 'finding', finding: { kind: 'open', claims: [0], ticks: 0 }, seconds: 1 }, { kind: 'finding', finding: { kind: 'stuck', tick: 4 }, seconds: 1 }], begin(wholly(chip('always n < 9;')).chip));
  assert.match(answerTo(hard).words, /In the 3 ticks before, a claim may fail/);
  // A failure on the way there is still a failure.
  assert.equal(answerTo(wholly(chip('assume n < 7; always n < 5;'))).answer, 'Yes, at tick 6.');
});

test('where the search gives up, chance may find something, and it is not said to be the shortest', () => {
  const { chip: it } = wholly(chip('never n == 20; never a == 3;'));
  const open: News[] = [{ kind: 'finding', finding: { kind: 'open', claims: [0, 1], ticks: 6 }, seconds: 1 }, { kind: 'done', seconds: 1 }];
  const looked = follow(open, begin(it));
  assert.equal(answerTo(looked).answer, 'Not settled.');
  assert.match(answerTo(looked).words, /Nothing goes wrong within 6 ticks/);
  const { ticks, broken } = createTries(compile(chip('never n == 20;'))).go(100);
  const lucky = learn(looked, { kind: 'tries', ticks, broken, seconds: 1, stopped: false });
  const { answer, words } = answerTo(lucky);
  assert.equal(answer, 'Yes, at tick 21.');
  assert.match(words, /no way to do it in 6 ticks, and whether it can be done in fewer than 21 is not known/);
  assert.match(words, /at random/);
  // It does not matter which of the two threads is done first.
  assert.deepEqual(follow([...open], learn(begin(it), { kind: 'tries', ticks, broken, seconds: 1, stopped: false })).verdicts, lucky.verdicts);
});

test('on the way it says for how long nothing can go wrong, and at last how much is left open', () => {
  const news = newsOf(chip('never n == 30;'));
  const safe = news.flatMap((piece) => (piece.kind === 'finding' && piece.finding.kind === 'safe' ? [piece.finding.ticks] : []));
  assert.deepEqual(safe, Array.from({ length: 30 }, (_, i) => i + 1));
  assert.deepEqual(news.flatMap((piece) => ('seconds' in piece ? [piece.seconds] : [])), Array.from({ length: news.length - 1 }, (_, i) => i + 1));
  assert.match(answerTo(follow(news.slice(0, 4))).words, /^Nothing can go wrong within 3 ticks, whatever goes in\.$/);
  assert.match(answerTo(follow(news.slice(0, 1))).words, /at the first tick/);
  const open = (body: string, claims: number[]) => answerTo(follow([
    ...[0, 1, 2].filter((claim) => !claims.includes(claim)).map((claim): News => ({ kind: 'finding', finding: { kind: 'proven', claims: [claim], ticks: 1, steps: 1, helpers: 0 }, seconds: 1 })),
    { kind: 'finding', finding: { kind: 'open', claims, ticks: 0 }, seconds: 1 }, { kind: 'done', seconds: 1 },
  ], begin(wholly(chip(body)).chip))).words;
  assert.match(open('always n < 9;', [0]), /^The claim may .* Not even the first tick/);
  assert.match(open('always n < 9;', [0]), /what does the chip keep to on the way/);
  // A chip that remembers nothing keeps to nothing on the way either.
  assert.match(answerTo({ ...begin(wholly('chip it(a: 2, b: 2) -> (z: 2) { z = a & b; always z == b & a; }').chip), done: true, verdicts: new Map([[0, { kind: 'open', ticks: 0 }]]) }).words, /take shorter numbers/);
  assert.match(open('always n < 9; always n < 8;', [0, 1]), /^The claims may/);
  assert.match(open('always n < 9; always n < 8; always n < 7;', [1]), /^1 of 3 claims may/);
});

test('while another claim is open, nothing is said about fewer ticks than were looked at', () => {
  const { chip: it } = wholly(chip('never n == 6; never a == 3;'));
  const found = follow([
    { kind: 'finding', finding: { kind: 'open', claims: [1], ticks: 0 }, seconds: 1 },
    { kind: 'finding', finding: { kind: 'broken', claim: 0, film: Array.from({ length: 7 }, () => [0n]) }, seconds: 1 },
  ], begin(it));
  assert.match(answerTo(found).words, /Whether it can be done sooner is not known/);
  assert.match(answerTo(found).words, /from the gates alone/);
});

test('nothing that was found about one chip is ever kept for the next', () => {
  const first = wholly(chip('never n == 3;'));
  const [read] = newsOf(chip('never n == 9;'));
  const next = learn(first, read);
  assert.equal(next.verdicts.size, 0);
  assert.equal(next.drawing, null);
  assert.equal(answerTo(next).answer, 'Looking.');
  assert.equal(learn(next, { kind: 'drawing', drawing: null }).drawing, 'none');
  // The same text again keeps the chip as it is, so that whoever looks at it is not disturbed.
  assert.equal(learn(first, newsOf(first.chip.text)[0]).chip, first.chip);
  const wrong = follow(newsOf('chip it( {'), first);
  assert.deepEqual([wrong.chip, wrong.refusal?.at, answerTo(wrong).answer], [first.chip, 9, 'Not a chip yet.']);
  assert.equal(answerTo(wholly('chip it( {')).answer, 'This is no chip.');
  assert.equal(answerTo(learn(first, { kind: 'forgotten' })).answer, 'Reading.');
  assert.equal(answerTo(learn(next, { kind: 'failed' })).answer, 'No answer.');
  // A text that takes long to read is not answered with what was said of the one before.
  const slow = learn(first, { kind: 'slow' });
  assert.equal(answerTo(slow).answer, 'Reading.');
  assert.equal(answerTo(learn(slow, read)).answer, 'Looking.');
  assert.equal(answerTo(follow(newsOf('chip it( {'), slow)).answer, 'Not a chip yet.');
});

test('a line that claims several things stands as badly as the worst of them', () => {
  const broken = { kind: 'broken', film: [[0n], [0n]], tooFew: 1 } as const;
  const proven = { kind: 'proven', steps: 3, together: 1 } as const;
  const open = { kind: 'open', ticks: 1 } as const;
  const looking: Inquiry = { ...begin(NO_CHIP), safe: 9 };
  const over: Inquiry = { ...looking, done: true };
  assert.deepEqual(standing([proven, open, broken], looking), ['broken', 'fails at tick 2']);
  assert.deepEqual(standing([proven, open], looking), ['open', 'holds for 1 tick, not settled beyond']);
  assert.deepEqual(standing([open, { ...open, ticks: 0 }], looking), ['open', 'too hard to settle']);
  assert.deepEqual(standing([proven, proven], over), ['proven', 'holds for ever']);
  assert.deepEqual(standing([proven, undefined], looking), ['asked', 'holds for 9 ticks, looking on']);
  assert.deepEqual(standing([undefined], begin(NO_CHIP)), ['asked', 'looking']);
  // Nobody is looking any more, for whichever of these reasons.
  const refusal = { text: '', complaint: '', at: 0, end: 0 };
  for (const ended of [over, { ...looking, stuck: 10 }, { ...looking, failed: true }, { ...looking, refusal }]) {
    assert.deepEqual(standing([undefined], ended), ['open', 'holds for 9 ticks, not looked into beyond']);
    assert.deepEqual(standing([undefined], { ...ended, safe: 0 }), ['open', 'not looked into']);
  }
});
