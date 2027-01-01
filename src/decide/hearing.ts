/**
 * # A hearing
 *
 * One question from its clauses to its last word: the search in portions, with a record of what went through its mind, and at the end
 * either an answer that is held against the question itself or a proof that two other programs have gone through. Runs in a worker, so
 * nothing here is in a hurry.
 */

import { createTape } from '../ground/collections/tape.ts';
import { checkProof } from './sat/check.ts';
import { printDimacs } from './sat/formula.ts';
import { createProof, printProof } from './sat/proof.ts';
import { recheck } from './sat/recheck.ts';
import { createSolver, type Verdict } from './sat/solver.ts';
import type { Answer, Question } from './questions.ts';

/** The record is a row of numbers: four times a literal, a depth or a length, plus one of these. */
export const FOLLOWED = 0;
export const CHOSEN = 1;
export const RETURNED = 2;
/** The literals of the new clause come next. */
export const LEARNED = 3;

export type Counts = { conflicts: number; decisions: number; propagations: number; learned: number };
export type Progress = { verdict: Verdict; record: Int32Array<ArrayBuffer>; counts: Counts };

export type Conclusion =
  | { verdict: 'possible'; answer: Answer; model: Uint8Array; /** The answer fits the question as it was put. */ holds: boolean }
  | {
      verdict: 'impossible';
      /** Both programs agree that the proof is one. */
      proven: boolean;
      /** How many of its steps name each clause of the question. It rests on those that are named at all. */
      uses: Int32Array;
      needed: number;
      /** How many steps the search wrote down, and how many of them the proof takes. */
      steps: number;
      carrying: number;
    };

export function createHearing(question: Question) {
  const { formula } = question;
  const record = createTape();
  const proof = createProof();
  const solver = createSolver({
    proof,
    onlooker: {
      assigned: (l, _, chosen) => record.push(4 * l + (chosen ? CHOSEN : FOLLOWED)),
      returned: (depth) => record.push(4 * depth + RETURNED),
      learned(literals, size) {
        record.push(4 * size + LEARNED);
        for (let i = 0; i < size; i++) record.push(literals[i]);
      },
    },
  });
  solver.reserve(formula.variables);
  for (const clause of formula.clauses) solver.add(clause);

  return {
    /** Goes on for so many contradictions, or until there is nothing left to do, and tells what happened in the meantime. */
    advance(conflicts: number): Progress {
      const verdict = solver.solve([], conflicts);
      const told = record.written().slice();
      record.size = 0;
      const { learned, decisions, propagations } = solver.stats;
      return { verdict, record: told, counts: { conflicts: solver.stats.conflicts, decisions, propagations, learned } };
    },
    /** After a verdict other than *unknown*. */
    conclude(onCheck?: (share: number) => void): Conclusion {
      const model = solver.model();
      if (model) {
        const answer = question.read(model);
        return { verdict: 'possible', answer, model, holds: question.holds(answer) };
      }
      const steps = proof.steps();
      const entries = proof.entries();
      const checked = checkProof(formula, proof.words(), [], onCheck && ((entry) => onCheck(entry / entries)));
      if (!checked.sound) return { verdict: 'impossible', proven: false, uses: new Int32Array(formula.clauses.length), needed: 0, steps, carrying: 0 };
      return {
        verdict: 'impossible',
        proven: recheck(checked.reasoned),
        uses: checked.uses,
        needed: checked.needed.length,
        steps,
        carrying: checked.reasoned.steps.length,
      };
    },
    /** The question or its proof as a file that other solvers and checkers read. The question says first what it is about. */
    print: (file: 'question' | 'proof', about: string) => file === 'proof' ? printProof(proof.words())
      : printDimacs(formula, [about, ...Array.from({ length: formula.variables }, (_, v) => `${v + 1}: ${question.name(v)}`)]),
  };
}
