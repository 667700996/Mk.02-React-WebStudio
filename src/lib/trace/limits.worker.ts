/**
 * # The prover's room
 *
 * A proof takes a second or two, and then real particles are held against it, some 11,000 numbers each. Both happen in a thread of their
 * own.
 */

import type { Shader } from '../shader/ir.ts';
import { compileGlsl } from '../shader/glsl.ts';
import { compileWgsl } from '../shader/wgsl.ts';
import { rangesOf, type Ranges } from '../shader/ranges.ts';
import { createCheck, findLoss, premisesFor, proofFrom, proveLongest, type Loss, type Proof, type Seen, type Setting, type Suspect } from './limits.ts';
import type { Language } from './twin.ts';

/** `id`: which question an answer belongs to. */
export type ToProver = { id: number } & (
  /** `seconds` of null: as long as it holds. */
  | { type: 'prove'; source: string; language: Language; setting: Omit<Setting, 'seconds'>; seconds: number | null }
  | { type: 'look'; state: Float32Array; index: number[]; uniforms: Record<string, number[]> }
);
export type FromProver = { id: number } & (
  /** `seconds`: for how long. `end`: what stands in the way of a longer time, once that is known. */
  | { type: 'proof'; proof: Proof; seconds: number; ms: number }
  | { type: 'end'; suspect: Suspect | null }
  | { type: 'loss'; loss: Loss | { tries: number } }
  | { type: 'seen'; seen: Seen }
);

const say = (message: FromProver) => self.postMessage(message);
let look: ReturnType<typeof createCheck> | null = null;

self.onmessage = async ({ data }: MessageEvent<ToProver>) => {
  if (data.type === 'look') return look && say({ id: data.id, type: 'seen', seen: look(data.state, data.index, data.uniforms) });
  const { id, source, language, setting } = data;
  const shader: Shader = language === 'glsl' ? compileGlsl(source) : compileWgsl(source);
  let start = performance.now();
  const found = (seconds: number, ranges: Ranges, proof: Proof) => {
    look = createCheck(shader, ranges, proof.rows);
    say({ id, type: 'proof', proof, seconds, ms: performance.now() - start });
    start = performance.now();
  };
  const premises = (seconds: number) => premisesFor(shader, language, { ...setting, seconds });
  if (!data.seconds) {
    let end: Proof | null = null;
    for (const { seconds, ranges, proof } of proveLongest(shader, premises)) {
      if (proof.holds) found(seconds, ranges, proof);
      else end = proof;
      await new Promise((go) => setTimeout(go)); // Particles that wait to be looked at come first.
    }
    if (look) return say({ id, type: 'end', suspect: end?.suspects[0] ?? null });
  }
  const seconds = data.seconds ?? 3600;
  const ranges = rangesOf(shader, premises(seconds));
  const proof = proofFrom(ranges);
  found(seconds, ranges, proof);
  if (!proof.holds) say({ id, type: 'loss', loss: findLoss(shader, premises(seconds), proof) });
};
