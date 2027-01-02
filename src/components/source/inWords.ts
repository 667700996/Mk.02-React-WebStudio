/** What is said of files, lines and steps in more than one answer. */

import { many } from '@/ground/plural';

export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
export const inSteps = (steps: number) => (steps < 1e6 ? many(steps, 'step') : `${(steps / 1e6).toFixed(1)} million steps`);
/** “a, b and c”. */
export const listed = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
/** “lines 3–5, 9 and 12”. What lies close together is said at once. `lines`: in their order. */
export function inLines(lines: readonly number[]): string {
  const rows: [number, number][] = [];
  for (const line of lines) {
    const last = rows.at(-1);
    if (last && line === last[1] + 1) last[1] = line;
    else rows.push([line, line]);
  }
  return `${lines.length > 1 ? 'lines' : 'line'} ${listed(rows.map(([from, to]) => (from === to ? String(from) : `${from}–${to}`)))}`;
}
