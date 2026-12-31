/** The shader as the GPU gets it under the loupe. It is fetched when somebody first looks through it. */

import { invocationFor, type Moment } from '../shader/fragment.ts';
import type { Fragment } from '../shader/ir.ts';
import { widen } from '../shader/widen.ts';
import { overhear } from './overhear.ts';

/** How a pixel finds its place, in pairs. */
const WAY = `vec2 w_across() { return w_add(loupe_middle.xy, w_times(gl_FragCoord.x - loupe_step.y, loupe_step.x)); }
vec2 w_up() { return w_add(loupe_middle.zw, w_times(gl_FragCoord.y - loupe_step.z, loupe_step.x)); }`;

/** The same picture through the loupe, for the GPU. `wide`: in pairs. */
export function underLoupe(fragment: Fragment, moment: Moment, wide: boolean): string {
  if (!wide) return overhear(fragment, null, null, true);
  const given = fragment.uniforms.map(({ name, type: { scalar, size } }) => `uniform ${size > 1 ? `${{ f32: '', i32: 'i', u32: 'u', bool: 'b' }[scalar]}vec${size}` : { f32: 'float', i32: 'int', u32: 'uint', bool: 'bool' }[scalar]} ${name};`);
  return `#version 300 es
precision highp float;
precision highp int;
uniform uint w_nil;
uniform vec4 loupe_middle;
uniform vec3 loupe_step;
out uvec4 overheard_bits;
${given.join('\n')}
${widen(fragment, invocationFor(fragment, moment, 0, 0), WAY)}void main() {
  vec2 r, g, b, a;
  wide_main(r, g, b, a);
  overheard_bits = floatBitsToUint(vec4(r.x, g.x, b.x, a.x));
}
`;
}
