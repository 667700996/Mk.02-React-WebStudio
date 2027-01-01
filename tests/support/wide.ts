/**
 * # A shader in pairs, run here
 *
 * What `widen` writes is read back by the site's own compiler, run with the rounding of a GPU, and put together again. Beside it stands
 * the shader as it was written, in 64 bits.
 */

import { compileFragment, invocationFor, type Moment } from '../../src/lib/shader/fragment.ts';
import { interpret } from '../../src/lib/shader/interpret.ts';
import type { Fragment } from '../../src/lib/shader/ir.ts';
import { pairOf, spelt } from '../../src/lib/shader/pairs.ts';
import { quicken } from '../../src/lib/shader/quick.ts';
import { unrounded } from '../../src/lib/shader/rounding.ts';
import { widen } from '../../src/lib/shader/widen.ts';
import { invocationThrough, uniformsOf, WHOLE } from '../../src/lib/trace/loupe.ts';

export const MOMENT: Moment = { width: 200, height: 150, time: 3.7, frame: 3, pointer: { x: 90, y: 60 } };
const TYPES = { f32: ['float', 'vec'], i32: ['int', 'ivec'], u32: ['uint', 'uvec'], bool: ['bool', 'bvec'] } as const;

/** The widened shader, as a function from a pixel under the loupe to its colour. */
export function inPairs(fragment: Fragment, part = WHOLE) {
  const { middle, step: [scale, across, up] } = uniformsOf(part, MOMENT.width, MOMENT.height);
  const at = (i: number, letter: string, half: number) => `w_add(${pairOf(middle[i] + middle[i + 1])}, w_times(gl_FragCoord.${letter} - ${spelt(half)}, ${spelt(scale)}))`;
  const ways = `vec2 w_across() { return ${at(0, 'x', across)}; }\nvec2 w_up() { return ${at(2, 'y', up)}; }`;
  const wide = widen(fragment, invocationFor(fragment, MOMENT, 0, 0), ways);

  const uniforms = fragment.uniforms.map(({ name, type: { scalar, size } }) => `uniform ${size > 1 ? TYPES[scalar][1] + size : TYPES[scalar][0]} ${name};`);
  const text = (shown: string) => `${uniforms.join('\n')}\nout vec4 colour;\nconst uint w_nil = 0u;\n${wide}\nvoid main() { vec2 r, g, b, a; wide_main(r, g, b, a); colour = vec4(${shown}); }`;
  const halves = ['r, g', 'b, a'].map((shown) => compileFragment(text(shown), true)).map((each) => [each, quicken(each)] as const);
  return (x: number, y: number) => {
    const found = halves.flatMap(([each, run]) => [...run(invocationFor(each, MOMENT, x, y)).colour]);
    return [0, 2, 4, 6].map((i) => found[i] + found[i + 1]);
  };
}
/** The same in 64 bits, as the interpreter has it. */
export const inFull = (fragment: Fragment, x: number, y: number, part = WHOLE) => unrounded(() => interpret(fragment, invocationThrough(fragment, MOMENT, part, [x, y], true)));
export const colourOf = ({ outputs }: ReturnType<typeof inFull>) => Object.values(outputs)[0] as number[];
/** How far two colours are apart, for their size. */
export const apart = (a: readonly number[], b: readonly number[]) => Math.max(...a.map((v, i) => (Object.is(v, b[i]) || v === b[i] ? 0 : Math.abs(v - b[i]) / (1e-3 + Math.abs(b[i])))));
