/**
 * # Listing
 *
 * Typesets a shader with the compiler's own lexer: what the reader sees coloured is what the
 * parser was given, token by token, with nothing lost in between.
 */

import { tokenize } from '../shader/lexer.ts';

export type Piece = { text: string; kind: 'space' | 'comment' | 'directive' | 'number' | 'symbol' | 'keyword' | 'call' | 'name' };

const KEYWORDS = new Set(
  ('if else return const let var fn struct uniform in out layout precision highp mediump lowp void ' +
    'float int uint bool vec2 vec3 vec4 bvec2 f32 u32 i32 vec2f vec3f vec4f vec3u array storage read_write').split(' '),
);

/** The source as lines of pieces; joining every piece gives the source back. */
export function typeset(source: string): Piece[][] {
  const lines: Piece[][] = [[]];
  const add = (text: string, kind: Piece['kind']) => {
    text.split('\n').forEach((part, i) => {
      if (i) lines.push([]);
      if (part) lines[lines.length - 1].push({ text: part, kind });
    });
  };

  let at = 0;
  for (const { kind, text, start, end } of tokenize(source)) {
    if (start > at) add(source.slice(at, start), 'space');
    if (kind === 'end') break;
    add(text, kind !== 'name' ? kind : KEYWORDS.has(text) ? 'keyword' : source[end] === '(' ? 'call' : 'name');
    at = end;
  }
  return lines;
}
