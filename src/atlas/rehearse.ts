/**
 * # Which test shows the most
 *
 * How near a test is to a file says little about what it does there. One may only make the file ready and never call it. So the tests that a
 * page offers are tried, each for a short while, and the one that comes to most of the file is the one to begin with.
 *
 * That takes minutes for the whole site, so it is not done for every build. `npm run rehearse` does it and keeps in `firstTests.json` where
 * another test than the nearest is the better one, and where none is any good. If one of these is gone some day, the nearest goes first again.
 */

import { runTrial, type Piece } from '../mirror/trial/trial.ts';
import type { Choice } from './trials.ts';

/** So many steps each of them gets, and as many as on the page if none has come to much. */
const SHORT = 1_000_000;
const LONG = 30_000_000;
const LITTLE = 0.25;
/** One that comes to so much of the file is good enough, and the others need not be tried. */
const ENOUGH = 0.85;
/** Less than this is only what a file does when it is loaded, as where all the rest needs a GPU. That is not worth a button. */
const NOTHING = 0.05;
/** One that is further away has to show more by this much. */
const MORE = 0.05;

/** The one that comes to most of a file, of those that are offered for it. Null if none of them comes to anything. */
export function bestOf(pieces: ReadonlyMap<string, Piece>, path: string, choices: readonly Choice[]): Choice | null {
  let best = { share: 0, choice: choices[0] };
  /** Whoever was still at work at the end may come to more. */
  let going = choices;
  for (const [steps, enough] of [[SHORT, ENOUGH], [LONG, LITTLE]]) {
    const late: Choice[] = [];
    for (const choice of going) {
      if (best.share >= enough) break;
      const { outcome, record } = runTrial(pieces, { ...choice, path }, steps);
      if (outcome.state === 'going') late.push(choice);
      const share = outcome.state === 'failed' ? 0 : (record?.share() ?? 0);
      if (share > best.share + (best.share && MORE)) best = { share, choice };
    }
    going = late;
  }
  return best.share < NOTHING ? null : best.choice;
}
