/**
 * # What a token looks like
 *
 * A reader wants to see at a glance which words are functions, which are types and which came in from outside. A lexer cannot say that, for
 * all of them are names. Where a name has been traced to its declaration, that decides. For all others, such as what stands behind a
 * point, it has to be enough whether brackets follow.
 */

import type { Kind, Token } from '../mirror/language/lexer.ts';
import type { Declared, Space } from '../mirror/language/scope.ts';
import type { Span } from '../mirror/language/syntax.ts';

export type Look =
  | 'keyword' | 'function' | 'type' | 'parameter' | 'name' | 'number' | 'text' | 'pattern' | 'comment' | 'sign' | 'tag' | 'attribute';

/** A part of a text that is set in one way. Between two of them there is only space. */
export type Piece = Span & { look: Look };

const PLAIN: Record<Exclude<Kind, 'name' | 'end'>, Look> = {
  private: 'name', keyword: 'keyword', number: 'number', bigint: 'number', string: 'text', template: 'text', text: 'text',
  pattern: 'pattern', sign: 'sign', tag: 'tag', attribute: 'attribute',
};

/** How a name is set for what it stands for, or null if its declaration does not tell. */
export function lookOf(declared: Declared | null, space: Space): Look | null {
  if (!declared || declared.kind === 'import') return space === 'type' ? 'type' : null;
  if (declared.isFunction) return 'function';
  if (declared.kind === 'parameter') return 'parameter';
  return /^(?:type|interface|type parameter|class|enum)$/.test(declared.kind) ? 'type' : 'name';
}

/** `known`: by where a name begins, how it is set. */
export function typeset(tokens: readonly Token[], comments: readonly Span[], known: ReadonlyMap<number, Look>): Piece[] {
  const pieces: Piece[] = [];
  let next = 0;
  const upTo = (end: number) => {
    for (; next < comments.length && comments[next].at < end; next++) {
      const { at, end: last } = comments[next];
      pieces.push({ at, end: last, look: 'comment' });
    }
  };
  tokens.forEach(({ kind, at, end }, i) => {
    upTo(at);
    const look = kind === 'name' || kind === 'end' ? (known.get(at) ?? (tokens[i + 1]?.text === '(' ? 'function' : 'name')) : PLAIN[kind];
    pieces.push({ at, end, look });
  });
  upTo(Infinity);
  return pieces;
}
