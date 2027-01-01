/**
 * # The answer in words
 *
 * Can it fail? What the page says to that has to be as true as the proof behind it. A film found by chance need not be the shortest, a
 * claim that was left open is not known to hold, and a claim about a chip that nothing may go into says nothing at all.
 */

import { many } from '../ground/plural.ts';
import { NO_CHIP, type Inquiry, type Verdict } from './inquiry.ts';

export type Answer = { answer: string; words: string };

export function answerTo(inquiry: Inquiry): Answer {
  const { chip, refusal, slow, verdicts, safe, stuck, done, failed } = inquiry;
  if (!refusal && (slow || chip === NO_CHIP)) return { answer: 'Reading.', words: 'The text is being turned into gates.' };
  if (chip === NO_CHIP) return { answer: 'This is no chip.', words: 'Below the text stands what is wrong with it. Until that is put right there is nothing to look into.' };
  if (refusal) return { answer: 'Not a chip yet.', words: 'What stands here is still about the last text that was one.' };
  const claims = chip.circuit.claims.filter(({ mode }) => mode === 'always').length;
  const assumes = claims < chip.circuit.claims.length;
  if (!claims) return { answer: 'It claims nothing.', words: 'Write “always” or “never” and a condition into the chip, and the page looks for a way to break it.' };
  const all = [...verdicts.values()];
  const broken = all.filter((verdict) => verdict.kind === 'broken');
  if (broken.length) return failing(broken, all);
  if (failed) return { answer: 'No answer.', words: 'The search broke off. That is a mistake of this page, and changing the chip a little may help.' };
  if (stuck === 1) return { answer: 'It cannot begin.', words: 'Nothing can go in that keeps to what is assumed. About such a chip every claim is true, and none says anything.' };
  if (stuck) {
    const before = untilWhen(all) < stuck - 1 ? 'a claim may fail, as this page could not settle it' : 'no claim fails';
    return { answer: `It ends at tick ${stuck}.`, words: `From then on nothing can go in that keeps to what is assumed. In the ${many(stuck - 1, 'tick')} before, ${before}.` };
  }
  const whatever = assumes ? 'whatever goes in, as long as it keeps to what is assumed' : 'whatever goes in';
  if (!done) return { answer: 'Looking.', words: safe ? `Nothing can go wrong within ${many(safe, 'tick')}, ${whatever}.` : 'The first question is whether anything can go wrong at the first tick.' };
  const open = all.filter((verdict) => verdict.kind === 'open');
  if (open.length) {
    const which = claims === 1 ? 'The claim may' : open.length === claims ? 'The claims may' : `${open.length} of ${claims} claims may`;
    return { answer: 'Not settled.', words: `${which} hold for ever or not. ${sure(Math.min(...open.map(({ ticks }) => ticks)))} ${chip.circuit.registers.length ? 'It may help to claim more: what does the chip keep to on the way?' : 'It may help to take shorter numbers, for every bit more can double the work.'}` };
  }
  // One proof can be for several claims, and is told to each of them.
  const steps = all.reduce((sum, verdict) => sum + (verdict.kind === 'proven' ? verdict.steps / verdict.together : 0), 0);
  return { answer: 'No, never.', words: `${claims === 1 ? 'The claim holds' : claims === 2 ? 'Both claims hold' : `All ${claims} claims hold`} for ever, ${whatever}. The proof has ${many(Math.round(steps), 'step')}, and two other programs have followed each of them.` };
}

/** For how many ticks from the start it is known that no claim at all is broken. */
const untilWhen = (all: Verdict[]) => Math.min(...all.map((verdict) => (verdict.kind === 'broken' ? verdict.tooFew : verdict.kind === 'open' ? verdict.ticks : Infinity)));
const sure = (ticks: number) => (ticks ? `Nothing goes wrong within ${many(ticks, 'tick')}.` : 'Not even the first tick could be settled.');

function failing(broken: Extract<Verdict, { kind: 'broken' }>[], all: Verdict[]): Answer {
  const first = Math.min(...broken.map(({ film }) => film.length));
  const byChance = broken.every(({ film, tooFew }) => film.length > first || tooFew < first - 1);
  const tooFew = untilWhen(all);
  const sooner = first === 1 ? 'It can happen at once.'
    : tooFew >= first - 1 ? `There is no way to do it in ${many(first - 1, 'tick')}.`
    : tooFew ? `There is no way to do it in ${many(tooFew, 'tick')}, and whether it can be done in fewer than ${first} is not known.`
    : 'Whether it can be done sooner is not known.';
  return { answer: `Yes, at tick ${first}.`, words: `This is how. ${sooner} ${byChance ? 'It was found by trying at random, where the search had given up.' : 'The page worked it out from the gates alone.'}` };
}

/** What became of a line of the text, which can claim something several times: the worst of all that it claims. */
export function standing(verdicts: (Verdict | undefined)[], { safe, stuck, done, failed, refusal }: Inquiry): [kind: string, words: string] {
  const films = verdicts.flatMap((verdict) => (verdict?.kind === 'broken' ? [verdict.film.length] : []));
  if (films.length) return ['broken', `fails at tick ${Math.min(...films)}`];
  const open = verdicts.flatMap((verdict) => (verdict?.kind === 'open' ? [verdict.ticks] : []));
  const least = Math.min(...open);
  if (open.length) return ['open', least ? `holds for ${many(least, 'tick')}, not settled beyond` : 'too hard to settle'];
  if (verdicts.every(Boolean)) return ['proven', 'holds for ever'];
  const over = stuck !== null || done || failed || refusal !== null;
  if (over) return ['open', safe ? `holds for ${many(safe, 'tick')}, not looked into beyond` : 'not looked into'];
  return ['asked', safe ? `holds for ${many(safe, 'tick')}, looking on` : 'looking'];
}
