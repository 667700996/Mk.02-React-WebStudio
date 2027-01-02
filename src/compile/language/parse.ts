/**
 * # From text to functions
 *
 * Operators bind as in arithmetic, and as in the chips of this site: `&`, `^` and `|` work on every bit and bind tighter than
 * comparisons. A rule of the optimiser is written in the same language, as two expressions with an arrow between them.
 */

import { createReader, orTooDeep, TextError, valueOf } from '../../ground/text/reading.ts';
import { ARITHMETIC, COMPARISONS, NUMBERS, tokensOf, type Expression, type Operator, type Routine, type Rule, type Statement, type Type } from './syntax.ts';

/** How tightly each operator binds. Those on one level are taken from left to right. */
export const LEVELS: readonly (readonly Operator[])[] = [['or'], ['and'], COMPARISONS, ['|'], ['^'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
const levelOf = new Map(LEVELS.flatMap((operators, level) => operators.map((operator) => [operator as string, level] as const)));
const COMPARING = 2;
const TYPES: readonly string[] = [...NUMBERS, 'bool'];

function readerOf(text: string) {
  const reader = createReader(tokensOf(text));
  const { peek, fail, take, expect, list, pass, name, from } = reader;

  function expression(level = 0): Expression {
    const { at } = peek();
    let left: Expression = level <= COMPARING && take('not') ? { kind: 'not', of: expression(COMPARING), ...from(at) } : unary();
    for (;;) {
      const operator = peek().text as Operator;
      const own = levelOf.get(operator);
      if (own === undefined || own < level) return left;
      pass();
      left = { kind: 'binary', operator, left, right: expression(own + 1), ...from(at) };
      if (own === COMPARING && levelOf.get(peek().text) === COMPARING) throw new TextError('Comparisons cannot be chained. Say both, with “and” between them.', peek());
    }
  }

  function unary(): Expression {
    const { at } = peek();
    if (take('-')) return { kind: 'minus', of: unary(), ...from(at) };
    if (take('~')) return { kind: 'flip', of: unary(), ...from(at) };
    return primary();
  }

  function primary(): Expression {
    const { at, kind, text: word } = peek();
    if (kind === 'number') return { kind, value: valueOf(pass().text), ...from(at) };
    if (take('true') || take('false')) return { kind: 'truth', value: word === 'true', ...from(at) };
    if (take('(')) {
      const inside = expression();
      expect(')');
      return { ...inside, ...from(at) };
    }
    if (take('if')) return choice(at);
    const called = name('A value');
    return take('(') ? { kind: 'call', name: called, inputs: list(')', expression), ...from(at) } : { kind: 'name', name: called, ...from(at) };
  }

  /** As a value, an `if` needs both sides, and each of them is one expression. */
  function choice(at: number): Expression {
    const side = () => {
      expect('{');
      const value = expression();
      expect('}');
      return value;
    };
    const condition = expression();
    const yes = side();
    expect('else');
    const begin = peek().at;
    const no = take('if') ? choice(begin) : side();
    return { kind: 'if', condition, yes, no, ...from(at) };
  }

  function typeHere(): Type {
    const { text: word } = peek();
    if (!TYPES.includes(word)) fail(`A type (${TYPES.join(', ')})`);
    pass();
    return word as Type;
  }

  return { ...reader, expression, typeHere };
}

export function parse(text: string): Routine[] {
  const { peek, last, fail, take, expect, list, pass, name, from, expression, typeHere } = readerOf(text);

  function block(): Statement[] {
    expect('{');
    const found: Statement[] = [];
    while (!take('}')) found.push(statement());
    return found;
  }

  function statement(): Statement {
    const { at, kind, text: word } = peek();
    if (kind === 'name') {
      const called = name('A name');
      return { kind: 'set', name: called, value: given(called, at), ...from(at) };
    }
    const closed = <T>(value: T): T => {
      expect(';');
      return value;
    };
    if (take('let') || take('var')) {
      const called = name('A name');
      const type = take(':') ? typeHere() : null;
      expect('=');
      return { kind: 'let', name: called, type, value: closed(expression()), canChange: word === 'var', ...from(at) };
    }
    if (take('if')) return conditional(at);
    if (take('while')) return { kind: 'while', condition: expression(), body: block(), ...from(at) };
    if (take('for')) {
      const called = name('A name');
      expect('in');
      const begin = expression();
      expect('..');
      return { kind: 'for', name: called, from: begin, to: expression(), body: block(), ...from(at) };
    }
    if (take('return')) return { kind: 'return', value: closed(expression()), ...from(at) };
    if (take('check')) return { kind: 'check', condition: closed(expression()), ...from(at) };
    if (take('block')) return { kind: 'block', name: name('The name of the block'), body: block(), ...from(at) };
    if (take('leave')) return { kind: 'leave', name: closed(name('The name of a block')), ...from(at) };
    if (take('break') || take('continue') || take('stop')) return closed({ kind: word as 'break' | 'continue' | 'stop', ...from(at) });
    return fail('A statement');
  }

  /** The new value of something, with the old one in it if the sign says so, as `+=` does. */
  function given(called: string, at: number): Expression {
    const old: Expression = { kind: 'name', name: called, ...from(at) };
    const operator = ARITHMETIC.find((each) => peek().text === `${each}=`);
    if (operator) pass();
    else expect('=');
    const value = expression();
    expect(';');
    return operator ? { kind: 'binary', operator, left: old, right: value, at, end: value.end } : value;
  }

  function conditional(at: number): Statement {
    const condition = expression();
    const yes = block();
    const isElse = take('else');
    const begin = peek().at;
    const no = !isElse ? [] : take('if') ? [conditional(begin)] : block();
    return { kind: 'if', condition, yes, no, ...from(at) };
  }

  function routine(): Routine {
    const { at } = last();
    const called = name('The name of the function');
    expect('(');
    const inputs = list(')', () => {
      const begin = peek().at;
      const input = name('A name');
      expect(':');
      return { name: input, type: typeHere(), ...from(begin) };
    });
    expect('->');
    return { name: called, inputs, result: typeHere(), body: block(), ...from(at) };
  }

  return orTooDeep(() => {
    const found: Routine[] = [];
    while (peek().kind !== 'end') {
      if (!take('fn')) fail('“fn”');
      found.push(routine());
    }
    return found;
  }, peek);
}

/** Reads one rule, such as `x * 2 => x + x`, with a condition behind `if` where it needs one. */
export function parseRule(text: string): Rule {
  const { peek, fail, take, expect, from, expression } = readerOf(text);
  return orTooDeep(() => {
    const pattern = expression();
    expect('=>');
    const rule: Rule = { from: pattern, to: expression(), when: take('if') ? expression() : null, ...from(0) };
    return peek().kind === 'end' ? rule : fail('The end of the rule');
  }, peek);
}
