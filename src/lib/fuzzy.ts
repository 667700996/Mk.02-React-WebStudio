export type FuzzyMatch = { score: number; indices: number[] };

const isBoundary = (text: string, index: number) => index === 0 || /[\s\-/·—_.]/.test(text[index - 1]);

/**
 * Subsequence matcher tuned for short command labels.
 * Rewards matches at word starts and consecutive runs; returns matched indices for highlighting.
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 0, indices: [] };

  const t = text.toLowerCase();
  const direct = t.indexOf(q);
  if (direct !== -1) {
    const indices = Array.from({ length: q.length }, (_, i) => direct + i);
    return { score: 100 + (isBoundary(text, direct) ? 50 : 0) - direct, indices };
  }

  const indices: number[] = [];
  let score = 0;
  let cursor = 0;

  for (const char of q) {
    if (char === ' ') continue;
    const found = t.indexOf(char, cursor);
    if (found === -1) return null;

    const previous = indices[indices.length - 1];
    score += 1;
    if (isBoundary(text, found)) score += 8;
    if (previous !== undefined && found === previous + 1) score += 5;
    score -= Math.min(found - cursor, 6) * 0.5;

    indices.push(found);
    cursor = found + 1;
  }

  return { score, indices };
}
