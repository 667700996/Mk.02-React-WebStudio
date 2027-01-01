/**
 * # A place in the text
 *
 * The parser reads a program from left to right and mostly knows from one token what comes. In a few places it cannot. `(a, b)` may be the
 * beginning of a function, `f<a>(b)` two comparisons. There it tries one reading, and if that leads nowhere it goes back and takes the
 * other. A place where a try has failed is kept in mind, because brackets can stand in brackets, and without that every level would double
 * the work.
 *
 * What the parser makes of a text is written down as it goes: the tokens in the order in which they were used, each of the kind that it
 * turned out to be.
 */

import { createLexer, SourceError, type Fail, type Token } from './lexer.ts';
import type {
  ArrowFunctionExpression, BlockStatement, Binding, ClassParts, Declaration, Expression, FunctionExpression, Identifier, IndexSignature,
  JSXElement, JSXFragment, Key, Literal, Parameter, Signature, Statement, TemplateElement, Type, TypeMember, TypeParameter,
} from './syntax.ts';

/** What the parts of the parser do for each other. */
export type Grammar = {
  identifier(): Identifier;
  /** Any word at all, as behind a point. */
  word(): Identifier;
  literal(): Literal;
  template<T>(inner: () => T): { quasis: TemplateElement[]; inner: T[] };
  key(): { key: Key; computed: boolean };

  expression(): Expression;
  /** An expression without a comma. `inChoice`: between ? and :, where a colon behind brackets may not be the type of a function. */
  assignment(inChoice?: boolean): Expression;
  callee(): Expression;
  object(): Extract<Expression, { type: 'ObjectExpression' }>;
  jsx(isInside: boolean): JSXElement | JSXFragment;

  binding(): Binding & { annotation: Type | null };
  /** A name or a pattern, with what it is when nothing is given. */
  element(): Binding;
  toPattern(from: Expression): Binding;

  parameters(): Parameter[];
  arrow(inChoice: boolean): ArrowFunctionExpression | null;
  arrowFrom(name: Identifier, inChoice: boolean): ArrowFunctionExpression;
  /** From the type parameters on. The body may be missing if `isBare`. */
  callable(isAsync: boolean, isGenerator: boolean, isBare: boolean): Signature & { body: BlockStatement | null };
  method(isAsync: boolean, isGenerator: boolean, isBare: boolean): FunctionExpression;
  classParts(): ClassParts;

  statement(isTop?: boolean): Statement;
  statements(isTop?: boolean): Statement[];
  block(): BlockStatement;
  variables(declare: boolean, isHead?: boolean): Extract<Declaration, { type: 'VariableDeclaration' }>;
  /** Null when what stands here declares nothing. Only a default needs no name. */
  declaration(isDefault?: boolean): Declaration | null;
  functionDeclaration(at: number, declare: boolean, isDefault?: boolean): Extract<Declaration, { type: 'FunctionDeclaration' }>;
  classDeclaration(at: number, declare: boolean, isDefault?: boolean): Extract<Declaration, { type: 'ClassDeclaration' }>;
  imported(): Statement;
  exported(): Statement;

  type(): Type;
  /** `: T`, if it is there. */
  annotation(): Type | null;
  returnType(): Type | null;
  typeParameters(): TypeParameter[];
  typeArguments(): Type[];
  /** The named types that a class or an interface says it is like. */
  promises(): Type[];
  members(): TypeMember[];
  isIndex(): boolean;
  index(at: number): IndexSignature;
};

/** Thrown while something is only tried. It carries nothing, so that a wrong guess costs little. */
const NO = { name: 'Not this way' };

/** What a module, which is always strict, keeps for itself although it looks like a name. */
const RESERVED = new Set('await yield let static implements interface package private protected public'.split(' '));
const KEYS: ReadonlySet<Token['kind']> = new Set(['name', 'keyword', 'private', 'string', 'number', 'bigint'] as const);

export type Cursor = ReturnType<typeof createCursor>;

/** `jsx`: whether < before an expression opens a tag. */
export function createCursor(source: string, jsx: boolean) {
  const tokens: Token[] = [];
  const refused = new Set<number>();
  /** Where an object gave a name a default, which makes sense only once the object turns out to be a pattern. */
  const defaults: number[] = [];
  /** What the words around allow. `in` divides the head of a loop, and `conditional` types end before a question mark. */
  const mode = { in: true, async: true, generator: false, conditional: true, ambient: false };
  let tries = 0;
  const failAt: Fail = (words, at) => {
    throw tries ? NO : new SourceError(words, source, at);
  };
  const lexer = createLexer(source, failAt);

  function mark(): () => void {
    const { token, last } = cursor;
    const { kind } = token;
    const sizes = [tokens.length, lexer.comments.length, defaults.length];
    const before = { ...mode };
    return () => {
      Object.assign(mode, before);
      Object.assign(cursor, { token, last });
      token.kind = kind;
      [tokens.length, lexer.comments.length, defaults.length] = sizes;
    };
  }

  const cursor = {
    source,
    jsx,
    tokens,
    comments: lexer.comments,
    mode,
    defaults,
    token: lexer.read(0),
    /** Where the token before this one ends. */
    last: 0,
    /** The expression that was last seen in brackets. */
    bracketed: null as Expression | null,

    fail(words: string, at?: number): never {
      return failAt(words, at ?? cursor.token.at);
    },
    found: (): string => (cursor.token.kind === 'end' ? 'the end' : source.slice(cursor.token.at, cursor.token.end).slice(0, 40)),

    /** Goes on by one token. `value`: to the value of an attribute. */
    next(value = false): Token {
      const { token } = cursor;
      if (token.kind === 'end') return token;
      tokens.push(token);
      cursor.last = token.end;
      cursor.token = lexer.read(token.end, value);
      return token;
    },
    /** Goes on to what stands between two tags. */
    nextChild(): void {
      tokens.push(cursor.token);
      cursor.last = cursor.token.end;
      cursor.token = lexer.child(cursor.last);
    },
    is(text: string): boolean {
      const { token } = cursor;
      return token.text === text && (token.kind !== 'name' || token.end - token.at === text.length);
    },
    /** Takes the token if it is `text`. A word that is asked for in this way is a keyword here. */
    accept(text: string): boolean {
      if (!cursor.is(text)) return false;
      if (cursor.token.kind === 'name') cursor.token.kind = 'keyword';
      cursor.next();
      return true;
    },
    expect(text: string): void {
      if (!cursor.accept(text)) cursor.fail(`Expected ${text}, found ${cursor.found()}`);
    },
    /** The token after this one, as far as it can be read without knowing better. */
    ahead(): Token {
      const { length } = lexer.comments;
      const token = lexer.read(cursor.token.end);
      lexer.comments.length = length;
      return token;
    },
    /** Whether a word is only said about a key that follows. `mayBreak`: also when that stands on the next line. */
    isModifier(mayBreak = false): boolean {
      if (cursor.token.kind !== 'name') return false;
      const { kind, text, broken } = cursor.ahead();
      const isKey = KEYS.has(kind) || text === '[' || (text === '*' && !cursor.is('get') && !cursor.is('set'));
      return isKey && (mayBreak || !broken);
    },
    isName: (): boolean => cursor.token.kind === 'name' && !RESERVED.has(cursor.token.text),

    /** Ends a statement: by a semicolon, or because nothing else can follow. */
    semicolon(): void {
      if (cursor.accept(';') || cursor.token.broken || cursor.token.kind === 'end' || cursor.is('}')) return;
      cursor.fail(`Expected the end of the statement, found ${cursor.found()}`);
    },

    /** Reads the token at hand once more, as something else. */
    reread: {
      pattern: (): Token => (cursor.token = lexer.pattern(cursor.token)),
      template: (): Token => (cursor.token = lexer.template(cursor.token.at, cursor.token.broken)),
      wider: (): Token => (cursor.token = lexer.wider(cursor.token)),
      tagName: (kind: 'tag' | 'attribute'): Token => (cursor.token = lexer.tagName(cursor.token, kind)),
      /** `f<<T>(x: T) => void>` begins with two signs that were read as one. */
      narrower: (): Token => (cursor.token = { ...cursor.token, text: '<', end: cursor.token.at + 1 }),
    },

    /** One way to read what follows, or null if it cannot be read like that. */
    attempt<T>(read: () => T): T | null {
      const { at } = cursor.token;
      if (refused.has(at)) return null;
      const back = mark();
      tries += 1;
      try {
        return read();
      } catch (error) {
        if (error !== NO) throw error;
        back();
        refused.add(at);
        return null;
      } finally {
        tries -= 1;
      }
    },
    /** Looks further ahead without going there. */
    foresee(test: () => boolean): boolean {
      const back = mark();
      tries += 1;
      try {
        return test();
      } catch (error) {
        if (error !== NO) throw error;
        return false;
      } finally {
        tries -= 1;
        back();
      }
    },

    within<T>(change: Partial<typeof mode>, read: () => T): T {
      const before = { ...mode };
      Object.assign(mode, change);
      const result = read();
      Object.assign(mode, before);
      return result;
    },
    /** What stands between two signs, with commas. The last one may have a comma as well. */
    list<T>(open: string, close: string, member: () => T): T[] {
      if (!mode.in) return cursor.within({ in: true }, () => cursor.list(open, close, member));
      const members: T[] = [];
      cursor.expect(open);
      while (!cursor.is(close)) {
        members.push(member());
        if (!cursor.is(close)) cursor.expect(',');
      }
      cursor.expect(close);
      return members;
    },
  };
  return cursor;
}
