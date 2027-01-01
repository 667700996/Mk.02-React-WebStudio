/**
 * # What has changed
 *
 * A picture of a hundred thousand things changes in a few places at a time. Sending all of it again would be waste, and sending each
 * change by itself would cost a call each. So changes are remembered by rows, and rows that stand close together leave in one call, with
 * the few unchanged ones between them.
 */

export type Dirty = {
  mark(first: number, count: number): void;
  /** Names every run of rows that must be sent, in order, and forgets them. */
  drain(visit: (row: number, rows: number) => void): void;
};

/** Things lie in rows of `width`. Two changed rows with at most `bridge` unchanged ones between them leave together. */
export function createDirty(length: number, width: number, bridge = 4): Dirty {
  const rows = Math.ceil(length / width);
  const changed = new Uint8Array(rows);
  let low = rows;
  let high = -1;
  return {
    mark(first, count) {
      const from = Math.max(0, first);
      const to = Math.min(length, first + count);
      if (!(from < to)) return;
      const top = Math.floor(from / width);
      const bottom = Math.floor((to - 1) / width);
      changed.fill(1, top, bottom + 1);
      low = Math.min(low, top);
      high = Math.max(high, bottom);
    },
    drain(visit) {
      for (let row = low; row <= high;) {
        let end = row + 1;
        for (let next = end; next <= high && next - end <= bridge; next++) if (changed[next]) end = next + 1;
        visit(row, end - row);
        for (row = end; row <= high && !changed[row];) row += 1;
      }
      if (high >= 0) changed.fill(0, low, high + 1);
      low = rows;
      high = -1;
    },
  };
}
