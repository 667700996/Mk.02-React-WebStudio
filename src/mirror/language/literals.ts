/**
 * # Names, numbers and texts
 *
 * The smallest parts of a program, and the only ones with a value of their own. A word behind a point or before a colon is a name whatever
 * it says, so `a.delete` is no mistake. Everywhere else a word that the language needs cannot be given to anything.
 */

import { compilePattern } from '../pattern/pattern.ts';
import type { Cursor, Grammar } from './cursor.ts';
import { cooked } from './lexer.ts';
import type { Expression, Identifier, Literal, TemplateElement } from './syntax.ts';

/** Patterns are a language of their own, with a reader of their own. */
function isPattern({ pattern, flags }: { pattern: string; flags: string }): boolean {
  try {
    return !!compilePattern(pattern, flags);
  } catch {
    return false;
  }
}

export function createLiterals(cursor: Cursor, grammar: Grammar): Pick<Grammar, 'identifier' | 'word' | 'literal' | 'template' | 'key'> {
  const { source, mode } = cursor;

  const named = (): Identifier => {
    const { text, at, end } = cursor.next();
    return { type: 'Identifier', at, end, name: text, annotation: null };
  };

  /** What a token stands for. A pattern is made when it is needed, from its two parts. */
  function valueOf(kind: string, raw: string, at: number): Literal['value'] {
    if (kind === 'number') return Number(raw.replaceAll('_', ''));
    if (kind === 'bigint') return BigInt(raw.slice(0, -1).replaceAll('_', ''));
    if (kind === 'string') return cooked(raw.slice(1, -1)) ?? cursor.fail('An escape in this text means nothing', at);
    return raw === 'null' || kind === 'pattern' ? null : raw === 'true';
  }

  return {
    identifier() {
      if (!cursor.isName()) cursor.fail(`Expected a name, found ${cursor.found()}`);
      return named();
    },

    word() {
      const { token } = cursor;
      if (token.kind === 'keyword') token.kind = 'name';
      if (token.kind !== 'name') cursor.fail(`Expected a name, found ${cursor.found()}`);
      return named();
    },

    literal() {
      const { kind, at, end } = cursor.next();
      const raw = source.slice(at, end);
      const close = raw.lastIndexOf('/');
      const regex = kind === 'pattern' ? { pattern: raw.slice(1, close), flags: raw.slice(close + 1) } : null;
      if (regex && !isPattern(regex)) cursor.fail('This pattern makes no sense', at);
      return { type: 'Literal', at, end, value: valueOf(kind, raw, at), raw, regex };
    },

    template<T>(inner: () => T) {
      const quasis: TemplateElement[] = [];
      const between: T[] = [];
      for (;;) {
        const { at, end } = cursor.next();
        const tail = source[end - 1] === '`';
        const raw = source.slice(at + 1, end - (tail ? 1 : 2)).replace(/\r\n?/g, '\n');
        quasis.push({ type: 'TemplateElement', at, end, value: { raw, cooked: cooked(raw) }, tail });
        if (tail) return { quasis, inner: between };
        between.push(mode.in ? inner() : cursor.within({ in: true }, inner));
        if (!cursor.is('}')) cursor.fail(`Expected }, found ${cursor.found()}`);
        cursor.reread.template();
      }
    },

    key() {
      const { kind, at, end, text } = cursor.token;
      if (kind === 'string' || kind === 'number' || kind === 'bigint') return { key: grammar.literal(), computed: false };
      if (kind === 'private') {
        cursor.next();
        return { key: { type: 'PrivateIdentifier', at, end, name: text }, computed: false };
      }
      if (!cursor.accept('[')) return { key: grammar.word(), computed: false };
      const key: Expression = cursor.within({ in: true }, grammar.assignment);
      cursor.expect(']');
      return { key, computed: true };
    },
  };
}
