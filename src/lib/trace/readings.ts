/**
 * # Readings
 *
 * The GPU's buffer is read back and laid over a copy of the twin's from the same frame. An answer takes some frames to arrive, so what was
 * played meanwhile is written down, and is played again on top of it when the twin has to start from the GPU's own numbers. It does so
 * every ten seconds: then each score is of a run whose beginning is known.
 */

import type { FieldReading } from '../field/read.ts';
import type { Present } from './clock.ts';
import { compareStates, type Agreement, type StepInput } from './twin.ts';

/** Steps after which the twin starts again. */
const EPOCH = 600;

type Readers = {
  /** The particles as they are, and how the two sides agree. */
  onReading?(state: Float32Array, particles: number): void;
  onAgreement(agreement: Agreement, steps: number): void;
  /** The GPU's particles after a frame, for whoever foresaw them. */
  judge(state: Float32Array, frame: number): void;
  /** While the field runs into what was foretold, it stays on the numbers from which it was foretold. */
  bound(): boolean;
  /** The GPU's particles are others than they were. */
  onResumed(rebuilt: boolean): void;
  /** The twin has been set right. */
  onAdopted(): void;
};

export function createReadings(now: Present, read: () => Promise<FieldReading | null>, readers: Readers) {
  let reading = false;
  /** Goes up when the GPU's particles are replaced: a reading asked for before then means nothing. */
  let generation = 0;
  /** The frame from which the two have run side by side. */
  let epoch = 0;
  /** Inputs since the last reading was asked for. */
  let journal: StepInput[] = [];

  /** Starts the twin again from the GPU's numbers, then plays the frames that passed meanwhile. */
  function adopt(state: Float32Array, at: number) {
    now.twin.state.set(state);
    for (const input of journal) if (input.frame > at) now.twin.advance(input, 0, now.active);
    epoch = at;
    readers.onAdopted();
  }

  return {
    adopt,

    /** A step was played: an answer on its way will be older than it. */
    note(input: StepInput) {
      if (reading) journal.push(input);
    },

    async compare() {
      if (!now.gpu) return readers.onReading?.(now.twin.state, now.active);
      if (reading) return;
      reading = true;
      journal = [];
      const at = now.frame;
      const mine = now.twin.state.slice();
      const started = epoch;
      const asked = generation;
      const answer = await read();
      if (asked !== generation || now.disposed) return;
      reading = false;
      if (!answer) return;
      readers.onReading?.(answer.state, now.active);
      if (at > started) readers.onAgreement(compareStates(answer.state, mine, now.active, now.width, now.height), at - started);
      readers.judge(answer.state, at);
      if (at - started >= EPOCH && !readers.bound()) adopt(answer.state, at);
    },

    /**
     * Starts again from what the GPU holds now. A rebuilt one has new particles and a blank canvas, and its frame count stood still while
     * it was gone.
     */
    async resume(rebuilt: boolean) {
      const asked = ++generation;
      reading = true;
      journal = [];
      const at = now.frame;
      const answer = now.gpu && (await read());
      if (asked !== generation || now.disposed) return;
      reading = false;
      if (!answer) return;
      const behind = at - answer.frame;
      now.frame -= behind;
      for (const input of journal) input.frame -= behind;
      readers.onResumed(rebuilt);
      adopt(answer.state, answer.frame);
    },
  };
}
