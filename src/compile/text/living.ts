/**
 * # Two listings as one
 *
 * Lays the text of a program over the text of the one before, line by line. Each line knows what it is about, so a line that says
 * something else now, or stands somewhere else, is still the same line. What is gone stays at its old place, to be struck through.
 */

import type { Line } from './write.ts';

export type Row = {
  line: Line;
  /** `moved` stands among other lines than before, and may say something else as well. */
  state: 'kept' | 'new' | 'gone' | 'changed' | 'moved';
  /** What it said before, if that was something else. */
  was: string | null;
  /** The key of the line before in which its value was worked out until now, if it is a new one. */
  from: string | null;
};

/** The keys that both have, in the same order: as many as there can be. */
function inOrder(before: readonly Line[], after: readonly Line[]): Set<string> {
  const longest = Array.from({ length: before.length + 1 }, () => new Uint16Array(after.length + 1));
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) longest[i][j] = before[i].key === after[j].key ? longest[i + 1][j + 1] + 1 : Math.max(longest[i + 1][j], longest[i][j + 1]);
  }
  const kept = new Set<string>();
  for (let i = 0, j = 0; i < before.length && j < after.length;) {
    if (before[i].key === after[j].key) {
      kept.add(before[i].key);
      i += 1;
      j += 1;
    } else if (longest[i + 1][j] >= longest[i][j + 1]) i += 1;
    else j += 1;
  }
  return kept;
}

/** All lines of `after`, and between them what was there `before` and is not any more. */
export function laidOver(before: readonly Line[] | null, after: readonly Line[]): Row[] {
  if (!before) return after.map((line) => ({ line, state: 'kept', was: null, from: null }));
  const old = new Map(before.map((line) => [line.key, line]));
  const makers = new Map(before.flatMap(({ key, values }) => values.map((id) => [id, key])));
  const now = new Set(after.map(({ key }) => key));
  const kept = inOrder(before, after);
  const rows: Row[] = [];
  let i = 0;
  const passGone = (until: string | null) => {
    for (; i < before.length && before[i].key !== until; i++) if (!now.has(before[i].key)) rows.push({ line: before[i], state: 'gone', was: null, from: null });
  };
  for (const line of after) {
    if (kept.has(line.key)) {
      passGone(line.key);
      i += 1;
    }
    const was = old.get(line.key);
    const isOther = was !== undefined && was.text !== line.text;
    rows.push({
      line,
      state: !was ? 'new' : !kept.has(line.key) ? 'moved' : isOther ? 'changed' : 'kept',
      was: isOther ? was.text : null,
      from: was ? null : line.values.map((id) => makers.get(id)).find((key) => key !== undefined) ?? null,
    });
  }
  passGone(null);
  return rows;
}
