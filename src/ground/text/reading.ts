/**
 * # Reading a text from left to right
 *
 * What the small languages of this site have in common. A text is cut into names, numbers and signs, and every piece keeps its place, so
 * that whatever is found out about it later can be shown where it stands. Then it is gone through once and never backwards. Where it
 * cannot go on as it does, the message says what was expected there.
 */

/** From one character of the text up to another. */
export type Span = { at: number; end: number };

export type Token = Span & { kind: 'name' | 'word' | 'number' | 'sign' | 'end'; text: string };

/** What is wrong with a text, and where. */
export class TextError extends Error {
  readonly at: number;
  readonly end: number;
  constructor(message: string, { at, end }: Span) {
    super(message);
    this.at = at;
    this.end = end;
  }
}

/** The only way to find out how deep one can go here is to go too far. `place` says where that was. */
export function orTooDeep<T>(work: () => T, place: () => Span): T {
  try {
    return work();
  } catch (error) {
    if (error instanceof RangeError) throw new TextError('This is too long or nested too deep to be read.', place());
    throw error;
  }
}

/**
 * Something that cuts texts into tokens, for a language with these words and signs. Of the signs, longer ones have to stand first.
 * Comments and spaces are passed over.
 */
export function createCutter(words: ReadonlySet<string>, signs: readonly string[]) {
  const sign = signs.map((each) => each.replace(/[^\w]/g, '\\$&')).join('|');
  const pattern = new RegExp(`(\\s+|//[^\\n]*)|([A-Za-z][A-Za-z0-9_]*)|(0x[0-9a-fA-F_]+|0b[01_]+|[0-9][0-9_]*)|(${sign})`, 'y');
  return (text: string): Token[] => {
    const tokens: Token[] = [];
    pattern.lastIndex = 0;
    for (let at = 0; at < text.length; at = pattern.lastIndex) {
      const found = pattern.exec(text);
      if (!found) {
        const unknown = String.fromCodePoint(text.codePointAt(at)!);
        throw new TextError(`“${unknown}” means nothing here.`, { at, end: at + unknown.length });
      }
      const [all, passed, name, number] = found;
      if (passed !== undefined) continue;
      const kind = name ? (words.has(name) ? 'word' : 'name') : number ? 'number' : 'sign';
      const end = at + all.length;
      if (kind === 'number' && /[A-Za-z0-9_]/.test(text[end] ?? '')) throw new TextError('A number cannot go on with letters.', { at, end: end + 1 });
      tokens.push({ kind, text: all, at, end });
    }
    return [...tokens, { kind: 'end', text: '', at: text.length, end: text.length }];
  };
}

export const valueOf = (number: string): bigint => BigInt(number.replaceAll('_', ''));

/** A place in a text that moves on, with all that is needed to say what should stand there. */
export function createReader(tokens: readonly Token[]) {
  let next = 0;
  const peek = (ahead = 0) => tokens[next + ahead];
  const last = () => tokens[next - 1];
  const spell = ({ kind, text }: Token) => (kind === 'end' ? 'the text ends' : `there is “${text}”`);
  const fail = (expected: string): never => {
    throw new TextError(`${expected} was expected here, but ${spell(peek())}.`, peek().kind === 'end' && next ? last() : peek());
  };
  const meets = (sign: string) => peek().text === sign && peek().kind !== 'end';
  const take = (sign: string) => meets(sign) && Boolean((next += 1));
  const expect = (sign: string) => {
    if (!take(sign)) fail(`“${sign}”`);
  };

  /** Things with commas between them, and one after the last if you like. */
  function list<T>(closing: string, one: () => T): T[] {
    const found: T[] = [];
    while (!meets(closing)) {
      found.push(one());
      if (!take(',')) break;
    }
    expect(closing);
    return found;
  }

  return {
    peek,
    last,
    fail,
    meets,
    take,
    expect,
    list,
    /** Whatever stands here, and on to the next. */
    pass: (): Token => tokens[next++],
    name(what: string): string {
      if (peek().kind !== 'name') fail(what);
      return tokens[next++].text;
    },
    from: (at: number): Span => ({ at, end: last().end }),
  };
}
