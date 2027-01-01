/**
 * # The plain way
 *
 * The same search without its memory. It assumes and follows as the other one does, but a contradiction only makes it take back the last
 * assumption and try the opposite. It is right as well, and where few contradictions lie on the way it is even quicker. It runs beside
 * the real search so that anyone can see what learning is worth.
 */

import type { Formula, Literal } from './sat/formula.ts';

export type PlainState = { contradictions: number; verdict: 'possible' | 'impossible' | 'unknown' };

/** Goes on for so many contradictions each time it is asked. */
export function createPlainSearch({ variables, clauses }: Formula): (contradictions: number) => PlainState {
  const values = new Int8Array(2 * variables);
  const watches: Literal[][][] = Array.from({ length: 2 * variables }, () => []);
  const often = new Int32Array(2 * variables);
  const trail: Literal[] = [];
  /** The free assumptions: where each stands on the trail, whether its opposite was tried before, and the place in the order. */
  const assumed: { at: number; second: boolean; place: number }[] = [];
  const state: PlainState = { contradictions: 0, verdict: 'unknown' };
  let followed = 0;

  const assign = (l: Literal) => {
    values[l] = 1;
    values[l ^ 1] = -1;
    trail.push(l);
  };
  for (const clause of clauses) {
    const own = [...new Set(clause)];
    for (const l of own) often[l] += 1;
    if (own.length === 0 || (own.length === 1 && values[own[0]] < 0)) state.verdict = 'impossible';
    else if (own.length > 1) for (const l of own.slice(0, 2)) watches[l].push(own);
    else if (values[own[0]] === 0) assign(own[0]);
  }
  /** The variables that stand in most clauses come first. */
  const order = Array.from({ length: variables }, (_, v) => v).sort((a, b) => often[2 * b] + often[2 * b + 1] - often[2 * a] - often[2 * a + 1] || a - b);

  /** Takes in all consequences. False if there is a contradiction among them. */
  function follow(): boolean {
    while (followed < trail.length) {
      const gone = trail[followed++] ^ 1;
      const list = watches[gone];
      let kept = 0;
      for (let i = 0; i < list.length; i++) {
        const clause = list[i];
        if (clause[0] === gone) [clause[0], clause[1]] = [clause[1], gone];
        let k = 2;
        if (values[clause[0]] <= 0) while (k < clause.length && values[clause[k]] < 0) k += 1;
        else k = clause.length;
        if (k < clause.length) {
          [clause[1], clause[k]] = [clause[k], gone];
          watches[clause[1]].push(clause);
          continue;
        }
        list[kept++] = clause;
        if (values[clause[0]] > 0) continue;
        if (values[clause[0]] < 0) {
          while (++i < list.length) list[kept++] = list[i];
          list.length = kept;
          return false;
        }
        assign(clause[0]);
      }
      list.length = kept;
    }
    return true;
  }

  /** Back to the last assumption whose opposite is still untried, and on with that. False if there is none. */
  function turnBack(): boolean {
    for (;;) {
      const last = assumed.pop();
      if (!last) return false;
      const l = trail[last.at];
      for (const gone of trail.splice(last.at)) values[gone] = values[gone ^ 1] = 0;
      followed = last.at;
      if (last.second) continue;
      assumed.push({ ...last, second: true });
      assign(l ^ 1);
      return true;
    }
  }

  return function go(more) {
    const until = state.contradictions + more;
    while (state.verdict === 'unknown' && state.contradictions < until) {
      if (!follow()) {
        state.contradictions += 1;
        if (!turnBack()) state.verdict = 'impossible';
        continue;
      }
      let place = assumed.at(-1)?.place ?? 0;
      while (place < variables && values[2 * order[place]] !== 0) place += 1;
      if (place === variables) state.verdict = 'possible';
      else {
        const v = order[place];
        assumed.push({ at: trail.length, second: false, place });
        assign(2 * v + (often[2 * v] < often[2 * v + 1] ? 1 : 0));
      }
    }
    return { ...state };
  };
}
