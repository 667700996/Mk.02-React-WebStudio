import type { News } from '@/decide/decide.worker';
import type { Conclusion, Counts } from '@/decide/hearing';
import type { Pace } from '@/decide/pace';

/** Where a question stands, as the page has heard of it. */
export type Hearing = {
  stage: 'thinking' | 'checking' | 'over' | 'gaveUp';
  pace: Pace;
  /** Variables and clauses, once the question has been put into them. */
  size: { variables: number; clauses: number } | null;
  counts: Counts;
  /** Milliseconds that the search alone has taken. */
  spent: number;
  /** How much of the proof has been checked, and how many milliseconds that took in the end. */
  checked: number;
  checking: number;
  conclusion: Conclusion | null;
  refused: string | null;
};

export const BEGINNING: Hearing = {
  stage: 'thinking',
  pace: 'rising',
  size: null,
  counts: { conflicts: 0, decisions: 0, propagations: 0, learned: 0 },
  spent: 0,
  checked: 0,
  checking: 0,
  conclusion: null,
  refused: null,
};

type Change = News | { kind: 'begin'; pace: Pace } | { kind: 'pace'; pace: Pace };

export function change(now: Hearing, news: Change): Hearing {
  switch (news.kind) {
    case 'begin': return { ...BEGINNING, pace: news.pace };
    case 'pace': return { ...now, pace: news.pace };
    case 'web': return { ...now, size: { variables: news.variables.length, clauses: news.clauses } };
    case 'thought': return { ...now, counts: news.counts, spent: news.spent };
    case 'checking': return { ...now, stage: 'checking', checked: news.share };
    case 'conclusion': return { ...now, stage: 'over', conclusion: news.conclusion, checking: news.checking };
    case 'gaveUp': return { ...now, stage: 'gaveUp' };
    case 'refused': return { ...now, stage: 'over', refused: news.message };
    case 'places':
    case 'printed': return now;
  }
}
