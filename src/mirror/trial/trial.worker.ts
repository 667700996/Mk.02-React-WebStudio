/** The test runs in a thread of its own, and every question about it is answered from there. */

import { AROUND } from '../world/standIns.ts';
import { createInquiry, type Because, type Inquiry, type Question } from './inquiry.ts';
import type { View } from './record.ts';
import { doubtsOf, type Doubt, type Part } from '../whatif/doubt.ts';
import { createUnrun, type Unrun } from '../whatif/unrun.ts';
import { createWhatIf, type Instead, type Refusal, type ViewThen, type WhatIf, type Wish } from '../whatif/whatif.ts';
import { runTrial, valueAt, type Choice, type Outcome, type Piece } from './trial.ts';

export type Ask =
  | ({ kind: 'run'; /** Where the files are. */ from: string; steps: number; /** How many moments are known already. */ before: number; /** Where to go on. */ line?: number } & Choice)
  /** Is sent to another worker than the one that holds the run, which would have to answer everything else later. */
  | ({ kind: 'whole'; from: string; steps: number; moment: number } & Choice)
  /** Where a value is from. This too goes to a worker of its own. */
  | ({ kind: 'why'; from: string; steps: number; question: Question } & Choice)
  /** What would be if a value were another one. Whatever is asked with 'then' is about the last of these. */
  | ({ kind: 'instead'; from: string; steps: number; wish: Wish; until?: number } & Choice)
  /** The next moment at which something is different, or a line runs if one is given. */
  | { kind: 'then'; moment: number; way: 1 | -1; line?: number }
  /** Which lines could come to something else without anybody noticing. */
  | ({ kind: 'doubts'; from: string; steps: number; part: Part } & Choice)
  /** Why a line did not run. `until`: how many moments are known, if the run was cut short. */
  | ({ kind: 'unrun'; from: string; steps: number; line: number; until?: number } & Choice)
  | { kind: 'look'; moment: number }
  | { kind: 'seek'; moment: number; way: 1 | -1; line?: number }
  | { kind: 'value'; line: number; from: number; to: number; moment: number };

export type Answer =
  | { kind: 'done'; outcome: Outcome; range: { from: number; to: number } | null; /** Whether anything was computed that was not known before. */ isMore: boolean; missed: number[]; longest: [line: number, letters: number][]; view: View | null }
  /** `line`: the one that was asked for. */
  | { kind: 'view'; view: View | null; line?: number }
  | { kind: 'value'; text: string | null }
  /** All of the value at a moment. */
  | { kind: 'whole'; moment: number; text: string }
  | { kind: 'why'; because: Because | null }
  /** What the events of the last answer came to. `isAll`: whether nothing more can be said about them. */
  | { kind: 'words'; asked: number; words: [id: number, text: string][]; isAll: boolean }
  | { kind: 'instead'; answer: Instead | Refusal; view: ViewThen | null }
  | { kind: 'then'; view: ViewThen | null }
  /** How many lines are going to be tried, and then each of them. */
  | { kind: 'doubts'; count: number }
  | { kind: 'doubt'; doubt: Doubt }
  | { kind: 'unrun'; line: number; unrun: Unrun | null }
  | { kind: 'share'; share: number }
  | { kind: 'failed'; words: string };

/** Typed by what is said here, as the page and its workers share one set of types. */
const say = (answer: Answer) => postMessage(answer);

const known = new Map<string, Promise<Piece>>();
let record: ReturnType<typeof runTrial>['record'] = null;
/** Is kept for the next question about the same run. */
let inquiry: Inquiry | null = null;
let whatIf: WhatIf | null = null;
let unrun: ReturnType<typeof createUnrun> | null = null;

/** All files that a test needs. Each of them says which others it wants, so they come in waves. */
async function gather(from: string, path: string, pieces: Map<string, Piece>): Promise<void> {
  if (pieces.has(path)) return;
  pieces.set(path, { text: '', needs: {} });
  let coming = known.get(path);
  if (!coming) {
    coming = fetch(`${from}/${path}`).then((response) => (response.ok ? (response.json() as Promise<Piece>) : Promise.reject(new Error(`${path} could not be fetched`))));
    known.set(path, coming);
    coming.catch(() => known.delete(path));
  }
  const piece = await coming;
  pieces.set(path, piece);
  await Promise.all(Object.values(piece.needs).map((each) => gather(from, each, pieces)));
}

addEventListener('message', async ({ data }: MessageEvent<Ask>) => {
  if (data.kind === 'look') return say({ kind: 'view', view: record?.view(data.moment) ?? null });
  if (data.kind === 'value') return say({ kind: 'value', text: record?.valueOf(data.line, data.from, data.to, data.moment) ?? null });
  if (data.kind === 'seek') {
    // After the last time that a line ran comes the first.
    const found = record?.seek(data.moment, data.way, data.line) ?? (data.line === undefined ? null : record?.seek(record.range.from - 1, 1, data.line)) ?? null;
    return say({ kind: 'view', view: found === null ? null : record!.view(found), line: data.line });
  }
  if (data.kind === 'then') {
    const next = data.line === undefined ? whatIf?.nextDifference(data.moment, data.way) : whatIf?.record?.seek(data.moment, data.way, data.line);
    return say({ kind: 'then', view: whatIf?.view(next ?? data.moment) ?? null });
  }
  try {
    const pieces = new Map<string, Piece>();
    await Promise.all([data.test, AROUND].map((each) => gather(data.from, each, pieces)));
    if (data.kind === 'whole') return say({ kind: 'whole', moment: data.moment, text: valueAt(pieces, data, data.steps, data.moment) });
    if (data.kind === 'why') {
      inquiry ??= createInquiry(pieces, data, data.steps, (share) => say({ kind: 'share', share }));
      const because = inquiry.why(data.question);
      say({ kind: 'why', because });
      if (!because) return;
      const { asked, root, through, values, places, because: decisions } = because;
      const ids = [root, ...through, ...values, ...places, ...decisions].map(({ id }) => id);
      say({ kind: 'words', asked, words: [...inquiry.wordsAtHand(ids)], isAll: false });
      return say({ kind: 'words', asked, words: [...inquiry.wordsOf(ids)], isAll: true });
    }
    if (data.kind === 'instead') {
      whatIf ??= createWhatIf(pieces, data, data.steps, data.until, (share) => say({ kind: 'share', share }));
      const answer = whatIf.ask(data.wish);
      return say({ kind: 'instead', answer, view: 'spot' in answer ? whatIf.view(answer.moment) : null });
    }
    if (data.kind === 'doubts') {
      const doubts = doubtsOf(pieces, data, data.steps, data.part);
      say({ kind: 'doubts', count: doubts.count });
      for (const doubt of doubts.each()) say({ kind: 'doubt', doubt });
      return;
    }
    if (data.kind === 'unrun') {
      unrun ??= createUnrun(pieces, data, data.steps, data.until, (share) => say({ kind: 'share', share }));
      return say({ kind: 'unrun', line: data.line, unrun: unrun(data.line) });
    }
    const { outcome, record: made } = runTrial(pieces, data, data.steps, data.before);
    // If nothing more was computed after what is known already, that is still what there is to see.
    const isMore = made !== null && made.range.to >= made.range.from;
    if (isMore || !data.before) record = isMore ? made : null;
    const next = isMore && data.line !== undefined ? made.seek(data.before - 1, 1, data.line) : null;
    const view = record && record.view(isMore ? (next ?? record.opening()) : record.range.to);
    say({ kind: 'done', outcome, range: record?.range ?? null, isMore, missed: (made ?? record)?.missed() ?? [], longest: record?.longest() ?? [], view });
  } catch (error) {
    say({ kind: 'failed', words: error instanceof Error ? error.message : String(error) });
  }
});
