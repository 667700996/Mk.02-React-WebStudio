/**
 * # Cutting a program into words
 *
 * TypeScript cannot be cut into tokens by itself. After `x` a slash divides, after `=` it begins a pattern. A brace may end a block or go
 * on with a template, and in `Array<Set<T>>` two signs stand where elsewhere one would. So this lexer goes only one token at a time and
 * is told by the parser what may come next. Where both readings are possible it takes the shorter one, and the parser asks again.
 *
 * It keeps nothing but the comments it came by. All else that it needs is an offset into the text, so the parser may go back as often as
 * it likes. Every token knows where it stands, and what is between two tokens is space or a comment, never something that got lost.
 */

export type Kind =
  | 'name' | 'private' | 'keyword' | 'number' | 'bigint' | 'string' | 'template' | 'pattern' | 'sign'
  /** What stands between the tags of JSX, and the names in its tags. */
  | 'text' | 'tag' | 'attribute'
  | 'end';

export type Token = {
  /** Words that are only sometimes keywords begin as names. The parser says so when it takes one for a keyword. */
  kind: Kind;
  /** The word or the sign, and nothing for all other kinds. */
  text: string;
  at: number;
  end: number;
  /** Whether a line ends between this token and the one before. */
  broken: boolean;
};

/** A mistake in a program, or a part of the language that is not read here, and where. */
export class SourceError extends Error {
  readonly at: number;
  /** What is wrong, without the place. */
  readonly reason: string;
  constructor(words: string, source: string, at: number) {
    const before = source.slice(0, at).split(/\r\n|[\n\r\u{2028}\u{2029}]/u);
    super(`${before.length}:${before[before.length - 1].length + 1} ${words}`);
    this.at = at;
    this.reason = words;
  }
}

export type Fail = (words: string, at: number) => never;

const KEYWORDS = new Set((
  'break case catch class const continue debugger default delete do else enum export extends false finally for function if import in ' +
  'instanceof new null return super switch this throw true try typeof var void while with'
).split(' '));

const SIGNS = (
  '>>>= ... === !== **= <<= >>= >>> &&= ||= ??= => == != <= >= ++ -- ** << >> && || ?? ?. += -= *= /= %= &= |= ^= ' +
  '{ } ( ) [ ] ; , < > + - * / % & | ^ ! ~ ? : = . @'
).split(' ');
/** By the code of the first character, the longest first. */
const SIGNS_FROM: readonly string[][] = Array.from({ length: 128 }, (_, code) => SIGNS.filter((sign) => sign.charCodeAt(0) === code));

const [SPACE, BREAK, WORD, DIGIT] = [1, 2, 4, 8];
const CLASSES = Uint8Array.from({ length: 128 }, (_, code) => {
  const sign = String.fromCharCode(code);
  if (/[\n\r]/.test(sign)) return BREAK;
  if (/\s/.test(sign)) return SPACE;
  return /\d/.test(sign) ? WORD | DIGIT : /[\w$]/.test(sign) ? WORD : 0;
});

const LINE_END = /[\n\r\u{2028}\u{2029}]|$/gu;
/** Digits, with a line between any two of them. */
const digits = (of: string) => `[${of}]+(?:_[${of}]+)*`;
const WHOLE = `(?:0|[1-9](?:_?\\d)*)`;
const NUMBER = new RegExp(
  `0[xX]${digits('\\da-fA-F')}n?|0[oO]${digits('0-7')}n?|0[bB]${digits('01')}n?|${WHOLE}n|` +
    `(?:${WHOLE}(?:\\.(?:${digits('\\d')})?)?|\\.${digits('\\d')})(?:[eE][+-]?${digits('\\d')})?`,
  'y',
);
const PATTERN = /\/(?![*/])(?:\\.|\[(?:\\.|[^\\\]\n\r\u{2028}\u{2029}])*\]|[^\\/[\n\r\u{2028}\u{2029}])+\/[$_\p{ID_Continue}]*/yu;
const SPELT_OUT = String.raw`\\u(?:[\da-fA-F]{4}|\{[\da-fA-F]+\})`;
const ANY_WORD = new RegExp(String.raw`(?:[$_\p{ID_Start}]|${SPELT_OUT})(?:[$_\u{200c}\u{200d}\p{ID_Continue}]|${SPELT_OUT})*`, 'yu');
const TAG_NAME = /[$_\p{ID_Continue}\-]+/yu;

/** Where the first match from an offset on ends, or -1. */
function matched(rule: RegExp, source: string, at: number): number {
  rule.lastIndex = at;
  return rule.test(source) ? rule.lastIndex : -1;
}

const ESCAPE = /\\(?:u\{([\da-fA-F]+)\}|u([\da-fA-F]{4})|x([\da-fA-F]{2})|(0)(?!\d)|(\r\n|[^]))/g;
const ESCAPED: Record<string, string> = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };

/** What a text stands for, or null if one of its escapes means nothing. */
export function cooked(raw: string): string | null {
  if (!raw.includes('\\')) return raw;
  let isSound = true;
  const text = raw.replace(ESCAPE, (_, long?: string, short?: string, byte?: string, zero?: string, other = '') => {
    if (zero) return '\0';
    const code = parseInt(long ?? short ?? byte ?? '', 16);
    if (code <= 0x10ffff) return String.fromCodePoint(code);
    if (!other || /[\dux]/.test(other)) isSound = false;
    return /[\n\r\u{2028}\u{2029}]/u.test(other) ? '' : (ESCAPED[other] ?? other);
  });
  return isSound ? text : null;
}

export function createLexer(source: string, fail: Fail) {
  const comments: { at: number; end: number }[] = [];
  const between = (at: number, end: number, kind: Kind, broken = false): Token => ({ kind, text: '', at, end, broken });
  const classAt = (at: number) => {
    const code = source.charCodeAt(at);
    if (!(code > 127)) return CLASSES[code];
    return /[\u{2028}\u{2029}]/u.test(source[at]) ? BREAK : /\s/.test(source[at]) ? SPACE : 0;
  };

  /** Where a comment ends that begins here, or -1. */
  function commentEnd(at: number): number {
    if (source.startsWith('/*', at)) {
      const close = source.indexOf('*/', at + 2);
      return close < 0 ? fail('This comment is never closed', at) : close + 2;
    }
    if (!source.startsWith('//', at) && !(at === 0 && source.startsWith('#!'))) return -1;
    LINE_END.lastIndex = at;
    return LINE_END.exec(source)!.index;
  }

  function word(at: number, broken: boolean): Token {
    let end = at;
    while (CLASSES[source.charCodeAt(end)] & WORD) end++;
    const code = source.charCodeAt(end);
    if (end > at && ((code !== 92 && !(code > 127)) || matched(ANY_WORD, source, at) === end)) {
      const text = source.slice(at, end);
      return { kind: KEYWORDS.has(text) ? 'keyword' : 'name', text, at, end, broken };
    }
    end = matched(ANY_WORD, source, at);
    if (end < 0) fail(`${[...source.slice(at, at + 2)][0] ?? 'The end'} has no meaning here`, at);
    const text = cooked(source.slice(at, end));
    if (text === null || matched(ANY_WORD, text, 0) !== text.length) return fail('No name can hold this character', at);
    if (KEYWORDS.has(text)) fail(`${text} is a word of the language, in whatever way it is written`, at);
    return { kind: 'name', text, at, end, broken };
  }

  function number(at: number, broken: boolean): Token {
    const end = matched(NUMBER, source, at);
    if (end < 0 || CLASSES[source.charCodeAt(end)] & WORD || source[end] === '\\') fail('This is no way to write a number', at);
    return between(at, end, source[end - 1] === 'n' ? 'bigint' : 'number', broken);
  }

  function string(at: number, broken: boolean): Token {
    const quote = source.charCodeAt(at);
    let end = at + 1;
    for (let code = source.charCodeAt(end); code !== quote; code = source.charCodeAt(end)) {
      if (code === 10 || code === 13 || end >= source.length) fail('This text is never closed', at);
      // A line that ends in a backslash goes on in the next, and Windows ends it with two characters.
      end += code === 92 ? (source.startsWith('\r\n', end + 1) ? 3 : 2) : 1;
    }
    return between(at, end + 1, 'string', broken);
  }

  /** From \` or } up to the next \${ or the end of the template. */
  function template(at: number, broken: boolean): Token {
    for (let end = at + 1; end < source.length; end++) {
      const code = source.charCodeAt(end);
      if (code === 92) end++;
      else if (code === 96) return between(at, end + 1, 'template', broken);
      else if (code === 36 && source.charCodeAt(end + 1) === 123) return between(at, end + 2, 'template', broken);
    }
    return fail('This template is never closed', at);
  }

  return {
    comments,
    template,

    /** The next token from an offset on. As the `value` of an attribute, a quoted text knows no escapes and may go over several lines. */
    read(from: number, value = false): Token {
      let at = from;
      let broken = false;
      for (;;) {
        const is = classAt(at);
        if (is & (SPACE | BREAK)) {
          if (is === BREAK) broken = true;
          at++;
          continue;
        }
        const end = commentEnd(at);
        if (end < 0) break;
        comments.push({ at, end });
        if (matched(LINE_END, source, at) < end) broken = true;
        at = end;
      }
      if (at >= source.length) return between(source.length, source.length, 'end', broken);
      const code = source.charCodeAt(at);
      const is = CLASSES[code];
      if (is === WORD) return word(at, broken);
      if (is & DIGIT || (code === 46 && CLASSES[source.charCodeAt(at + 1)] & DIGIT)) return number(at, broken);
      if (code === 34 || code === 39) {
        if (!value) return string(at, broken);
        const close = source.indexOf(source[at], at + 1);
        return close < 0 ? fail('This text is never closed', at) : between(at, close + 1, 'string', broken);
      }
      if (code === 96) return template(at, broken);
      if (code === 35) {
        if (classAt(at + 1) & DIGIT) fail('A name cannot begin with a digit', at);
        const { text, end } = word(at + 1, false);
        return { kind: 'private', text: `#${text}`, at, end, broken };
      }
      let text = SIGNS_FROM[code]?.find((sign) => source.startsWith(sign, at));
      if (!text) return word(at, broken);
      if (code === 62) text = '>';
      // In `x?.5:1` the point belongs to the number.
      else if (text === '?.' && CLASSES[source.charCodeAt(at + 2)] & DIGIT) text = '?';
      return { kind: 'sign', text, at, end: at + text.length, broken };
    },

    /** What comes next between two tags. */
    child(at: number): Token {
      const text = source.startsWith('</', at) ? '</' : source[at];
      if (text === '</' || text === '<' || text === '{') return { kind: 'sign', text, at, end: at + text.length, broken: false };
      let end = at;
      for (; end < source.length && source[end] !== '<' && source[end] !== '{'; end++) {
        if (source[end] === '>' || source[end] === '}') fail(`Between two tags ${source[end]} is written as {'${source[end]}'}`, end);
      }
      return between(at, end, end > at ? 'text' : 'end');
    },

    pattern({ at, broken }: Token): Token {
      const end = matched(PATTERN, source, at);
      return end < 0 ? fail('This pattern is never closed', at) : between(at, end, 'pattern', broken);
    },

    /** The longest sign that begins with the > at hand. */
    wider({ at, broken }: Token): Token {
      const text = SIGNS_FROM[62].find((sign) => source.startsWith(sign, at))!;
      return { kind: 'sign', text, at, end: at + text.length, broken };
    },

    /** The names in a tag may have hyphens. */
    tagName({ at, broken }: Token, kind: 'tag' | 'attribute'): Token {
      const end = matched(TAG_NAME, source, at);
      return { kind, text: source.slice(at, end), at, end, broken };
    },
  };
}
