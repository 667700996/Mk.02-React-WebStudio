/**
 * # Overhearing a line
 *
 * A picture of any line of a shader: the visitor's own text with one call put in, which notes the value in passing and hands it on.
 * Nothing else is touched, so the GPU runs what was written, and its own compiler has the last word on it.
 *
 * A line in a loop has many values. It is asked for the one it had after so many times, so a loop can be watched round by round over the
 * whole picture. A pixel that has left the loop by then keeps the last one.
 *
 * In the same way one number of the text can be let loose, for a hand to turn.
 */

import type { TraceNode } from '../shader/interpret.ts';
import type { Expr, Fragment, Statement, WiderExpr, WiderStatement } from '../shader/ir.ts';
import { tokenize } from '../shader/lexer.ts';
import { loosen, type Literal } from './numbers.ts';

/** What stands in the first number of a pixel that never came to the line: a NaN that no computation gives. */
export const NEVER = 0x7fc5bead;

/** What to give out for each pixel: its colour, the value of the line, or how often the line ran. */
export const ASK = { colour: 0, value: 1, times: 2 } as const;
export type Ask = keyof typeof ASK;

const VALUES: Array<[type: string, four: string]> = [
  ...['float', 'int', 'uint', 'bool'].map((type): [string, string] => [type, 'float(v), 0.0, 0.0, 0.0']),
  ...['vec', 'ivec', 'uvec', 'bvec'].flatMap((type): Array<[string, string]> => [[`${type}2`, 'vec2(v), 0.0, 0.0'], [`${type}3`, 'vec3(v), 0.0'], [`${type}4`, 'vec4(v)']]),
  // Of a matrix, as many numbers as there is room for.
  ...['mat2', 'mat3x2', 'mat4x2'].map((type): [string, string] => [type, 'v[0], v[1]']),
  ...['mat2x3', 'mat3', 'mat4x3'].map((type): [string, string] => [type, 'v[0], v[1].x']),
  ...['mat2x4', 'mat3x4', 'mat4'].map((type): [string, string] => [type, 'v[0]']),
];

type Edit = { at: number; text: string; until?: number };

/** Where to put the call for a statement, or null if there is no place for one. */
function place(source: string, given: TraceNode): Edit[] | null {
  const node = given as Statement | WiderStatement;
  const call = (from: number, to: number, value: Expr): Edit[] => {
    const list = (value as Expr | WiderExpr).op === 'comma'; // Or it would be two arguments.
    return [{ at: from, text: list ? 'overhear((' : 'overhear(' }, { at: to, text: list ? '))' : ')' }];
  };
  // Whatever a macro stands for has no place of its own in the text.
  if (node.op === 'return') return node.value && node.value.start > node.start ? call(node.value.start, node.value.end, node.value) : null;
  // The condition brings its own brackets, and they have to stay around it.
  if (node.op === 'if') return source[node.condition.start] === '(' ? call(node.condition.start + 1, node.condition.end - 1, node.condition) : null;
  if (node.op === 'loop') {
    const { counter, condition: { start, end } } = node;
    if (start === node.start) return null;
    // A head may ask for nothing, and then goes on for ever.
    const asked = start === end ? 'true' : '';
    return counter ? [{ at: start, text: `overhear(${counter.name}), ${asked}` }] : asked ? [{ at: start, text: 'overhear(true)' }] : call(start, end, node.condition);
  }
  if (node.op !== 'set' || node.how === 'unseen') return null;
  // What is declared is heard as it gets its value: the next name on the line may already change it.
  if (node.how === 'born') return source[node.end - 1] === ';' && node.value.start > node.start ? call(node.value.start, node.value.end, node.value) : null;
  const end = source[node.end - 1] === ';' ? node.end - 1 : node.end;
  return /^(?:\s|\/\*[^]*?\*\/)*[,;)]/.test(source.slice(end)) ? [{ at: end, text: `, overhear(${node.variable.name})` }] : null;
}

/** Whether the picture of a statement can be drawn. */
export const canOverhear = (fragment: Fragment, node: TraceNode) =>
  !(fragment.constants as TraceNode[]).includes(node) && place(fragment.source, node) !== null;

/** The shader for the GPU: as it was written, but giving out bits, and with one line overheard or one number let loose. `loupe`: the pixels lie where `loupe.ts` says. */
export function overhear(fragment: Fragment, node: TraceNode | null, loose: Literal | null = null, loupe = false): string {
  const { entry, uniforms, interface: connected } = fragment;
  const source = loose ? loosen(fragment.source, loose, 'overheard_held') : fragment.source;
  const colour = connected.find(({ space }) => space === 'output')!;
  const toy = entry.name === 'mainImage';
  const edits = [...((node && place(source, node)) ?? [])];

  // The colour becomes a variable like any other: what is given out is for this page to say.
  let depth = 0;
  let from: number | null = null;
  for (const { kind, text, start, end } of tokenize(source)) {
    // What they ask for has been looked at, and a second `#line` would lead away from the visitor’s lines.
    if (kind === 'directive' && /^#\s*(?:version|extension|pragma|line)\b/.test(text)) edits.push({ at: start, until: end, text: '' });
    if (loupe && (text === 'gl_FragCoord' || (kind === 'directive' && /\bgl_FragCoord\b/.test(text)))) edits.push({ at: start, until: end, text: text.replace(/\bgl_FragCoord\b/g, 'loupe_place') });
    if (text === 'layout' && !depth) from = start;
    if (text === 'out' && !depth) edits.push({ at: from ?? start, until: end, text: '' });
    if (text === ';' && !depth) from = null;
    if (/^[({]$/.test(text)) depth += 1;
    if (/^[)}]$/.test(text)) depth -= 1;
  }
  let text = '';
  let at = 0;
  for (const edit of edits.sort((a, b) => a.at - b.at)) {
    text += source.slice(at, edit.at) + edit.text;
    at = edit.until ?? edit.at;
  }
  text += source.slice(at);

  const known = toy ? uniforms.slice(0, 4).map(({ name, type }) => `uniform ${type.size > 1 ? `vec${type.size}` : type.scalar === 'i32' ? 'int' : 'float'} ${name};\n`).join('') : '';
  return `#version 300 es
precision highp float;
precision highp int;
uniform int overheard_round;
uniform int overheard_ask;${loupe ? '\nuniform vec4 loupe_middle;\nuniform vec3 loupe_step;\nvec4 loupe_place;' : ''}${loose ? `\nuniform ${loose.whole ? 'int' : 'float'} overheard_held;` : ''}
out uvec4 overheard_bits;
vec4 overheard;
int overheard_times;
${VALUES.map(([type, four]) => `${type} overhear(${type} v) { if (overheard_times++ <= overheard_round) overheard = vec4(${four}); return v; }`).join('\n')}
${known}#define main overheard_main
#line 1
${text}
#undef main
void main() {
  overheard = vec4(0.0);
  overheard_times = 0;
${loupe ? '  loupe_place = vec4(loupe_middle.xz + (gl_FragCoord.xy - loupe_step.yz) * loupe_step.x, gl_FragCoord.zw);\n' : ''}${toy ? '  vec4 overheard_colour = vec4(0.0, 0.0, 0.0, 1.0);\n  mainImage(overheard_colour, ' + (loupe ? 'loupe_place' : 'gl_FragCoord') + '.xy);' : `  ${colour.name} = vec4(0.0);\n  overheard_main();\n  vec4 overheard_colour = ${colour.name};`}
  overheard_bits = floatBitsToUint(overheard_ask == ${ASK.colour} ? overheard_colour : overheard_ask == ${ASK.value} ? overheard : vec4(float(overheard_times), 0.0, 0.0, 0.0));
  if (overheard_ask != ${ASK.colour} && overheard_times == 0) overheard_bits = uvec4(${NEVER}u);
}
`;
}
