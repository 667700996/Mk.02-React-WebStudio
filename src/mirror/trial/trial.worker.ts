/** The test runs in a thread of its own, and every question about it is answered from there. */

import { AROUND } from '../world/standIns.ts';
import type { View } from './record.ts';
import { runTrial, type Choice, type Outcome, type Piece } from './trial.ts';

export type Ask =
  | ({ kind: 'run'; /** Where the files are. */ from: string; steps: number; /** How many moments are known already. */ before: number } & Choice)
  | { kind: 'look'; moment: number }
  | { kind: 'seek'; moment: number; way: 1 | -1; line?: number }
  | { kind: 'value'; line: number; from: number; to: number; moment: number };

export type Answer =
  | { kind: 'done'; outcome: Outcome; range: { from: number; to: number } | null; missed: number[]; view: View | null }
  | { kind: 'view'; view: View | null }
  | { kind: 'value'; text: string | null }
  | { kind: 'failed'; words: string };

/** Typed by what is said here, as the page and its workers share one set of types. */
const say = (answer: Answer) => postMessage(answer);

const known = new Map<string, Promise<Piece>>();
let record: ReturnType<typeof runTrial>['record'] = null;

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
    const found = record?.seek(data.moment, data.way, data.line) ?? null;
    return say({ kind: 'view', view: found === null ? null : record!.view(found) });
  }
  try {
    const pieces = new Map<string, Piece>();
    await Promise.all([data.test, AROUND].map((each) => gather(data.from, each, pieces)));
    const { outcome, record: made } = runTrial(pieces, data, data.steps, data.before);
    record = made;
    const { from, to } = made?.range ?? { from: 0, to: -1 };
    say({ kind: 'done', outcome, range: to < from ? null : { from, to }, missed: made?.missed() ?? [], view: made?.view(made.opening()) ?? null });
  } catch (error) {
    say({ kind: 'failed', words: error instanceof Error ? error.message : String(error) });
  }
});
