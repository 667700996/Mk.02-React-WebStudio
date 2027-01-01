import type { Hearing } from '@/components/decide/hearingState';
import type { Ask } from '@/decide/asks';
import { many } from '../../ground/plural.ts';

export const spell = (value: number) => value.toLocaleString('en-US');

/** Whether the answer or the proof has passed its test. */
export const believed = ({ conclusion }: Hearing) => (conclusion?.verdict === 'possible' ? conclusion.holds : conclusion?.proven);

/** What the verdict means in the terms of the question. */
export function meaningOf(ask: Ask, verdict: 'possible' | 'impossible'): string {
  const no = verdict === 'impossible';
  switch (ask.kind) {
    case 'factors': return no ? `${spell(ask.n)} is a prime number.` : 'The two factors are under the web.';
    case 'party': return no ? `Among ${ask.people} people there are always ${ask.friends} who all know each other or ${ask.strangers} who are all strangers.` : `${ask.people} people can avoid both.`;
    case 'spaced': return no ? `However 1 to ${ask.n} are coloured, some ${ask.length} at equal distances share a colour.` : `Under the web is one way to colour 1 to ${ask.n}.`;
    case 'schur': return no ? `With ${ask.colours} colours, a sum of one colour cannot be avoided up to ${ask.n}.` : `Under the web is one way to colour 1 to ${ask.n}.`;
    case 'pythagoras': return `Under the web is one way to colour 1 to ${spell(ask.n)}. At 7,825 there is none any more: that proof, found in 2016, filled 200 terabytes.`;
    case 'dominoes': return no ? 'However the dominoes lie, some square stays bare.' : 'Under the web is one way to cover the board.';
    case 'sum': return `For numbers of ${many(ask.width, 'bit')} the two circuits ${no ? 'always agree' : 'can differ'}.`;
    case 'text': return no ? 'These clauses contradict each other.' : 'These clauses can all be true at once.';
  }
}

export function verdictOf({ stage, conclusion, refused }: Hearing): string {
  if (refused) return 'No answer.';
  if (stage === 'gaveUp') return 'Not settled.';
  if (stage === 'checking') return 'Checking the proof.';
  if (!conclusion) return 'Thinking.';
  if (conclusion.verdict === 'possible') return conclusion.holds ? 'Yes.' : 'The answer does not fit.';
  return conclusion.proven ? 'No. Impossible.' : 'The proof does not hold.';
}

export function reasonOf({ stage, conclusion, counts, checked, refused }: Hearing): string {
  if (refused) return `${refused.replace(/\.$/, '')}.`;
  if (stage === 'gaveUp') return `After ${many(counts.conflicts, 'contradiction')} there is neither an answer nor a proof, and the memory of a browser has its limits. Smaller numbers may do.`;
  if (stage === 'checking') return `The search says that it cannot be. Another program goes through its reasons: ${Math.round(100 * checked)}%.`;
  if (!conclusion) return 'The search assumes something, follows it to the end, and learns a new rule from every contradiction.';
  if (conclusion.verdict === 'possible') return conclusion.holds ? 'The answer was put back into the question, by code that knows nothing of the search, and it fits.' : 'The search found something that the question itself rejects. That is a mistake of this page.';
  return conclusion.proven
    ? 'There is a proof, and two other programs have followed it step by step. What stands out in the picture is what its steps lean on most.'
    : 'The search says that it cannot be, but its proof was refused. That is a mistake of this page.';
}
