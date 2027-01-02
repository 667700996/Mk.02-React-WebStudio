/**
 * # The answer in words
 *
 * Is it still the same? A proof is for all inputs, and a difference is one input. What could not be settled is neither, and it is said.
 */

import { listed, many } from '../ground/plural.ts';
import type { Outcome } from './graph/run.ts';
import { nodeAt, widthAt, type Graph } from './graph/graph.ts';
import { bitsOf, readAs } from './graph/operate.ts';
import { widthOf, type NumberType, type Type } from './language/syntax.ts';
import type { Kind } from './optimise.ts';
import type { Done, Inquiry, Trial } from './inquiry.ts';

/** What each kind of step is called, and what it does. */
export const STEPS: Record<Kind, { title: string; words: string }> = {
  own: { title: 'Your rule', words: 'Wherever your rule fits, it is used.' },
  known: { title: 'What is known already', words: 'Some values are the same in every run, and some ways are never taken. They go.' },
  rules: { title: 'Rules from the book', words: 'Each rule says what to look for and what to put there instead. What was worked out before is used again.' },
  unroll: { title: 'Rounds written out', words: 'It is known how often the loop goes round, and it is not often. So its rounds stand one after the other, and nothing has to count.' },
  flatten: { title: 'A choice instead of a branch', words: 'Both ways are short. So both are gone, and then one of the results is taken. That may be a little more work, but nobody has to guess the way.' },
  hoist: { title: 'Out of the loop', words: 'What comes to the same in every round is worked out once, in front of the loop.' },
  reduce: { title: 'Adding instead of multiplying', words: 'The counter goes up by the same amount in every round, and so does what it is multiplied with. So that is added up along with it.' },
  divide: { title: 'Multiplying instead of dividing', words: 'To divide by a number that is known, it is enough to multiply by another and to drop the lower bits. Which number will do for every input is proven.' },
};

/** What a rule of the optimiser did, where it was, and how often. */
export function deedsOf({ deeds }: Done): { what: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { what } of deeds) counts.set(what, (counts.get(what) ?? 0) + 1);
  return [...counts].map(([what, count]) => ({ what, count }));
}

const grouped = (number: bigint | string) => String(number).replace(/\B(?=(\d{3})+$)/g, ',');
/** A number as it is read, with a real minus. */
export const shown = (bits: bigint, type: Type): string => (type === 'bool' ? (bits ? 'true' : 'false') : String(readAs(bits, type)).replace('-', '−'));
/** A number as somebody writes it, or null if it is none or does not fit. */
export function readNumber(text: string, type: Type): bigint | null {
  const [, sign, digits] = /^\s*([-−]?)\s*(0x[\da-f]+|\d+|true|false)\s*$/i.exec(text) ?? [];
  if (!digits) return null;
  const isWord = /^[tf]/i.test(digits);
  if (isWord !== (type === 'bool')) return null;
  if (isWord) return sign ? null : digits.toLowerCase() === 'true' ? 1n : 0n;
  const value = BigInt(digits) * (sign ? -1n : 1n);
  // Written in sixteens, a number below zero may stand as its bits.
  const fits = readAs(bitsOf(value, type), type) === value || (/^0x/i.test(digits) && !sign && value < 1n << BigInt(widthOf(type)));
  return fits ? bitsOf(value, type) : null;
}
/** The same within a sentence, where nobody takes it out to use it. */
const told = (bits: bigint, type: Type) => grouped(shown(bits, type));
/** What each name was, such as `a = 1,000 and b = true`. */
const givenThat = (names: readonly (readonly [name: string, bits: bigint, type: Type])[]) => listed(names.map(([name, bits, type]) => `${name} = ${told(bits, type)}`));
export const outcomeOf = (outcome: Outcome, type: Type): string => (outcome.kind === 'gives' ? told(outcome.value, type) : outcome.kind === 'stops' ? 'a stop' : 'no end in sight');

/** All inputs there are, as a number that can be read. */
export function everyInput(graph: Graph): string {
  const width = graph.inputs.reduce((sum, id) => sum + widthAt(graph, id), 0);
  return width > 64 ? `2${[...String(width)].map((digit) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(digit)]).join('')}` : grouped(1n << BigInt(width));
}


export function answerTo({ program, refusal, slow, steps, done, failed }: Inquiry): { answer: string; words: string } {
  if (!refusal && (slow || !program)) return { answer: 'Reading.', words: 'The text is being turned into a graph.' };
  if (!program) return { answer: 'This is no function.', words: 'Below the text stands what is wrong with it. Until that is put right there is nothing to look into.' };
  if (refusal) return { answer: 'Not a function yet.', words: 'What stands here is still about the last text that was one.' };
  const { graph } = program.stage;
  const wrong = steps.findIndex(({ verdict }) => verdict?.kind === 'different');
  const verdict = steps[wrong]?.verdict;
  if (verdict?.kind === 'different') {
    const [was, is] = verdict.runs.map((run) => outcomeOf(run, graph.result));
    return { answer: 'Not any more.', words: `${graph.inputs.length ? `With ${givenThat(graph.inputs.map((id, i) => [nodeAt(graph, id).name!, verdict.inputs[i], nodeAt(graph, id).type]))} there` : 'There'} was ${was}, and now there is ${is}. ${STEPS[steps[wrong].kind].title} did that, in step ${wrong + 1}.` };
  }
  if (failed) return { answer: 'No answer.', words: 'The work broke off. That is a mistake of this page, and changing the function a little may help.' };
  const open = steps.filter((step) => step.verdict?.kind === 'open').length;
  if (!done) return { answer: 'Looking.', words: steps.length ? `${many(steps.filter((step) => step.verdict).length, 'step')} settled so far.` : 'The first step is being made.' };
  if (open) return { answer: 'Not settled.', words: `For ${many(open, 'step')} of ${steps.length} there is neither a proof nor a difference. Random inputs have shown none, and that is not enough to say yes.` };
  if (!steps.length) return { answer: 'Nothing to do.', words: 'The optimiser finds nothing here that it could do better.' };
  const inputs = graph.inputs.length ? `for all ${everyInput(graph)} inputs` : 'and there is nothing that goes in';
  return { answer: 'Yes, always.', words: `${steps.length === 1 ? 'The step is' : `All ${steps.length} steps are`} proven, ${inputs}.` };
}

/** How one step was proven, or why it was not. */
export function proofOf({ verdict }: Done): string {
  if (!verdict) return 'Being proven.';
  if (verdict.kind === 'different') return 'Another program.';
  if (verdict.kind === 'open') return 'Neither proven nor refuted.';
  if (!verdict.asked) return 'Proven. Both can be written in the same way.';
  return `Proven. A search settled ${many(verdict.asked, 'question')} in ${many(verdict.steps, 'step')}, and two checkers agree.`;
}

/** What was found about a rule for one type. */
export function rulingOf(trial: Trial, type: NumberType): { kind: 'same' | 'different' | 'open' | 'asked' | 'none'; words: string } {
  const verdict = trial.verdicts.find(([each]) => each === type)?.[1];
  if (!verdict) return { kind: 'asked', words: 'looking' };
  if (verdict.kind === 'same') return { kind: 'same', words: 'always true' };
  if (verdict.kind === 'open') return { kind: 'open', words: 'not settled' };
  if (verdict.kind === 'never') return { kind: 'none', words: 'no number meets the condition' };
  if (verdict.kind === 'unfit') return { kind: 'none', words: verdict.complaint.replace(/[.]$/, '') };
  if (!trial.names!.length) return { kind: 'different', words: 'always wrong' };
  return { kind: 'different', words: `wrong if ${givenThat(trial.names!.map(({ name, isTruth }, i) => [name, verdict.inputs[i], isTruth ? 'bool' : type]))}` };
}
