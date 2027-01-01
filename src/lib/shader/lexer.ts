/**
 * # Shader lexer
 *
 * GLSL and WGSL spell almost everything the same way, so one lexer serves both. Every token keeps its offsets into the source: they are
 * what later ties a number computed at run time back to the characters that computed it, and what the trace page is typeset from.
 */

export type TokenKind = 'name' | 'number' | 'symbol' | 'comment' | 'directive' | 'end';

export type Token = { kind: TokenKind; text: string; start: number; end: number };

/** A mistake in a shader, or a part of the language this compiler does not speak, and where. */
export class ShaderError extends Error {
  line: number;
  column: number;

  constructor(message: string, source: string, offset: number) {
    const before = source.slice(0, offset).split('\n');
    const line = before.length;
    const column = before[before.length - 1].length + 1;
    super(`${line}:${column} ${message}`);
    this.name = 'ShaderError';
    this.line = line;
    this.column = column;
  }
}

// Sticky alternatives, tried in order. Symbols are longest first, so `>>=` is never `>` `>=`.
const rules: ReadonlyArray<readonly [TokenKind | 'space', RegExp]> = [
  ['space', /\s+/y],
  // A backslash at the end of a line joins the next one to it.
  ['comment', /\/\/(?:\\\r?\n|[^\n])*|\/\*[^]*?\*\//y],
  ['directive', /#(?:\\\r?\n|[^\n])*/y],
  ['number', /(?:0[xX][0-9a-fA-F]+|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?)[iufUF]?/y],
  // The one type of WGSL that has no short name.
  ['name', /vec[234]<bool>|[A-Za-z_]\w*/y],
  ['symbol', /\+\+|--|<<=|>>=|->|&&|\|\||\^\^|[=!<>+\-*/%&|^]=|<<|>>|[-+*/%&|^~!<>=(){}[\].,;:?@]/y],
];

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  while (at < source.length) {
    let matched = false;
    for (const [kind, rule] of rules) {
      rule.lastIndex = at;
      const text = rule.exec(source)?.[0];
      if (!text) continue;
      if (kind !== 'space') tokens.push({ kind, text, start: at, end: at + text.length });
      at += text.length;
      matched = true;
      break;
    }
    if (!matched) throw new ShaderError(`Unexpected character ${JSON.stringify(source[at])}`, source, at);
  }
  tokens.push({ kind: 'end', text: 'end of file', start: at, end: at });
  return tokens;
}

/** A whole number as GLSL spells it: `0x1F` counts by sixteens, `037` by eights, `31` by tens. NaN for anything else. */
export const wholeOf = (digits: string) => (/^0[0-7]+$/.test(digits) ? parseInt(digits, 8) : /^(?:0x[\da-f]+|0|[1-9]\d*)$/i.test(digits) ? Number(digits) : NaN);

/** Parts within parts within parts: every engine has to go as deep as the text does, so there is an end to it. */
export const DEEPEST = 400;
export const TOO_DEEP = `More than ${DEEPEST} parts stand within each other here. Give some of them a line of their own`;

/** What to say when a text that stands inside another ends too soon. The compiler then complains of `next`, which its writer never wrote. */
export function missingAtEnd(said: string, next: string, text: string): string | null {
  const [, wanted, found] = /^Expected (.+), found (.+)$/.exec(said) ?? [];
  const last = tokenize(text).findLast(({ kind }) => kind !== 'comment' && kind !== 'end');
  if (found !== next || !last) return null;
  return /^\W+$/.test(wanted) ? `A ${wanted} is missing at the end` : `Something is missing at the end, after ${last.text}`;
}

/** Comments and directives that mean something this compiler would miss by skipping them. */
function checkSkipped({ kind, text, start }: Token, source: string) {
  if (kind === 'directive' && !/^#version 300 es\s*$/.test(text)) throw new ShaderError('#version is the only directive supported', source, start);
  if (kind !== 'comment') return;
  if (text.includes('/*', 2)) throw new ShaderError('WGSL and GLSL end a nested comment in different places', source, start);
  if (text.startsWith('//') && /\\(?:\r?\n|$)/.test(text)) throw new ShaderError('A backslash would continue this comment in GLSL', source, start);
}

/** A reading position in a token stream. Comments are typeset, never parsed. `read`: the tokens, if something has been done with them already. `speak`: puts a complaint into the visitor’s language. */
export function createCursor(source: string, read?: Token[], speak = (words: string) => words) {
  const tokens = read ?? tokenize(source).filter((token) => {
    checkSkipped(token, source);
    return token.kind !== 'comment' && token.kind !== 'directive';
  });
  let index = 0;
  let depth = 0;

  const cursor = {
    get token() {
      return tokens[index];
    },
    /** The one after it. */
    get after() {
      return tokens[Math.min(index + 1, tokens.length - 1)];
    },
    /** End offset of the token before this one: where a finished construct stops. */
    get last() {
      return index ? tokens[index - 1].end : 0;
    },
    next() {
      return tokens[index === tokens.length - 1 ? index : index++];
    },
    is(text: string) {
      return tokens[index].text === text && tokens[index].kind !== 'number';
    },
    /** Consumes the token if it is `text`. */
    accept(text: string) {
      if (!cursor.is(text)) return false;
      index++;
      return true;
    },
    expect(text: string) {
      if (!cursor.accept(text)) cursor.fail(`Expected ${text}, found ${tokens[index].text}`);
    },
    name() {
      if (tokens[index].kind !== 'name') cursor.fail(`Expected a name, found ${tokens[index].text}`);
      return tokens[index++].text;
    },
    /** Reads a part that may hold others like itself. */
    within<T>(read: () => T): T {
      if (++depth > DEEPEST) cursor.fail(TOO_DEEP);
      const result = read();
      depth -= 1;
      return result;
    },
    fail(message: string, offset = tokens[index].start): never {
      throw new ShaderError(speak(message), source, offset);
    },
  };
  return cursor;
}

export type Cursor = ReturnType<typeof createCursor>;
