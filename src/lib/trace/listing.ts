/**
 * # Listing
 *
 * Typesets a shader with the compiler's own lexer: what the reader sees coloured is what the parser was given, token by token, with
 * nothing lost in between.
 */

import { tokenize } from '../shader/lexer.ts';

/** `held`: the number that somebody is turning. */
export type Piece = { text: string; kind: 'held' | 'space' | 'comment' | 'directive' | 'number' | 'symbol' | 'keyword' | 'call' | 'name' };

const KEYWORDS = new Set(
  ('if else return const let var fn struct uniform in out layout precision highp mediump lowp void ' +
    'for while do break continue inout ivec2 ivec3 ivec4 uvec2 uvec3 uvec4 bvec3 bvec4 mat2 mat3 mat4 mat2x2 mat2x3 mat2x4 mat3x2 mat3x3 mat3x4 mat4x2 mat4x3 mat4x4 ' +
    'float int uint bool vec2 vec3 vec4 bvec2 f32 u32 i32 vec2f vec3f vec4f vec3u array storage read_write').split(' '),
);

/** The source as lines of pieces; joining every piece gives the source back. `held`: where the number stands that is turned, with its sign. */
export function typeset(source: string, held?: { start: number; end: number }): Piece[][] {
  const lines: Piece[][] = [[]];
  const add = (text: string, kind: Piece['kind']) => {
    text.split('\n').forEach((part, i) => {
      if (i) lines.push([]);
      if (part) lines[lines.length - 1].push({ text: part, kind });
    });
  };

  let tokens: ReturnType<typeof tokenize>;
  try {
    tokens = tokenize(source);
  } catch {
    add(source, 'name'); // Not a shader yet, or not one that can be read: it stands there as it is.
    return lines;
  }
  let at = 0;
  for (const { kind, text, start, end } of tokens) {
    if (start > at) add(source.slice(at, start), 'space');
    if (kind === 'end') break;
    if (held && kind === 'directive' && held.start >= start && held.end <= end) {
      add(source.slice(start, held.start), kind);
      add(source.slice(held.start, held.end), 'held');
      add(source.slice(held.end, end), kind);
    } else add(text, held && start >= held.start && end <= held.end ? 'held' : kind !== 'name' ? kind : KEYWORDS.has(text) ? 'keyword' : source[end] === '(' ? 'call' : 'name');
    at = end;
  }
  return lines;
}

/** The new lines, but the old one wherever nothing has changed, so that only what is new is drawn again. */
export const withoutNews = (next: Piece[][], last: Piece[][]): Piece[][] =>
  next.map((line, i) => (last[i]?.length === line.length && line.every(({ text, kind }, k) => text === last[i][k].text && kind === last[i][k].kind) ? last[i] : line));
