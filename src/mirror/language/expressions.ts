/**
 * # Expressions
 *
 * Which of two signs binds closer is a matter of a table with eleven rows, and one function reads all of them: it takes whatever binds
 * closer than what stands to the left of it. Below that are the signs before and behind a value, then the long chains of points, brackets
 * and calls, and at the bottom single values.
 *
 * TypeScript has put its own signs in between. `f<a>(b)` is a call if what stands between < and > can be types and what follows could not
 * be the rest of a comparison. That is a guess, but the same one that TypeScript makes.
 */

import type { Cursor, Grammar } from './cursor.ts';
import { isTarget } from './patterns.ts';
import type { Expression, MemberExpression, PrivateIdentifier, Property, SpreadElement, Super } from './syntax.ts';

const ROWS = ['?? ||', '&&', '|', '^', '&', '== != === !==', '< > <= >= instanceof in as satisfies', '<< >> >>>', '+ -', '* / %', '**'];
const LEVELS = new Map(ROWS.flatMap((row, i) => row.split(' ').map((sign) => [sign, i + 1] as const)));
const BEFORE = new Set('! ~ + - typeof void delete'.split(' '));

/** Behind type arguments, what shows that they were none: the next sign goes on with a comparison, or begins a value. */
const GOES_ON = new Set(['<', '>', '+', '-']);
const BEGINS = new Set('{ [ ! ~ ++ -- @ this super null true false function class new delete typeof void import'.split(' '));
const VALUES = new Set(['name', 'private', 'number', 'bigint', 'string', 'template']);

type Shared = 'expression' | 'assignment' | 'callee' | 'object';

export function createExpressions(cursor: Cursor, grammar: Grammar): Pick<Grammar, Shared> {
  const { mode } = cursor;

  function expression(): Expression {
    const { at } = cursor.token;
    const first = assignment();
    if (!cursor.is(',')) return first;
    const expressions = [first];
    while (cursor.accept(',')) expressions.push(assignment());
    return { type: 'SequenceExpression', at, expressions, end: cursor.last };
  }

  function assignment(inChoice = false): Expression {
    const { at, text } = cursor.token;
    if (text === 'yield' && mode.generator) {
      cursor.accept('yield');
      const isEmpty = cursor.token.broken || cursor.token.kind === 'end' || /^(?:[)\]},;:]|in|of)$/.test(cursor.token.text);
      const delegate = !isEmpty && cursor.accept('*');
      const argument = isEmpty ? null : assignment();
      return { type: 'YieldExpression', at, delegate, argument, end: cursor.last };
    }
    if (text === '(' || text === '<' || text === 'async') {
      const arrow = grammar.arrow(inChoice);
      if (arrow) return arrow;
    }
    const left = conditional(inChoice);
    if (left.type === 'Identifier' && cursor.is('=>') && left !== cursor.bracketed) {
      if (cursor.token.broken) cursor.fail('A line cannot end before =>');
      return grammar.arrowFrom(left, inChoice);
    }
    const operator = cursor.token.text;
    if (!operator.endsWith('=') || LEVELS.has(operator)) return left;
    // A type behind it has to be in brackets, or the = would be taken for a part of that.
    const isOpen = left !== cursor.bracketed && /^TS(?:As|Satisfies|TypeAssertion)/.test(left.type);
    if (isOpen || (operator !== '=' && !isTarget(left))) cursor.fail('Nothing can be given to this', at);
    const target = grammar.toPattern(left);
    cursor.next();
    return { type: 'AssignmentExpression', at, left: target, operator, right: assignment(inChoice), end: cursor.last };
  }

  function conditional(inChoice: boolean): Expression {
    const { at } = cursor.token;
    const test = binary(0);
    if (!cursor.accept('?')) return test;
    const consequent = cursor.within({ in: true }, () => assignment(true));
    cursor.expect(':');
    return { type: 'ConditionalExpression', at, test, consequent, alternate: assignment(inChoice), end: cursor.last };
  }

  /** The value that begins here, as far as it goes with signs that bind closer than `least`. */
  function binary(least: number): Expression {
    const { at, kind, text: name } = cursor.token;
    let left: Expression | PrivateIdentifier;
    if (kind === 'private') {
      cursor.next();
      left = { type: 'PrivateIdentifier', at, end: cursor.last, name };
      if (!cursor.is('in') || least >= LEVELS.get('in')!) cursor.fail(`${name} can only be asked for behind a point or before in`, at);
    } else left = unary();
    for (;;) {
      if (cursor.is('>')) cursor.reread.wider();
      const { text: operator, broken } = cursor.token;
      const level = LEVELS.get(operator) ?? 0;
      if (level <= least || (operator === 'in' && !mode.in)) break;
      if (operator === 'as' || operator === 'satisfies') {
        if (broken) break;
        left = typed(at, left as Expression, operator);
        continue;
      }
      const isLogical = level < 3;
      if (isLogical) keepApart(left as Expression, operator);
      cursor.next();
      const right = binary(operator === '**' ? level - 1 : level);
      if (isLogical) keepApart(right, operator);
      const parts = { at, left: left as Expression, operator, right, end: cursor.last };
      left = isLogical ? { type: 'LogicalExpression', ...parts } : { type: 'BinaryExpression', ...parts };
    }
    return left as Expression;
  }

  /** Nobody knows how `a ?? b || c` is meant, so the language wants brackets. */
  function keepApart(side: Expression, operator: string) {
    if (side.type !== 'LogicalExpression' || side === cursor.bracketed || side.operator === operator) return;
    if (operator === '??' || side.operator === '??') cursor.fail(`${side.operator} and ${operator} need brackets between them`);
  }

  function typed(at: number, inner: Expression, operator: 'as' | 'satisfies'): Expression {
    cursor.accept(operator);
    if (operator === 'satisfies') {
      return { type: 'TSSatisfiesExpression', at, expression: inner, annotation: grammar.type(), end: cursor.last };
    }
    const annotation = cursor.accept('const') ? null : grammar.type();
    return { type: 'TSAsExpression', at, expression: inner, annotation, end: cursor.last };
  }

  function unary(): Expression {
    const { at, kind, text: operator } = cursor.token;
    if (operator === '++' || operator === '--') {
      cursor.next();
      const argument = unary();
      const isCast = argument.type === 'TSTypeAssertion' && argument !== cursor.bracketed;
      if (isCast || !isTarget(argument)) cursor.fail(`${operator} needs something that can be changed`, at);
      return { type: 'UpdateExpression', at, operator, prefix: true, argument, end: cursor.last };
    }
    const isAwait = operator === 'await' && mode.async;
    if (isAwait || ((kind === 'sign' || kind === 'keyword') && BEFORE.has(operator)) || (operator === '<' && !cursor.jsx)) {
      if (isAwait) cursor.accept('await');
      else cursor.next();
      const annotation = operator !== '<' || cursor.accept('const') ? null : grammar.type();
      if (operator === '<') cursor.expect('>');
      const argument = unary();
      const { last: end } = cursor;
      if (cursor.is('**')) cursor.fail(`${operator} before ** needs brackets`, at);
      if (isAwait) return { type: 'AwaitExpression', at, end, argument };
      if (operator === '<') return { type: 'TSTypeAssertion', at, end, annotation, expression: argument };
      return { type: 'UnaryExpression', at, end, operator, argument };
    }
    // Nothing can be asked of an element, or called with it.
    if (operator === '<') {
      const tree = grammar.jsx(false);
      return cursor.is('<') ? cursor.fail('Two elements side by side need one around them') : tree;
    }
    const argument = callee();
    const { token } = cursor;
    if ((token.text !== '++' && token.text !== '--') || token.broken) return argument;
    if (!isTarget(argument)) cursor.fail(`${token.text} needs something that can be changed`);
    cursor.next();
    return { type: 'UpdateExpression', at, operator: token.text, prefix: false, argument, end: cursor.last };
  }

  const args = () => cursor.list('(', ')', argument);
  const argument = () => (cursor.is('...') ? spread() : assignment());
  function spread(): SpreadElement {
    const { at } = cursor.next();
    return { type: 'SpreadElement', at, argument: assignment(), end: cursor.last };
  }

  function typeArguments() {
    const found = grammar.typeArguments();
    if (/^[>=]/.test(cursor.source.slice(cursor.last, cursor.last + 1))) cursor.fail('This is a comparison');
    const { kind, text, broken } = cursor.token;
    if (text === '(' || kind === 'template') return found;
    if (GOES_ON.has(text)) cursor.fail('This is a comparison');
    const isBinary = LEVELS.has(text) && (text !== 'in' || mode.in);
    if (!broken && !isBinary && (BEGINS.has(text) || VALUES.has(kind))) cursor.fail('This is a comparison');
    return found;
  }

  function template(isTagged = false) {
    const { at } = cursor.token;
    const { quasis, inner: expressions } = grammar.template(expression);
    const wrong = quasis.find(({ value }) => value.cooked === null);
    if (wrong && !isTagged) cursor.fail('An escape in this template means nothing', wrong.at);
    return { type: 'TemplateLiteral', at, quasis, expressions, end: cursor.last } as const;
  }

  /** A value with all that is done to it by points, brackets and calls. A name behind `new` ends where its brackets begin. */
  function callee(isNew = false): Expression {
    const { at } = cursor.token;
    let skips = false;
    let node = first() as Expression;
    const member = (property: MemberExpression['property'], computed: boolean, optional: boolean): Expression =>
      ({ type: 'MemberExpression', at, object: node, property, computed, optional, end: cursor.last });
    const name = () => {
      if (node.type === 'TSInstantiationExpression' && node !== cursor.bracketed) {
        cursor.fail('Between types and a point brackets are needed');
      }
      return cursor.token.kind === 'private' ? grammar.key().key : grammar.word();
    };
    const index = () => {
      cursor.expect('[');
      const inner = cursor.within({ in: true }, expression);
      cursor.expect(']');
      return inner;
    };
    for (;;) {
      const { kind, text, broken } = cursor.token;
      if (text === '.') {
        cursor.next();
        node = member(name(), false, false);
      } else if (text === '?.') {
        if (isNew) cursor.fail('new cannot be left out, so ?. makes no sense here');
        skips = true;
        cursor.next();
        if (cursor.is('[')) node = member(index(), true, true);
        else if (cursor.is('(') || cursor.is('<')) {
          const typeArguments = grammar.typeArguments();
          node = { type: 'CallExpression', at, callee: node, typeArguments, arguments: args(), optional: true, end: cursor.last };
        } else node = member(name(), false, true);
      } else if (text === '[') node = member(index(), true, false);
      else if (text === '!' && !broken) {
        cursor.next();
        node = { type: 'TSNonNullExpression', at, expression: node, end: cursor.last };
      } else if (kind === 'template') {
        if (skips) cursor.fail('A template cannot be left out');
        node = { type: 'TaggedTemplateExpression', at, ...given(), quasi: template(true), end: cursor.last };
      } else if (text === '(') {
        if (isNew) break;
        node = { type: 'CallExpression', at, ...called(), arguments: args(), optional: false, end: cursor.last };
      } else if (text === '<' || text === '<<') {
        const types = cursor.attempt(typeArguments);
        if (!types) break;
        node = { type: 'TSInstantiationExpression', at, expression: node, typeArguments: types, end: cursor.last };
      } else break;
    }
    return skips ? { type: 'ChainExpression', at, expression: node, end: cursor.last } : node;

    /** Types that stand right before brackets or a template belong to the call. */
    function called() {
      if (node.type !== 'TSInstantiationExpression' || node === cursor.bracketed) return { callee: node, typeArguments: [] };
      return { callee: node.expression, typeArguments: node.typeArguments };
    }
    function given() {
      const { callee: tag, typeArguments } = called();
      return { tag, typeArguments };
    }
  }

  function first(): Expression | Super {
    const { at, kind, text } = cursor.token;
    if (kind === 'name') {
      if (text !== 'async') return grammar.identifier();
      const { text: next, broken } = cursor.ahead();
      return next === 'function' && !broken ? functionExpression() : grammar.identifier();
    }
    if (kind === 'number' || kind === 'string' || kind === 'bigint') return grammar.literal();
    if (kind === 'template') return template();
    switch (text) {
      case '(': {
        cursor.next();
        const inner = cursor.within({ in: true }, expression);
        cursor.expect(')');
        return (cursor.bracketed = inner);
      }
      case '[': {
        const elements = cursor.list('[', ']', () => (cursor.is(',') ? null : argument()));
        return { type: 'ArrayExpression', at, elements, end: cursor.last };
      }
      case '{': return grammar.object();
      case '/': case '/=':
        cursor.reread.pattern();
        return grammar.literal();
      case 'null': case 'true': case 'false': return grammar.literal();
      case 'function': return functionExpression();
      case 'class': return { type: 'ClassExpression', at, ...grammar.classParts(), end: cursor.last };
      case 'new': return created();
      case 'import': return imported();
      case 'this':
        cursor.next();
        return { type: 'ThisExpression', at, end: cursor.last };
      case 'super':
        cursor.next();
        if (!cursor.is('.') && !cursor.is('[') && !cursor.is('(')) cursor.fail('super is no value of its own');
        return { type: 'Super', at, end: cursor.last };
    }
    return cursor.fail(`Expected a value, found ${cursor.found()}`);
  }

  function functionExpression(): Expression {
    const { at } = cursor.token;
    const isAsync = cursor.accept('async');
    cursor.expect('function');
    const isGenerator = cursor.accept('*');
    const id = cursor.is('(') || cursor.is('<') ? null : grammar.identifier();
    const parts = grammar.callable(isAsync, isGenerator, false);
    return { type: 'FunctionExpression', at, id, async: isAsync, generator: isGenerator, ...parts, end: cursor.last };
  }

  function meta(at: number, name: string, property: string): Expression {
    const { last: end } = cursor;
    cursor.expect('.');
    if (!cursor.is(property)) cursor.fail(`Behind ${name} only ${property} can stand`);
    const meta = { type: 'Identifier', at, end, name, annotation: null } as const;
    return { type: 'MetaProperty', at, meta, property: grammar.word(), end: cursor.last };
  }

  function created(): Expression {
    const { at } = cursor.next();
    if (cursor.is('.')) return meta(at, 'new', 'target');
    if (cursor.is('import') && cursor.ahead().text === '(') cursor.fail('What import gives cannot be made with new');
    let made = callee(true);
    let typeArguments: ReturnType<Grammar['typeArguments']> = [];
    if (made.type === 'TSInstantiationExpression' && made !== cursor.bracketed) ({ expression: made, typeArguments } = made);
    return { type: 'NewExpression', at, callee: made, typeArguments, arguments: cursor.is('(') ? args() : [], end: cursor.last };
  }

  function imported(): Expression {
    const { at } = cursor.next();
    if (cursor.is('.')) return meta(at, 'import', 'meta');
    const [source, options = null, ...others] = cursor.list('(', ')', assignment);
    if (!source || others.length) cursor.fail('import takes the name of a module, and options', at);
    return { type: 'ImportExpression', at, source, options, end: cursor.last };
  }

  function property(): Property | SpreadElement {
    if (cursor.is('...')) return spread();
    const { at } = cursor.token;
    const isAsync = cursor.is('async') && cursor.isModifier() && cursor.accept('async');
    const isGenerator = cursor.accept('*');
    let kind: Property['kind'] = 'init';
    if (!isAsync && !isGenerator && (cursor.is('get') || cursor.is('set')) && cursor.isModifier(true)) {
      kind = cursor.token.text as 'get' | 'set';
      cursor.accept(kind);
    }
    const isPlain = cursor.isName();
    const { key, computed } = grammar.key();
    const parts = { type: 'Property', at, end: 0, key, computed, kind, method: false, shorthand: false } as const;
    if (key.type === 'PrivateIdentifier') cursor.fail('Only a class can have private members', at);
    if (kind !== 'init' || isAsync || isGenerator || cursor.is('(') || cursor.is('<')) {
      const value = grammar.method(isAsync, isGenerator, false);
      return { ...parts, method: kind === 'init', value, end: cursor.last };
    }
    if (cursor.accept(':')) return { ...parts, value: assignment(), end: cursor.last };
    if (!isPlain || key.type !== 'Identifier') return cursor.fail(`Expected :, found ${cursor.found()}`);
    if (!cursor.is('=')) return { ...parts, value: key, shorthand: true, end: cursor.last };
    cursor.defaults.push(cursor.token.at);
    cursor.accept('=');
    const value = { type: 'AssignmentPattern', at, left: key, right: assignment(), end: cursor.last } as const;
    return { ...parts, value, shorthand: true, end: cursor.last };
  }

  return {
    expression,
    assignment,
    callee: () => callee(),
    object() {
      const { at } = cursor.token;
      return { type: 'ObjectExpression', at, properties: cursor.list('{', '}', property), end: cursor.last };
    },
  };
}
