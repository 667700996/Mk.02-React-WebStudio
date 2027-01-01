/**
 * # An inquiry into a chip
 *
 * All that is known of one text, from the moment it is read: whether it is a chip at all, its gates, and what became of each claim. The
 * findings come in one by one, and none is ever kept without the chip that it is about. So a page that shows an inquiry cannot show the
 * answer to an earlier question.
 */

import { compile } from './language/build.ts';
import { CircuitError } from './language/syntax.ts';
import { CONSTANT, type Circuit } from './logic/circuit.ts';
import type { Drawing } from './logic/drawing.ts';
import type { Film } from './logic/simulate.ts';
import { settle, type Finding } from './prove/claims.ts';
import { openingOf } from './prove/opening.ts';

/** Ticks of a run that nobody asked for. */
const USUAL = 12;

/** A text that is a chip, and a run of it to begin with. */
export type Chip = { text: string; circuit: Circuit; film: Film };
export type Refusal = { text: string; complaint: string; at: number; end: number };

/** What the search tells. Seconds count from when the text was handed over. */
export type News =
  | { kind: 'refused'; refusal: Refusal }
  | { kind: 'chip'; chip: Chip }
  | { kind: 'finding'; finding: Finding; seconds: number }
  | { kind: 'done'; seconds: number };
/** What the other thread tells: where the gates stand, and how far it has come by trying at random. */
export type SideNews =
  | { kind: 'drawing'; drawing: Drawing | null }
  | { kind: 'tries'; ticks: number; seconds: number; /** What went in when a claim broke, which ends it. */ broken: { claim: number; film: Film } | null; stopped: boolean };
export type Tries = Extract<SideNews, { kind: 'tries' }>;

export type Verdict =
  | { kind: 'broken'; film: Film; /** So many ticks are known to be too few. What is found by chance may not be the shortest. */ tooFew: number }
  | { kind: 'proven'; steps: number; /** How many claims the proof is for. */ together: number }
  | { kind: 'open'; ticks: number };

export type Inquiry = {
  chip: Chip;
  /** The text that came after it, if that is no chip. */
  refusal: Refusal | null;
  /** The next text takes long to read. */
  slow: boolean;
  /** Null as long as it is being worked out, and `none` if there are too many gates. */
  drawing: Drawing | 'none' | null;
  verdicts: ReadonlyMap<number, Verdict>;
  /** No claim breaks within so many ticks. */
  safe: number;
  /** The tick at which nothing can go in that keeps to what is assumed. */
  stuck: number | null;
  tries: Tries | null;
  seconds: number;
  /** Whether the search is over, and whether that is because it broke off. */
  done: boolean;
  failed: boolean;
};

export const begin = (chip: Chip): Inquiry => ({ chip, refusal: null, slow: false, drawing: null, verdicts: new Map(), safe: 0, stuck: null, tries: null, seconds: 0, done: false, failed: false });
const column = () => new Int32Array(1);
export const NO_CHIP: Chip = { text: '', film: [[]], circuit: { nodes: { count: 1, kind: Uint8Array.of(CONSTANT), a: column(), b: column(), c: column(), site: Int32Array.of(-1) }, inputs: [], outputs: [], wires: [], registers: [], claims: [], sites: [] } };

export function readChip(text: string): Chip | Refusal {
  try {
    const circuit = compile(text);
    return { text, circuit, film: openingOf(circuit, USUAL) };
  } catch (error) {
    if (!(error instanceof CircuitError)) throw error;
    return { text, complaint: error.message, at: error.at, end: error.end };
  }
}

export function* inquire(text: string, clock: () => number): Generator<News> {
  const began = clock();
  const seconds = () => (clock() - began) / 1000;
  const read = readChip(text);
  if ('complaint' in read) return yield { kind: 'refused', refusal: read };
  yield { kind: 'chip', chip: read };
  for (const finding of settle(read.circuit)) yield { kind: 'finding', finding, seconds: seconds() };
  yield { kind: 'done', seconds: seconds() };
}

export function learn(inquiry: Inquiry, news: News | SideNews | { kind: 'forgotten' | 'slow' | 'failed' }): Inquiry {
  switch (news.kind) {
    case 'forgotten': return begin(NO_CHIP);
    case 'slow': return { ...inquiry, slow: true, refusal: null };
    case 'refused': return { ...inquiry, slow: false, refusal: news.refusal };
    // The same text again is the same chip, and whoever looks at it is not disturbed.
    case 'chip': return begin(news.chip.text === inquiry.chip.text ? inquiry.chip : news.chip);
    case 'drawing': return { ...inquiry, drawing: news.drawing ?? 'none' };
    case 'failed': return { ...inquiry, slow: false, failed: true, done: true };
    case 'done': return withLuck({ ...inquiry, seconds: news.seconds, done: true });
    case 'tries': return withLuck({ ...inquiry, tries: news });
    case 'finding': return { ...found(inquiry, news.finding), seconds: news.seconds };
  }
}

function found(inquiry: Inquiry, finding: Finding): Inquiry {
  switch (finding.kind) {
    case 'safe': return { ...inquiry, safe: finding.ticks };
    case 'stuck': return { ...inquiry, stuck: finding.tick };
    case 'broken': return { ...inquiry, verdicts: new Map(inquiry.verdicts).set(finding.claim, { kind: 'broken', film: finding.film, tooFew: finding.film.length - 1 }) };
    case 'proven':
    case 'open': {
      const verdict: Verdict = finding.kind === 'open' ? { kind: 'open', ticks: finding.ticks } : { kind: 'proven', steps: finding.steps, together: finding.claims.length };
      return { ...inquiry, verdicts: new Map([...inquiry.verdicts, ...finding.claims.map((claim) => [claim, verdict] as const)]) };
    }
  }
}

/** What the search had to leave open may have been broken by chance. */
function withLuck(inquiry: Inquiry): Inquiry {
  const broken = inquiry.tries?.broken;
  const before = broken && inquiry.verdicts.get(broken.claim);
  if (!inquiry.done || before?.kind !== 'open') return inquiry;
  return { ...inquiry, verdicts: new Map(inquiry.verdicts).set(broken!.claim, { kind: 'broken', film: broken!.film, tooFew: before.ticks }) };
}
