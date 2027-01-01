/**
 * # Where the thinking is done
 *
 * A thread of its own unfolds the web of a question and searches at the same time, in portions short enough that a word from the page is
 * heard between them. It begins with one contradiction at a time, so that the first ones can be followed by eye, and takes more and more
 * of them at once.
 */

import { forceLayout } from '../ground/layout/force.ts';
import { graphOf } from '../ground/layout/graph.ts';
import { printAsk, questionFor, type Ask } from './asks.ts';
import { createFollower, type Glimpse } from './follow.ts';
import { createHearing, type Conclusion, type Counts } from './hearing.ts';
import { createPacer, type Pace } from './pace.ts';
import { leaningOn, webOf } from './web.ts';

export type Order = { kind: 'ask'; turn: number; ask: Ask; pace: Pace } | { kind: 'pace'; pace: Pace } | { kind: 'step' } | { kind: 'print'; file: File };
export type File = 'question' | 'proof';

export type News = { turn: number } & (
  | { kind: 'web'; clauses: number; variables: Int32Array; pairs: Int32Array; names: string[] }
  | { kind: 'places'; places: Float32Array; settled: boolean }
  /** With the milliseconds that the search alone has taken so far. */
  | { kind: 'thought'; glimpse: Glimpse; counts: Counts; spent: number }
  /** The search is over, and so much of what it says has been gone through. */
  | { kind: 'checking'; share: number }
  | { kind: 'conclusion'; conclusion: Conclusion; /** How much of the proof leans on each link. */ leaning: Float32Array; /** Milliseconds that both checks took. */ checking: number }
  | { kind: 'printed'; file: File; text: string }
  | { kind: 'gaveUp' }
  | { kind: 'refused'; message: string }
);

/** Nodes that the layout visits before the page hears of it. */
const BUDGET = 60_000;
/** A proof is kept in memory whole. This many contradictions are what a browser can be asked to hold. */
const MOST = 1_500_000;

let pace: Pace = 'rising';
/** What is to be done next, one step of the search, and the files of the question that is being asked. */
let work: (() => number | null) | null = null;
let step = () => {};
let print: (file: File) => void = () => {};
let timer = 0;

const tell = (news: News, ...given: ArrayBuffer[]) => self.postMessage(news, { transfer: given });

/** Does the next thing, and comes back after as many milliseconds as that asks for. */
function run() {
  const wait = work?.() ?? null;
  timer = wait === null ? 0 : self.setTimeout(run, wait);
}

function begin(turn: number, ask: Ask) {
  const question = questionFor(ask);
  const { formula } = question;
  const web = webOf(formula);
  tell({ turn, kind: 'web', clauses: formula.clauses.length, variables: web.variables, pairs: web.pairs, names: Array.from(web.variables, question.name) });

  const layout = forceLayout(graphOf(web.variables.length, web.pairs), { dimensions: 3 });
  const hearing = createHearing(question);
  const follow = createFollower(formula.variables);
  let settled = false;
  let over = false;
  let next = 0;
  let spent = 0;
  const pacer = createPacer();

  const unfold = () => {
    settled = layout.step(BUDGET);
    const places = layout.positions();
    tell({ turn, kind: 'places', places, settled }, places.buffer as ArrayBuffer);
  };

  function think(most: number) {
    const began = performance.now();
    const { verdict, record, counts } = hearing.advance(most);
    const took = performance.now() - began;
    spent += took;
    const glimpse = follow(record);
    tell({ turn, kind: 'thought', glimpse, counts, spent }, glimpse.trail.buffer, glimpse.lesson.buffer, glimpse.heat.buffer);
    if (verdict !== 'unknown') {
      over = true;
      tell({ turn, kind: 'checking', share: 0 });
      const before = performance.now();
      const conclusion = hearing.conclude((share) => tell({ turn, kind: 'checking', share }));
      const checking = performance.now() - before;
      const leaning = leaningOn(web, conclusion.verdict === 'impossible' ? conclusion.uses : []);
      tell({ turn, kind: 'conclusion', conclusion, leaning, checking }, leaning.buffer);
    } else if (counts.conflicts >= MOST) {
      over = true;
      tell({ turn, kind: 'gaveUp' });
    }
    return took;
  }

  work = () => {
    if (!settled) unfold();
    if (!over && pace !== 'paused' && performance.now() >= next) {
      const took = think(pacer.portion());
      next = performance.now() + pacer.took(took, pace);
    }
    if (!settled) return 0;
    return over || pace === 'paused' ? null : Math.max(0, next - performance.now());
  };
  step = () => {
    if (!over) think(1);
  };
  print = (file) => tell({ turn, kind: 'printed', file, text: hearing.print(file, `Asked at /decide#ask=${printAsk(ask)}`) });
}

self.onmessage = ({ data }: MessageEvent<Order>) => {
  self.clearTimeout(timer);
  if (data.kind === 'ask') {
    pace = data.pace;
    work = null;
    try {
      begin(data.turn, data.ask);
    } catch (error) {
      tell({ turn: data.turn, kind: 'refused', message: (error as Error).message });
    }
  } else if (data.kind === 'pace') pace = data.pace;
  else if (data.kind === 'print') print(data.file);
  else {
    pace = 'paused';
    step();
  }
  run();
};
