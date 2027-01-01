/**
 * # Words and signs
 *
 * Cuts a text into names, numbers and signs. Comments and spaces are passed over, but every token keeps its place, so that the text can
 * be shown again with whatever is found out about it.
 */

import { CircuitError, type Span } from './syntax.ts';

export type Token = Span & { kind: 'name' | 'word' | 'number' | 'sign' | 'end'; text: string };

const WORDS = new Set(['chip', 'let', 'wire', 'reg', 'memory', 'of', 'if', 'else', 'match', 'for', 'in', 'always', 'never', 'assume', 'and', 'or', 'not', 'implies']);

const PATTERN = /(\s+|\/\/[^\n]*)|([A-Za-z][A-Za-z0-9_]*)|(0x[0-9a-fA-F_]+|0b[01_]+|[0-9][0-9_]*)|(>>>|<<|>>|<=|>=|==|!=|=>|->|<-|\.\.|[-+*/%&|^~<>=(){}[\],;:._])/y;

export function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  PATTERN.lastIndex = 0;
  for (let at = 0; at < text.length; at = PATTERN.lastIndex) {
    const found = PATTERN.exec(text);
    if (!found) {
      const sign = String.fromCodePoint(text.codePointAt(at)!);
      throw new CircuitError(`“${sign}” means nothing here.`, { at, end: at + sign.length });
    }
    const [all, passed, name, number] = found;
    if (passed !== undefined) continue;
    const kind = name ? (WORDS.has(name) ? 'word' : 'name') : number ? 'number' : 'sign';
    const end = at + all.length;
    if (kind === 'number' && /[A-Za-z0-9_]/.test(text[end] ?? '')) throw new CircuitError('A number cannot go on with letters.', { at, end: end + 1 });
    tokens.push({ kind, text: all, at, end });
  }
  return [...tokens, { kind: 'end', text: '', at: text.length, end: text.length }];
}

export const valueOf = (number: string): bigint => BigInt(number.replaceAll('_', ''));
