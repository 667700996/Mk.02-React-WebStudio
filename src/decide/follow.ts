/**
 * # Following a search
 *
 * A search in full flight goes through millions of steps a second, and no screen shows them. This reader goes through its record and
 * keeps what an eye can take in: the last chain of thought that ran into a contradiction, the lesson drawn from it, and how often each
 * variable has been part of a lesson.
 */

import { CHOSEN, LEARNED, RETURNED } from './hearing.ts';

export type Glimpse = {
  /** What was held to be true when the last contradiction came up, in order: twice a literal, plus one if it was chosen freely. */
  trail: Int32Array<ArrayBuffer>;
  /** From here on the chain is another one than at the last glimpse. */
  fresh: number;
  lesson: Int32Array<ArrayBuffer>;
  /** For each variable, the lessons since the last glimpse that it was part of. */
  heat: Float32Array<ArrayBuffer>;
};

export function createFollower(variables: number) {
  const trail = new Int32Array(variables);
  /** Where on the trail each free choice stands. */
  const choices: number[] = [];
  let size = 0;
  let glimpse: Glimpse = { trail: new Int32Array(0), fresh: 0, lesson: new Int32Array(0), heat: new Float32Array(0) };

  return function follow(record: Int32Array): Glimpse {
    const heat = new Float32Array(variables);
    let kept = size;
    let clash = 0;
    let lesson: Int32Array<ArrayBuffer> | null = null;
    let last = glimpse.trail;
    for (let i = 0; i < record.length; i++) {
      const value = record[i] >> 2;
      const kind = record[i] & 3;
      if (kind === LEARNED) {
        for (let k = 1; k <= value; k++) heat[record[i + k] >> 1] += 1;
        // Only the last one is shown, and copying a chain for each of a thousand would be the whole work.
        if (isLast(record, i + value + 1)) {
          lesson = record.slice(i + 1, i + 1 + value);
          last = trail.slice(0, size);
          clash = kept;
        }
        i += value;
      } else if (kind === RETURNED) {
        size = choices[value];
        choices.length = value;
        kept = Math.min(kept, size);
      } else {
        if (kind === CHOSEN) choices.push(size);
        trail[size++] = 2 * value + (kind === CHOSEN ? 1 : 0);
      }
    }
    if (!lesson) {
      last = trail.slice(0, size);
      clash = kept;
    }
    glimpse = { trail: last, fresh: clash, lesson: lesson ?? new Int32Array(0), heat };
    return glimpse;
  };
}

/** Whether no lesson comes after this place of the record. */
function isLast(record: Int32Array, from: number): boolean {
  for (let i = from; i < record.length; i++) if ((record[i] & 3) === LEARNED) return false;
  return true;
}
