/**
 * # The numbers in a text
 *
 * Finds every number that a shader spells out, also in its macros, and writes another in its place. All else stays as the visitor typed
 * it. A number can also be let loose: it then comes from outside, so the GPU can be told a new one for every picture without a new
 * program.
 */

import { tokenize, type Token } from '../shader/lexer.ts';

/** A number as it stands in the text, with its sign if it has one. */
export type Literal = { start: number; end: number; value: number; whole: boolean; suffix: string };

/** After one of these a minus is a sign. After anything else it takes away. */
const OPENS = /^(?:[({\[,;=<>?:&|!+\-*/%^]|[=!<>+\-*/%]=|&&|\|\||\^\^|return)$/;

/** The tokens of a text, with those that a `#define` stands for in their place. */
function tokensOf(source: string): Token[] {
  return tokenize(source).filter(({ kind }) => kind !== 'comment').flatMap((token) => {
    if (token.kind !== 'directive') return [token];
    const [head] = /^#\s*define\s+\w+(?:\([^)]*\))?/.exec(token.text) ?? [];
    if (!head) return [];
    const from = token.start + head.length;
    const body = tokenize(token.text.slice(head.length).replace(/\\(?=\r?\n)/g, ' ')).filter(({ kind }) => kind !== 'comment' && kind !== 'end');
    return [{ ...token, text: '(' }, ...body.map((part) => ({ ...part, start: part.start + from, end: part.end + from })), { ...token, text: ')' }];
  });
}

export function numbersIn(source: string): Literal[] {
  const tokens = tokensOf(source);
  return tokens.flatMap(({ kind, text, start, end }, i) => {
    if (kind !== 'number' || /^0(?:x|\d+u?$)/i.test(text)) return []; // Nobody thinks of a mask as a size.
    const [, digits, suffix] = /^(.*?)([iuf]?)$/i.exec(text)!;
    const [before, earlier] = [tokens[i - 1], tokens[i - 2]];
    const signed = before?.text === '-' && before.end === start && (!earlier || OPENS.test(earlier.text));
    return [{ start: signed ? before.start : start, end, value: Number(digits) * (signed ? -1 : 1), whole: !/[.e]/i.test(digits) && !/f/i.test(suffix), suffix }];
  });
}

/** How the number is spelt in the shader's language. */
export function spell(value: number, { whole, suffix }: Pick<Literal, 'whole' | 'suffix'>): string {
  const text = String(value); // Of a zero without its minus.
  return (whole || /[.e]/.test(text) ? text : `${text}.0`) + suffix;
}

/** The text with another number in this place, and where that number stands in it. */
export function withNumber(source: string, literal: Literal, value: number): { source: string; literal: Literal } {
  const before = source.slice(0, literal.start);
  const text = spell(value, literal);
  // A minus right behind another sign would mean something else, or nothing.
  const [open, close] = value < 0 && /[+\-*/%]\s*$/.test(before) ? ['(', ')'] : /\w$/.test(before) ? [' ', ''] : ['', ''];
  const start = literal.start + open.length;
  return { source: before + open + text + close + source.slice(literal.end), literal: { ...literal, value, start, end: start + text.length } };
}

/**
 * The text with this number let loose under a name. Neither language lets a constant be made of what is not known beforehand. So
 * constants of the whole shader become macros, and the others variables.
 */
export function loosen(source: string, { start, end, suffix }: Literal, name: string): string {
  const loose = source.slice(0, start) + (/u/i.test(suffix) ? `uint(${name})` : name) + source.slice(end);
  const tokens = tokenize(loose).filter(({ kind }) => kind !== 'comment' && kind !== 'directive');
  let text = '';
  let at = 0;
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    if (/^[({]$/.test(tokens[i].text)) depth += 1;
    if (/^[)}]$/.test(tokens[i].text)) depth -= 1;
    if (tokens[i].text !== 'const') continue;
    text += loose.slice(at, tokens[i].start);
    at = tokens[i].end;
    if (depth) continue;
    const last = tokens.findIndex((token, k) => k > i && token.text === ';');
    const [type, ...rest] = tokens.slice(i + 1, last).filter((token) => !/^(?:high|medium|low)p$/.test(token.text));
    // `name = value`, with a comma between two of them that no bracket holds.
    const parts: Token[][] = [[]];
    let within = 0;
    for (const token of rest) {
      within += /^[([]$/.test(token.text) ? 1 : /^[)\]]$/.test(token.text) ? -1 : 0;
      if (token.text === ',' && !within) parts.push([]);
      else parts.at(-1)!.push(token);
    }
    text += parts.map(([called, , ...value]) => `\n#define ${called.text} (${type.text}(${value.map((token) => token.text).join(' ')}))`).join('') + '\n';
    at = tokens[last].end;
    i = last;
  }
  return text + loose.slice(at);
}
