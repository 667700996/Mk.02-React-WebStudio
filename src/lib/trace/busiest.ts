/** How much a colour has to change from one pixel to the next for something to be seen there. */
const SEEN = 0.06;
/** What a place at the rim counts for, if one in the middle counts for 1. */
const RIM = 0.4;

/**
 * Where on a picture most is to be seen: of all fields of so many pixels the one with the most changes in it, and in that field the
 * change nearest to its middle. Columns before `from` do not count. Places are from 0 to 1, y up as the colours are. Null if nothing
 * changes anywhere.
 */
export function busiest(colours: ArrayLike<number>, width: number, height: number, from: number, field: number): { x: number; y: number } | null {
  const shown = (i: number) => Math.min(1, Math.max(0, colours[i]));
  const leap = (i: number, j: number) => Math.max(...[0, 1, 2].map((k) => Math.abs(shown(i * 4 + k) - shown(j * 4 + k))));
  const fields = new Map<string, { column: number; row: number; changes: [x: number, y: number][] }>();
  for (let y = 0; y < height - 1; y++) {
    for (let x = from; x < width - 1; x++) {
      const i = y * width + x;
      if (Math.max(leap(i, i + 1), leap(i, i + width)) <= SEEN) continue;
      const [column, row] = [Math.floor((x - from) / field), Math.floor(y / field)];
      const key = `${column} ${row}`;
      if (!fields.has(key)) fields.set(key, { column, row, changes: [] });
      fields.get(key)!.changes.push([x, y]);
    }
  }
  let most = 0;
  let best: { x: number; y: number } | null = null;
  for (const { column, row, changes } of fields.values()) {
    const middle = [from + (column + 0.5) * field, (row + 0.5) * field];
    const far = Math.min(1, Math.hypot(middle[0] / width - 0.5, middle[1] / height - 0.5) * 2);
    // Where everything changes there is only noise.
    const share = changes.length / field ** 2;
    const worth = share * (1 - share) * (1 - (1 - RIM) * far);
    if (worth <= most) continue;
    most = worth;
    const away = ([x, y]: [number, number]) => Math.hypot(x - middle[0], y - middle[1]);
    const [x, y] = changes.reduce((near, each) => (away(each) < away(near) ? each : near));
    best = { x: (x + 1) / width, y: (y + 1) / height };
  }
  return best;
}
