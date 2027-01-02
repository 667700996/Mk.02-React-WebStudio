/**
 * # An inquiry into a function
 *
 * All that is known of one text and of one rule: the function as it was written, what each step of the optimiser made of it, and whether
 * that is still the same. The findings come in one by one. Whatever a page shows of them, the text that they are about comes with it.
 */

import { TextError } from '../ground/text/reading.ts';
import { build } from './graph/build.ts';
import { nodeAt, type Graph } from './graph/graph.ts';
import { NUMBERS, type NumberType } from './language/syntax.ts';
import { optimise, prove, type Deed, type Kind, type Step } from './optimise.ts';
import { tidy } from './passes/tidy.ts';
import type { Sameness } from './proof/same.ts';
import type { Ref } from './proof/watch.ts';
import { toolFor } from './rules/apply.ts';
import { judge, type Ruling } from './rules/judge.ts';
import { readRule, type Name } from './rules/rule.ts';
import { TYPES } from './examples.ts';
import { createNames, type Names } from './text/names.ts';
import { createPhrases } from './text/phrase.ts';
import { writeOut, type Line } from './text/write.ts';

/** A program as a graph, which can be run, and as lines, which can be read. */
export type Stage = { graph: Graph; lines: Line[] };
export type Program = { text: string; stage: Stage };
/** `facts` are pairs of words for what is always the same whenever a loop begins a round. */
export type Done = { kind: Kind; deeds: Deed[]; stage: Stage; verdict: Sameness | null; facts: [string, string][] };
export type Refusal = { text: string; complaint: string; at: number; end: number };

export type News =
  | { kind: 'refused'; refusal: Refusal }
  | { kind: 'program'; program: Program }
  | { kind: 'step'; step: Done }
  | { kind: 'verdict'; verdict: Sameness; facts: [string, string][] }
  | { kind: 'done'; seconds: number };
/** What is told of a rule, by another thread. */
export type RuleNews =
  | { kind: 'rule refused'; refusal: Refusal }
  | { kind: 'rule'; text: string; names: Name[] }
  | { kind: 'ruled'; type: NumberType; verdict: Ruling };

/** A rule, and what has been found for each type so far. `names` is null if it cannot be read. */
export type Trial = { text: string; names: Name[] | null; refusal: Refusal | null; verdicts: [type: NumberType, verdict: Ruling][] };

export type Inquiry = {
  program: Program | null;
  /** The text that came after it, if that is no function. */
  refusal: Refusal | null;
  slow: boolean;
  steps: Done[];
  trial: Trial | null;
  seconds: number;
  /** Whether everything has been looked into, and whether it broke off. */
  done: boolean;
  failed: boolean;
};

export const NOTHING: Inquiry = { program: null, refusal: null, slow: false, steps: [], trial: null, seconds: 0, done: false, failed: false };

/** Runs something that reads a text, and says what is wrong with the text if it cannot be read. */
function reading<T>(text: string, read: () => T): T | Refusal {
  try {
    return read();
  } catch (error) {
    if (!(error instanceof TextError)) throw error;
    return { text, complaint: error.message, at: error.at, end: error.end };
  }
}
const isRefusal = (found: unknown): found is Refusal => typeof found === 'object' && found !== null && 'complaint' in found;

/** What the induction rests on, in words of both programs. What is the same by its name alone is left out. */
function factsOf({ before, after }: Step, verdict: Sameness, names: Names): [string, string][] {
  if (verdict.kind !== 'same') return [];
  const phrases = [before, after].map((graph) => createPhrases(graph, (id) => (['merge', 'input'].includes(nodeAt(graph, id).op) ? names.of(id, nodeAt(graph, id).name) : null)));
  const words = ({ side, id }: Ref) => phrases[side].phrase(id, nodeAt([before, after][side], id).type, true).text;
  const found = verdict.facts.flatMap(({ facts }) => facts.flatMap(({ one, other }) => ('id' in other ? [[words(one), words(other)] as [string, string]] : [])));
  const seen = new Set<string>();
  /** A number that is only read in another way is the same by its name. */
  const plain = (text: string) => text.replace(/\b[iu](32|64)(?=\()|[()]/g, '');
  return found.filter((pair) => {
    const key = [...pair].sort().join('=');
    return plain(pair[0]) !== plain(pair[1]) && !seen.has(key) && seen.add(key);
  }).map(([a, b]) => (a.length > b.length ? [b, a] : [a, b]));
}

/** Everything about a text. `rule` is a rule of the visitor that is used before all others, whether it is right or not. */
export function* inquire(text: string, rule: string | null, clock: () => number): Generator<News> {
  const began = clock();
  const first = reading(text, () => tidy(build(text)));
  if (isRefusal(first)) return yield { kind: 'refused', refusal: first };
  const names = createNames();
  const stageOf = (graph: Graph): Stage => ({ graph, lines: writeOut(graph, names) });
  yield { kind: 'program', program: { text, stage: stageOf(first) } };
  const own = rule ? reading(rule, () => toolFor(readRule(rule), NUMBERS)) : null;
  for (const step of optimise(first, own && !isRefusal(own) ? [own] : [])) {
    yield { kind: 'step', step: { kind: step.kind, deeds: step.deeds, stage: stageOf(step.after), verdict: null, facts: [] } };
    const verdict = prove(step);
    yield { kind: 'verdict', verdict, facts: step.kind === 'unroll' ? [] : factsOf(step, verdict, names) };
  }
  yield { kind: 'done', seconds: (clock() - began) / 1000 };
}

/** Everything about a rule, type by type. */
export function* tryRule(text: string): Generator<RuleNews> {
  const rule = reading(text, () => readRule(text));
  if (isRefusal(rule)) return yield { kind: 'rule refused', refusal: rule };
  yield { kind: 'rule', text, names: rule.names };
  for (const type of TYPES) yield { kind: 'ruled', type, verdict: judge(rule, type) };
}

export function learn(inquiry: Inquiry, news: News | RuleNews | { kind: 'known'; inquiry: Inquiry } | { kind: 'slow' | 'failed' | 'no rule' }): Inquiry {
  switch (news.kind) {
    case 'known': return { ...news.inquiry, trial: inquiry.trial };
    case 'slow': return { ...inquiry, slow: true, refusal: null };
    case 'refused': return { ...inquiry, slow: false, refusal: news.refusal };
    case 'program': return { ...NOTHING, program: news.program, trial: inquiry.trial };
    case 'step': return { ...inquiry, steps: [...inquiry.steps, news.step] };
    case 'verdict': return { ...inquiry, steps: inquiry.steps.with(-1, { ...inquiry.steps.at(-1)!, verdict: news.verdict, facts: news.facts }) };
    case 'done': return { ...inquiry, seconds: news.seconds, done: true };
    case 'failed': return { ...inquiry, slow: false, failed: true, done: true };
    case 'no rule': return { ...inquiry, trial: null };
    case 'rule refused': return { ...inquiry, trial: { text: news.refusal.text, names: null, refusal: news.refusal, verdicts: [] } };
    case 'rule': return { ...inquiry, trial: { text: news.text, names: news.names, refusal: null, verdicts: [] } };
    case 'ruled': return inquiry.trial ? { ...inquiry, trial: { ...inquiry.trial, verdicts: [...inquiry.trial.verdicts, [news.type, news.verdict]] } } : inquiry;
  }
}

/** All that there is to find, at once. */
export function lookInto(text: string, rule: string | null = null): Inquiry {
  let inquiry = NOTHING;
  if (rule) for (const news of tryRule(rule)) inquiry = learn(inquiry, news);
  for (const news of inquire(text, rule, () => 0)) inquiry = learn(inquiry, news);
  return inquiry;
}
