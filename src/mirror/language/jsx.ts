/**
 * # Tags
 *
 * Between two tags the rules of the language do not hold: an apostrophe opens no text and two slashes are no comment. So whoever takes the
 * > of a tag has to know whether text or program comes after it. It is text as long as an element is open, and that is all that
 * `isInside` says.
 */

import type { Cursor, Grammar } from './cursor.ts';
import type { JSXAttribute, JSXChild, JSXContainer, JSXElement, JSXFragment, JSXName, JSXTag } from './syntax.ts';

export function createJsx(cursor: Cursor, grammar: Grammar): Pick<Grammar, 'jsx'> {
  function name(kind: 'tag' | 'attribute'): JSXName {
    if (cursor.token.kind !== 'name' && cursor.token.kind !== 'keyword') cursor.fail(`Expected a name, found ${cursor.found()}`);
    cursor.reread.tagName(kind);
    const { at, end, text } = cursor.next();
    return { type: 'JSXIdentifier', at, end, name: text };
  }

  function tag(kind: 'tag' | 'attribute'): JSXTag {
    let node: JSXTag = name(kind);
    const { at } = node;
    if (cursor.accept(':')) return { type: 'JSXNamespacedName', at, namespace: node, name: name(kind), end: cursor.last };
    while (kind === 'tag' && cursor.accept('.')) {
      node = { type: 'JSXMemberExpression', at, object: node, property: name(kind), end: cursor.last };
    }
    return node;
  }

  /** Takes a > or a } behind which the text of the element around goes on, if there is one. */
  function close(sign: string, isInside: boolean) {
    if (!cursor.is(sign)) cursor.fail(`Expected ${sign}, found ${cursor.found()}`);
    if (isInside) cursor.nextChild();
    else cursor.next();
  }

  function container(isInside: boolean): JSXContainer | Extract<JSXChild, { type: 'JSXSpreadChild' }> {
    const { at } = cursor.next();
    const isSpread = isInside && cursor.accept('...');
    const start = cursor.last;
    const isEmpty = cursor.is('}') && !isSpread;
    const expression = isEmpty ? ({ type: 'JSXEmptyExpression', at: start, end: cursor.token.at } as const) : grammar.expression();
    close('}', isInside);
    if (expression.type !== 'JSXEmptyExpression' && isSpread) return { type: 'JSXSpreadChild', at, expression, end: cursor.last };
    return { type: 'JSXExpressionContainer', at, expression, end: cursor.last };
  }

  function attribute(): JSXAttribute {
    const { at } = cursor.token;
    if (cursor.accept('{')) {
      cursor.expect('...');
      const argument = grammar.assignment();
      cursor.expect('}');
      return { type: 'JSXSpreadAttribute', at, argument, end: cursor.last };
    }
    const label = tag('attribute');
    if (!cursor.is('=')) return { type: 'JSXAttribute', at, name: label, value: null, end: cursor.last };
    cursor.next(true);
    return { type: 'JSXAttribute', at, name: label, value: value(), end: cursor.last };
  }

  function value(): Extract<JSXAttribute, { type: 'JSXAttribute' }>['value'] {
    if (cursor.is('{')) {
      const inner = container(false);
      if (inner.type === 'JSXExpressionContainer' && inner.expression.type !== 'JSXEmptyExpression') return inner;
      return cursor.fail('An attribute has to be given something', inner.at);
    }
    if (cursor.is('<')) return element(false);
    if (cursor.token.kind !== 'string') cursor.fail(`Expected a value for the attribute, found ${cursor.found()}`);
    const { at, end } = cursor.next();
    const raw = cursor.source.slice(at, end);
    return { type: 'Literal', at, end, value: raw.slice(1, -1), raw, regex: null };
  }

  /** Everything up to the closing tag, whose first sign is taken as well. */
  function children(opened: string, at: number): JSXChild[] {
    const found: JSXChild[] = [];
    while (!cursor.is('</')) {
      const { token } = cursor;
      if (cursor.is('<')) found.push(element(true));
      else if (cursor.is('{')) found.push(container(true));
      else if (token.kind === 'text') {
        cursor.nextChild();
        found.push({ type: 'JSXText', at: token.at, end: token.end, raw: cursor.source.slice(token.at, token.end) });
      } else cursor.fail(`<${opened}> is never closed`, at);
    }
    cursor.next();
    return found;
  }

  const said = (node: JSXTag): string => {
    if (node.type === 'JSXIdentifier') return node.name;
    return node.type === 'JSXMemberExpression' ? `${said(node.object)}.${node.property.name}` : `${node.namespace.name}:${node.name.name}`;
  };

  function element(isInside: boolean): JSXElement | JSXFragment {
    const { at } = cursor.next();
    if (cursor.is('>')) {
      cursor.nextChild();
      const inner = children('', at);
      close('>', isInside);
      return { type: 'JSXFragment', at, children: inner, end: cursor.last };
    }
    const label = tag('tag');
    const typeArguments = grammar.typeArguments();
    const attributes: JSXAttribute[] = [];
    while (!cursor.is('/') && !cursor.is('>')) attributes.push(attribute());
    const selfClosing = cursor.accept('/');
    close('>', isInside || !selfClosing);
    const parts = { name: label, typeArguments, attributes, selfClosing };
    const openingElement = { type: 'JSXOpeningElement', at, ...parts, end: cursor.last } as const;
    if (selfClosing) return { type: 'JSXElement', at, openingElement, children: [], closingElement: null, end: cursor.last };
    const inner = children(said(label), at);
    const start = cursor.tokens[cursor.tokens.length - 1].at;
    const closing = tag('tag');
    if (said(closing) !== said(label)) cursor.fail(`<${said(label)}> is closed by </${said(closing)}>`, closing.at);
    close('>', isInside);
    const closingElement = { type: 'JSXClosingElement', at: start, name: closing, end: cursor.last } as const;
    return { type: 'JSXElement', at, openingElement, children: inner, closingElement, end: cursor.last };
  }

  return { jsx: element };
}
