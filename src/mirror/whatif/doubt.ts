/**
 * # What a test does not see
 *
 * A test that passes says that what it checks is right. It does not say what it checks. To find out, the program is made wrong on purpose, one
 * line at a time: a number is one more each time, a yes is a no, a text has a letter too many. Then the same test runs again. If it fails, it has
 * an eye on that line. If it passes all the same, then whatever this line comes to, nobody would notice.
 *
 * Nothing is said of lines that only come to objects, since there is no smallest change to one of those, and nothing of a number that would stay
 * what it is with one added to it. Nor of a value that the program itself throws away, such as the new length of a list that got something. For most of
 * these the text says so. Whether anybody takes what a short function gives back is only seen by trying: if not, then nothing else in the run changes.
 */

import { parse } from '../language/parse.ts';
import { eachChild, type Node } from '../language/syntax.ts';
import type { Change } from '../machine/compile/guest.ts';
import type { Value } from '../machine/values.ts';
import { linesOf, type Spot } from '../trial/lines.ts';
import { drive, type Choice, type Outcome, type Piece } from '../trial/trial.ts';
import { createLooks } from './digest.ts';

/**
 * `moment`: when the value was there for the first time. `state`: how the test ends with the change. If it is still going, it was broken off, and nobody
 * knows whether it would pass. `isTaken`: whether anything else in the run is different with it. If not, then it is no wonder that nobody noticed.
 */
export type Doubt = { spot: Spot; text: string; moment: number; state: Outcome['state']; isTaken: boolean };

/** The smallest change to a value of each kind, in the words of the program. */
const NUDGES: Partial<Record<string, string>> = { number: 'it + 1', boolean: '!it', string: "it + '?'", bigint: 'it + 1n' };
/** From here on a number may be the same with one added to it. */
const LARGE = 2 ** 53;
const nudgeFor = (value: Value) => (typeof value === 'number' && !(Math.abs(value) < LARGE) ? undefined : NUDGES[typeof value]);

/** A changed program may take so many times as long, and some steps more, before it is clear that it does not come to an end. */
const LONGER = 3;
const SPARE = 1_000_000;

/** Where values stand that nobody takes, and those that a short function gives back, which may be taken or not. */
function wasted(source: string, isJsx: boolean): { never: Set<string>; perhaps: Set<string> } {
  const [never, perhaps] = [new Set<string>(), new Set<string>()];
  const add = (node: Node | null, to: Set<string>) => {
    if (!node) return;
    // What a variable gets is taken by that.
    if (node.type !== 'AssignmentExpression' && node.type !== 'UpdateExpression') to.add(`${node.at} ${node.end}`);
    if (node.type === 'LogicalExpression') add(node.right, to);
    if (node.type === 'ConditionalExpression') [node.consequent, node.alternate].forEach((each) => add(each, to));
    if (node.type === 'SequenceExpression') add(node.expressions.at(-1)!, to);
  };
  const visit = (node: Node) => {
    if (node.type === 'ExpressionStatement') add(node.expression, never);
    if (node.type === 'UnaryExpression' && node.operator === 'void') add(node.argument, never);
    if (node.type === 'ForStatement') [node.init, node.update].forEach((each) => add(each, never));
    if (node.type === 'SequenceExpression') node.expressions.slice(0, -1).forEach((each) => add(each, never));
    if (node.type === 'ArrowFunctionExpression' && node.body.type !== 'BlockStatement') add(node.body, perhaps);
    eachChild(node, visit);
  };
  visit(parse(source, isJsx).program);
  return { never, perhaps };
}

/** One number for a stretch of the text. The numbers that the machine has for them are others as soon as something is put in between. */
const placeOf = ({ at, end }: { at: number; end: number }) => at * 2 ** 24 + end;
/** One number for all that was told in a run, and one for each place, so that it can be said without any of them. */
function createSum() {
  const places = new Map<number, number>();
  const looks = createLooks();
  return {
    // A short look will do, since a change that is made every time is seen in the first things of a list.
    add: (place: number, value: Value) => void places.set(place, Math.imul((places.get(place) ?? 0) ^ looks.of(value, true), 0x01000193) + 1),
    without(place: number) {
      let all = 0;
      for (const [each, sum] of places) if (each !== place) all = (all + Math.imul(sum, (each % 65521) + 1)) | 0;
      return all;
    },
  };
}

type Seen = { at: number; end: number; place: number; moment: number; text: string | undefined };

/** If several do this at once, each of them takes its part. */
export type Part = { index: number; of: number };

/** One change for each line, if the test passes as it is and there is anything to be changed: that of the longest expression in it. */
export function doubtsOf(pieces: ReadonlyMap<string, Piece>, choice: Choice, steps: number, { index, of }: Part = { index: 0, of: 1 }) {
  const seen = new Map<number, Seen>();
  let moment = 0;
  const { state, steps: needed } = drive(pieces, choice, steps, (frame, place, value) => {
    const known = seen.get(place);
    const text = nudgeFor(value);
    if (!known) seen.set(place, { ...frame.code.file.spans[place], place, moment, text });
    // What is now a number and now a list cannot be changed in one way.
    else if (known.text !== text) known.text = undefined;
    moment += 1;
  });
  const { text: source } = pieces.get(choice.path)!;
  const { lineAt, spotOf } = linesOf(source);
  const { never, perhaps } = wasted(source, choice.path.endsWith('.tsx'));
  const byLine = new Map<number, Seen>();
  for (const each of seen.values()) {
    const line = lineAt(each.at);
    const best = byLine.get(line);
    if (each.text && !never.has(`${each.at} ${each.end}`) && !(best && best.end - best.at >= each.end - each.at)) byLine.set(line, each);
  }
  const most = Math.min(steps, needed * LONGER + SPARE);
  const again = (change?: Change) => {
    const sum = createSum();
    drive(pieces, choice, most, ({ code: { file } }, number, value) => {
      const span = file.spans[number];
      // What was put there is behind everything else in the text, and is no part of the program.
      if (file.path !== choice.path) sum.add(-span.at, value);
      else if (span.at <= source.length) sum.add(placeOf(span), value);
    }, { isEverywhere: true, change: change && { ...change, isNow: () => true } });
    return sum;
  };
  let plain: ReturnType<typeof again> | null = null;
  const chosen = state === 'passed' ? [...byLine].sort(([a], [b]) => a - b).map(([, each]) => each) : [];

  return {
    count: chosen.length,
    /** Makes one change of its part after the other, and tells what came of it. */
    *each(): Generator<Doubt> {
      for (const { at, end, place, text, moment: first } of chosen.filter((_, i) => i % of === index)) {
        const change: Change = { at, end, place, text: text! };
        const { state: after } = drive(pieces, choice, most, () => {}, { change: { ...change, isNow: () => true } });
        let isTaken = true;
        if (after === 'passed' && perhaps.has(`${at} ${end}`)) isTaken = (plain ??= again()).without(placeOf({ at, end })) !== again(change).without(placeOf({ at, end }));
        yield { spot: spotOf({ at, end }), text: text!, moment: first, state: after, isTaken };
      }
    },
  };
}
