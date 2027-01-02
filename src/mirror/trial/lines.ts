/** Where the lines of a text begin, and what part of it stands in which. */

import type { Span } from '../language/syntax.ts';

/** A part of a text as far as it stands in the line where it begins: from which letter to which, and its words. */
export type Spot = { line: number; from: number; to: number; code: string };

export function linesOf(source: string) {
  const starts = [0];
  for (let at = source.indexOf('\n'); at >= 0; at = source.indexOf('\n', at + 1)) starts.push(at + 1);

  const lineAt = (at: number) => {
    let [low, high] = [0, starts.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (starts[middle] <= at) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };
  return {
    lineAt,
    /** Where a line begins. Nothing for one after the last. */
    startOf: (line: number): number | undefined => starts[line - 1],
    spotOf({ at, end }: Span): Spot {
      const line = lineAt(at);
      const start = starts[line - 1];
      const code = source.slice(at, Math.min(end, starts[line] ?? end)).trimEnd();
      // A bracket that is closed further down says nothing by itself, but what stands before it does.
      return { line, from: at - start, to: at - start + code.length, code: /^[([{]$/.test(code) ? source.slice(start, at + code.length).trim() : code };
    },
  };
}
export type Lines = ReturnType<typeof linesOf>;
