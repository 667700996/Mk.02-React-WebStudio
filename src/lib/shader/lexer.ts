/**
 * # Shader lexer
 *
 * GLSL and WGSL spell almost everything the same way, so one lexer serves both. Every token
 * keeps its offsets into the source: they are what later ties a number computed at run time
 * back to the characters that computed it, and what the trace page is typeset from.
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
  ['comment', /\/\/[^\n]*|\/\*[^]*?\*\//y],
  ['directive', /#[^\n]*/y],
  ['number', /(?:0[xX][0-9a-fA-F]+|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?)[iuf]?/y],
  ['name', /[A-Za-z_]\w*/y],
  ['symbol', /\+\+|--|<<=|>>=|->|&&|\|\||[=!<>+\-*/&|^]=|<<|>>|[-+*/%&|^~!<>=(){}[\].,;:?@]/y],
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

/** Comments and directives that mean something this compiler would miss by skipping them. */
function checkSkipped({ kind, text, start }: Token, source: string) {
  if (kind === 'directive' && !/^#version 300 es\s*$/.test(text)) throw new ShaderError('#version is the only directive supported', source, start);
  if (kind !== 'comment') return;
  if (text.includes('/*', 2)) throw new ShaderError('WGSL and GLSL end a nested comment in different places', source, start);
  if (text.startsWith('//') && text.endsWith('\\')) throw new ShaderError('A backslash would continue this comment in GLSL', source, start);
}

/** A reading position in a token stream. Comments are typeset, never parsed. */
export function createCursor(source: string) {
  const tokens = tokenize(source).filter((token) => {
    checkSkipped(token, source);
    return token.kind !== 'comment' && token.kind !== 'directive';
  });
  let index = 0;

  const cursor = {
    get token() {
      return tokens[index];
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
    fail(message: string, offset = tokens[index].start): never {
      throw new ShaderError(message, source, offset);
    },
  };
  return cursor;
}

export type Cursor = ReturnType<typeof createCursor>;
