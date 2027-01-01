/**
 * # Taking values apart
 *
 * `{ a, b: [c] }` is an object when it stands to the right of =, and to the left of it a pattern that gives names to the parts of one. At
 * its first brace nobody can tell which it will be. Behind `const` and between the brackets of a function it is always a pattern and is
 * read as one. Everywhere else it is read as an object first, and changed into a pattern when an = or an `of` comes after it.
 */

import type { Cursor, Grammar } from './cursor.ts';
import type { Binding, Expression, Property, RestElement } from './syntax.ts';

export const LAST = 'Only the last can take all the rest';

/** Whether something else than a pattern can be given a value. */
export function isTarget(node: Expression): node is Expression & Binding {
  if (node.type === 'TSAsExpression' || node.type === 'TSSatisfiesExpression' || node.type === 'TSTypeAssertion' ||
    node.type === 'TSNonNullExpression') {
    return isTarget(node.expression);
  }
  return node.type === 'MemberExpression' || (node.type === 'Identifier' && node.name !== 'arguments' && node.name !== 'eval');
}

export function createPatterns(cursor: Cursor, grammar: Grammar): Pick<Grammar, 'binding' | 'element' | 'toPattern'> {
  function rest(argument: () => Binding): RestElement {
    const { at } = cursor.next();
    const inner = argument();
    if (cursor.is(',')) cursor.fail(LAST, at);
    return { type: 'RestElement', at, argument: inner, end: cursor.last, annotation: null };
  }

  function property(): Property | RestElement {
    if (cursor.is('...')) return rest(grammar.identifier);
    const { at } = cursor.token;
    const isPlain = cursor.isName();
    const { key, computed } = grammar.key();
    const parts = { type: 'Property', at, end: 0, key, kind: 'init', method: false, computed } as const;
    if (cursor.accept(':')) return { ...parts, value: grammar.element(), shorthand: false, end: cursor.last };
    if (!isPlain || key.type !== 'Identifier') return cursor.fail(`Expected :, found ${cursor.found()}`);
    return { ...parts, value: withDefault(key), shorthand: true, end: cursor.last };
  }

  function withDefault(left: Binding): Binding {
    if (!cursor.accept('=')) return left;
    return { type: 'AssignmentPattern', at: left.at, left, right: cursor.within({ in: true }, grammar.assignment), end: cursor.last };
  }

  const member = (from: Expression): Binding =>
    from.type === 'AssignmentExpression' && from.operator === '=' && from !== cursor.bracketed
      ? { type: 'AssignmentPattern', at: from.at, end: from.end, left: from.left, right: from.right }
      : grammar.toPattern(from);

  return {
    binding() {
      const { at } = cursor.token;
      if (cursor.is('{')) {
        const properties = cursor.list('{', '}', property);
        return { type: 'ObjectPattern', at, properties, end: cursor.last, annotation: null };
      }
      if (!cursor.is('[')) {
        if (cursor.is('arguments') || cursor.is('eval')) cursor.fail(`${cursor.found()} cannot be the name of anything here`);
        return grammar.identifier();
      }
      // A comma without anything before it leaves a member out.
      const elements = cursor.list('[', ']', () => (cursor.is(',') ? null : cursor.is('...') ? rest(grammar.binding) : grammar.element()));
      return { type: 'ArrayPattern', at, elements, end: cursor.last, annotation: null };
    },

    element: () => withDefault(grammar.binding()),

    toPattern(from) {
      const { at, end } = from;
      if (isTarget(from)) return from;
      if ((from.type !== 'ObjectExpression' && from.type !== 'ArrayExpression') || from === cursor.bracketed) {
        return cursor.fail('Nothing can be given to this', at);
      }
      // Their defaults make sense now.
      while (cursor.defaults.length && cursor.defaults[cursor.defaults.length - 1] >= at) cursor.defaults.pop();
      const toRest = (of: { at: number; end: number; argument: Expression }, isLast: boolean): RestElement => {
        if (!isLast) cursor.fail(LAST, of.at);
        return { type: 'RestElement', at: of.at, end: of.end, argument: grammar.toPattern(of.argument), annotation: null };
      };
      if (from.type === 'ArrayExpression') {
        const isLast = (i: number) => i === from.elements.length - 1;
        const elements = from.elements.map((each, i) => each && (each.type === 'SpreadElement' ? toRest(each, isLast(i)) : member(each)));
        return { type: 'ArrayPattern', at, end, elements, annotation: null };
      }
      const properties = from.properties.map((each, i) => {
        if (each.type === 'SpreadElement') return toRest(each, i === from.properties.length - 1);
        if (each.kind !== 'init' || each.method) return cursor.fail('Nothing can be given to a function', each.at);
        return { ...each, value: each.value.type === 'AssignmentPattern' ? each.value : member(each.value as Expression) };
      });
      return { type: 'ObjectPattern', at, end, properties, annotation: null };
    },
  };
}
