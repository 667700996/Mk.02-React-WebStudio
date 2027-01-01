/**
 * # How far it is
 *
 * Adds up what all threads tell of one picture, and puts it into words. A picture counts as proven only when no pixel was left open, and
 * the second look is counted by itself, for it goes on when the picture is long there.
 */

import { many } from '../ground/plural.ts';
import type { Account } from './plot/account.ts';
import type { Frame } from './plot/machine.ts';
import type { News } from './session.ts';

export type Progress = {
  turn: number;
  pixels: number;
  threads: number;
  /** Pixels by what is known of them: nothing there, something, all of it, or not settled. */
  counts: readonly [nothing: number, part: number, all: number, open: number];
  /** Threads that have drawn their share, and the time of the one that took longest. */
  drawn: number;
  milliseconds: number;
  /** Proofs to go through again, gone through, and refused. */
  proofs: number;
  checked: number;
  refused: number;
  compared: { extra: number; missed: number } | null;
  account: Account | null;
  failed: boolean;
};

export const begin = (turn: number, { width, height }: Frame, threads: number): Progress =>
  ({ turn, pixels: width * height, threads, counts: [0, 0, 0, 0], drawn: 0, milliseconds: 0, proofs: 0, checked: 0, refused: 0, compared: null, account: null, failed: false });

export type Step = News | { kind: 'begun'; progress: Progress } | { kind: 'sized'; turn: number; counts: Progress['counts'] } | { kind: 'failed' };

export function learn(before: Progress, step: Step): Progress {
  if (step.kind === 'begun') return step.progress;
  if (step.kind === 'failed') return { ...before, failed: true };
  if (step.turn !== before.turn) return before;
  switch (step.kind) {
    case 'sized': return { ...before, counts: step.counts };
    case 'drawn': return { ...before, drawn: before.drawn + 1, proofs: before.proofs + step.proofs, milliseconds: Math.max(before.milliseconds, step.milliseconds) };
    case 'checked': return { ...before, checked: before.checked + step.count, refused: before.refused + step.refused };
    case 'compared': return { ...before, compared: { extra: step.extra, missed: step.missed } };
    case 'account': return { ...before, account: step.account };
    // The rest is for the picture alone.
    default: return before;
  }
}

export const settledIn = ({ counts }: Progress) => counts[0] + counts[1] + counts[2];
export const isDrawn = ({ drawn, threads }: Progress) => drawn === threads;

/** Whether the picture is right, in a sentence, and what is on it. */
export function answerTo(progress: Progress): { answer: string; words: string } {
  const { pixels, counts: [nothing, part, all, open], refused, compared, failed } = progress;
  if (failed) return { answer: 'It broke off.', words: 'That is a mistake of this page. What is drawn so far is proven all the same.' };
  if (refused) return { answer: 'Not to be trusted.', words: `The second look refused ${many(refused, 'proof')} of the first. That is a mistake of this page.` };
  if (!pixels) return { answer: 'No picture yet.', words: 'It begins with a formula that can be read.' };
  if (!isDrawn(progress)) return { answer: 'Proving.', words: `${Math.floor((100 * settledIn(progress)) / pixels)} per cent of the pixels are settled.` };
  const there = part && all ? `${many(all, 'pixel')} are true throughout, and in ${part.toLocaleString('en-US')} more there is a point.`
    : part ? `There is a point in ${many(part, 'pixel')}, and none in the other ${nothing.toLocaleString('en-US')}.`
    : all ? (nothing ? `${many(all, 'pixel')} are true throughout, and ${nothing.toLocaleString('en-US')} nowhere.` : 'Every pixel of this window is true throughout.')
    : open ? `In ${many(nothing, 'pixel')} there is nothing.` : 'There is nothing here, not a single point.';
  const usual = !compared ? '' : compared.extra || compared.missed
    ? ` The usual way ${[compared.extra && `draws ${many(compared.extra, 'pixel')} where nothing is`, compared.missed && `leaves out ${many(compared.missed, 'pixel')} that belong there`].filter(Boolean).join(', and ')}.`
    : ' Here the usual way comes to the same picture.';
  // Where much is open it is not a few pixels that are missing, and the headline says so.
  const settled = (100 * (pixels - open)) / pixels;
  if (open) return { answer: open === pixels ? 'Nothing is settled.' : settled > 90 ? `All but ${many(open, 'pixel')}.` : `Only ${settled < 1 ? 'a few pixels are' : `${Math.floor(settled)}% is`} settled.`, words: `${there} ${open === 1 ? 'One' : 'The others'} could not be settled in this way, and the page says so.` };
  return { answer: 'Every pixel is proven.', words: there + usual };
}
