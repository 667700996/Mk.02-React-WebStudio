/**
 * # A second look
 *
 * Takes what was said of a place together with the evidence, and works it out once more with whole numbers. It is not told how anything
 * was found. The boxes must lie side by side and fill the place, each of them must leave no room for doubt, and a point must be one that
 * counts.
 */

import { PARTS, type Machine } from './machine.ts';
import { ALL, always, crossing, createSettler, never, NOTHING, PART, type Block, type Box } from './settle.ts';

/** Whether boxes fill a square without a gap and without lying on each other. */
export function fills(boxes: readonly Box[], [left, top, right, bottom]: Box): boolean {
  const area = ([l, t, r, b]: Box) => (r - l) * (b - t);
  if (boxes.some(([l, t, r, b]) => l < left || t < top || r > right || b > bottom || r <= l || b <= t)) return false;
  // In rows by their left edge only near ones can touch, and boxes that do not touch and have the whole area leave no gap.
  const sorted = [...boxes].sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length && sorted[j][0] < sorted[i][2]; j++) if (sorted[j][1] < sorted[i][3] && sorted[i][1] < sorted[j][3]) return false;
  }
  return boxes.reduce((sum, box) => sum + area(box), 0) === area([left, top, right, bottom]);
}

export function createChecker(machine: Machine) {
  const { question } = machine.tape;
  const { signsIn, signsAt, goesRound } = createSettler(machine);
  return ({ x, y, size, verdict, evidence }: Block): boolean => {
    const place = [x * PARTS, y * PARTS, (x + size) * PARTS, (y + size) * PARTS] as const;
    const inside = ([u, v]: readonly [number, number], [left, top, right, bottom]: Box = place) => u >= left && u <= right && v >= top && v <= bottom;
    const isWithin = ([left, top, right, bottom]: Box) => inside([left, top]) && inside([right, bottom]);
    switch (evidence.kind) {
      case 'boxes': {
        const must = verdict === NOTHING ? never : verdict === ALL ? always : null;
        return must !== null && fills(evidence.boxes, place) && evidence.boxes.every((box) => must(question, signsIn(box)));
      }
      case 'point': return verdict === PART && inside(evidence.point) && always(question, signsAt(evidence.point));
      case 'around': return verdict === PART && isWithin(evidence.box) && goesRound(evidence.box);
      case 'between': {
        const { box, points: [one, other] } = evidence;
        return verdict === PART && isWithin(box) && inside(one, box) && inside(other, box) && crossing(question, signsIn(box), signsAt(one), signsAt(other)) >= 0;
      }
      case 'open': return false;
    }
  };
}
