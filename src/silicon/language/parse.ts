/**
 * # From text to chips
 *
 * Reads a text from left to right and never goes back. Operators bind as in arithmetic. `&`, `^` and `|` work on every bit and bind
 * tighter than comparisons, unlike in C. `and`, `or`, `not` and `implies` join questions that have yes or no for an answer, and bind less
 * tightly than those. Where the text cannot go on as it does, the message says what was expected there.
 */

import { CircuitError, orTooDeep, type Chip, type Expression, type Operator, type Port, type Program, type Span, type Statement, type Target } from './syntax.ts';
import { tokensOf, valueOf, type Token } from './tokens.ts';

/** How tightly each operator binds. Those on one level are taken from left to right. */
const LEVELS: readonly (readonly Operator[])[] = [['implies'], ['or'], ['and'], ['==', '!=', '<', '<=', '>', '>='], ['|'], ['^'], ['&'], ['<<', '>>', '>>>'], ['+', '-'], ['*', '/', '%']];
const levelOf = new Map(LEVELS.flatMap((operators, level) => operators.map((operator) => [operator as string, level] as const)));
const COMPARISONS = 3;
/** Patterns of a `match` are kept apart by a bar, so inside one it does not mean *or*. */
const ABOVE_BAR = COMPARISONS + 2;

export function parse(text: string): Program {
  const tokens = tokensOf(text);
  let next = 0;
  /** Inside `<…>` a closing bracket ends the list and compares nothing. */
  let angled = false;

  const peek = () => tokens[next];
  const last = () => tokens[next - 1];
  const spell = ({ kind, text: spelt }: Token) => (kind === 'end' ? 'the text ends' : `there is “${spelt}”`);
  const fail = (expected: string): never => {
    throw new CircuitError(`${expected} was expected here, but ${spell(peek())}.`, peek().kind === 'end' && next ? last() : peek());
  };
  const meets = (sign: string) => peek().text === sign && peek().kind !== 'end';
  const take = (sign: string) => meets(sign) && Boolean((next += 1));
  const expect = (sign: string) => {
    if (!take(sign)) fail(`“${sign}”`);
  };
  const name = (what: string): string => {
    if (peek().kind !== 'name') fail(what);
    return tokens[next++].text;
  };
  const from = (at: number): Span => ({ at, end: last().end });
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

  function expression(level = 0): Expression {
    const { at } = peek();
    let left: Expression = level <= COMPARISONS && take('not') ? { kind: 'not', asked: true, of: expression(COMPARISONS), ...from(at) } : unary();
    for (;;) {
      const operator = peek().text as Operator;
      const own = levelOf.get(operator);
      if (own === undefined || own < level || (angled && operator === '>')) return left;
      next += 1;
      // “If this, then if that, then …”: only here the right side comes first.
      const right = expression(operator === 'implies' ? own : own + 1);
      left = { kind: 'binary', operator, left, right, ...from(at) };
      if (own === COMPARISONS && levelOf.get(peek().text) === COMPARISONS && !(angled && meets('>'))) {
        throw new CircuitError('Comparisons cannot be chained. Say both, with “and” between them.', peek());
      }
    }
  }

  function unary(): Expression {
    const { at } = peek();
    if (take('~')) return { kind: 'not', asked: false, of: unary(), ...from(at) };
    if (take('-')) return { kind: 'minus', of: unary(), ...from(at) };
    let whole = primary();
    for (;;) {
      if (take('[')) {
        const [high, low] = range();
        whole = { kind: 'part', of: whole, high, low, ...from(at) };
      } else if (take('.')) whole = { kind: 'output', of: whole, name: name('The name of an output'), ...from(at) };
      else return whole;
    }
  }

  /** What stands in square brackets behind something, with the closing one. */
  function range(): [Expression, Expression | null] {
    return free(() => {
      const high = expression();
      const low = take(':') ? expression() : null;
      expect(']');
      return [high, low];
    });
  }

  /** Between brackets of another kind, `>` compares again. */
  function free<T>(inside: () => T): T {
    const before = angled;
    angled = false;
    const found = inside();
    angled = before;
    return found;
  }

  function primary(): Expression {
    const token = peek();
    const { at } = token;
    if (token.kind === 'number') {
      next += 1;
      return { kind: 'number', value: valueOf(token.text), ...from(at) };
    }
    if (take('(')) return free(() => {
      const inside = expression();
      expect(')');
      return { ...inside, ...from(at) };
    });
    if (take('[')) return free(() => ({ kind: 'join', parts: list(']', expression), ...from(at) }));
    if (take('if')) return free(() => choice(at));
    if (take('match')) return free(() => matching(at));
    const called = name('A value');
    const sizes = meets('<') && opensSizes() ? sizesHere() : [];
    if (!sizes.length && !meets('(')) return { kind: 'name', name: called, ...from(at) };
    expect('(');
    const inputs = free(() => list(')', expression));
    return { kind: 'call', name: called, sizes, inputs, ...from(at) };
  }

  /** Whether `<` begins a list of sizes: then a bracket for the inputs follows the `>` that closes it. */
  function opensSizes(): boolean {
    let depth = 0;
    for (let i = next; i < tokens.length; i++) {
      const { text: sign } = tokens[i];
      if (sign === '(' || sign === '[') depth += 1;
      else if (sign === ')' || sign === ']') depth -= 1;
      if (depth < 0 || sign === ';' || sign === '{' || sign === '}') return false;
      if (depth === 0 && sign === '>') return tokens[i + 1].text === '(';
    }
    return false;
  }

  function sizesHere(): Expression[] {
    expect('<');
    const before = angled;
    angled = true;
    const sizes = list('>', expression);
    angled = before;
    return sizes;
  }

  function choice(at: number): Expression {
    const condition = expression();
    expect('{');
    const yes = expression();
    expect('}');
    if (!take('else')) fail('“else”, because a value is needed in either case,');
    const begin = peek().at;
    if (take('if')) return { kind: 'if', condition, yes, no: choice(begin), ...from(at) };
    expect('{');
    const no = expression();
    expect('}');
    return { kind: 'if', condition, yes, no, ...from(at) };
  }

  function matching(at: number): Expression {
    const on = expression();
    expect('{');
    const cases: { patterns: Expression[]; value: Expression }[] = [];
    let otherwise: Expression | null = null;
    list('}', () => {
      if (otherwise) fail('The end, as “_” takes all that is left,');
      if (take('_')) {
        expect('=>');
        otherwise = expression();
        return;
      }
      const patterns = [expression(ABOVE_BAR)];
      while (take('|')) patterns.push(expression(ABOVE_BAR));
      expect('=>');
      cases.push({ patterns, value: expression() });
    });
    return { kind: 'match', on, cases, otherwise, ...from(at) };
  }

  function block(): Statement[] {
    expect('{');
    const body: Statement[] = [];
    while (!meets('}')) body.push(statement());
    expect('}');
    return body;
  }

  function given(at: number): Extract<Statement, { kind: 'let' }> {
    const called = name('A name');
    expect('=');
    const value = expression();
    expect(';');
    return { kind: 'let', name: called, value, ...from(at) };
  }

  function statement(): Statement {
    const { at, text: word } = peek();
    if (peek().kind === 'name') {
      const target = targetHere();
      const later = take('<-');
      if (!later && !take('=')) fail('“=” or “<-”');
      const value = expression();
      expect(';');
      return { kind: 'give', target, value, later, ...from(at) };
    }
    if (peek().kind !== 'word') fail('A statement');
    next += 1;
    switch (word) {
      case 'let': return given(at);
      case 'wire':
      case 'reg': {
        const called = name('A name');
        expect(':');
        const width = expression();
        const start = word === 'reg' && take('=') ? expression() : null;
        expect(';');
        return word === 'wire' ? { kind: word, name: called, width, ...from(at) } : { kind: word, name: called, width, start, ...from(at) };
      }
      case 'memory': {
        const called = name('A name');
        expect(':');
        const cells = expression();
        expect('of');
        const width = expression();
        expect(';');
        return { kind: 'memory', name: called, cells, width, ...from(at) };
      }
      case 'if': return conditional(at);
      case 'for': {
        const called = name('A name');
        expect('in');
        const begin = expression();
        expect('..');
        const to = expression();
        return { kind: 'for', name: called, from: begin, to, body: block(), ...from(at) };
      }
      case 'always':
      case 'never':
      case 'assume': {
        const value = expression();
        expect(';');
        return { kind: 'claim', mode: word, value, ...from(at) };
      }
      default:
        next -= 1;
        return fail('A statement');
    }
  }

  function conditional(at: number): Statement {
    const condition = expression();
    const yes = block();
    let no: Statement[] = [];
    if (take('else')) {
      const begin = peek().at;
      no = take('if') ? [conditional(begin)] : block();
    }
    return { kind: 'when', condition, yes, no, ...from(at) };
  }

  function targetHere(): Target {
    const { at } = peek();
    const called = name('A name');
    const [high, low] = take('[') ? range() : [null, null];
    return { name: called, high, low, ...from(at) };
  }

  /** One bit wide unless it says otherwise. */
  function port(): Port {
    const { at } = peek();
    const called = name('A name');
    const width: Expression = take(':') ? expression() : { kind: 'number', value: 1n, ...from(at) };
    return { name: called, width, ...from(at) };
  }

  function chip(): Chip {
    const { at } = last();
    const called = name('The name of the chip');
    const sizes = take('<') ? list('>', () => {
      const begin = peek().at;
      const size = name('The name of a size');
      angled = true;
      const usual = take('=') ? expression() : null;
      angled = false;
      return { name: size, usual, ...from(begin) };
    }) : [];
    expect('(');
    const inputs = list(')', port);
    expect('->');
    expect('(');
    const outputs = list(')', port);
    return { name: called, sizes, inputs, outputs, body: block(), ...from(at) };
  }

  return orTooDeep(() => {
    const program: Program = { constants: [], chips: [] };
    while (peek().kind !== 'end') {
      const { at } = peek();
      if (take('let')) program.constants.push(given(at));
      else if (take('chip')) program.chips.push(chip());
      else fail('“chip” or “let”');
    }
    return program;
  }, peek);
}
