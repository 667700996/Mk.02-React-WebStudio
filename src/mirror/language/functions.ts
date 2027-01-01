/**
 * # Functions and classes
 *
 * Every function has brackets with names in them, maybe types, and a body. An arrow function begins like any expression in brackets, so its
 * head is tried first: only if it ends in => was it a function. Its body is then read in earnest, and mistakes in it are told where they
 * are.
 *
 * What `await` and `yield` mean depends on the function right around them and on no other, so every body begins anew in that.
 */

import type { Cursor, Grammar } from './cursor.ts';
import { LAST } from './patterns.ts';
import type { ArrowFunctionExpression, ClassMember, MethodKind, Parameter } from './syntax.ts';

type Shared = 'parameters' | 'arrow' | 'arrowFrom' | 'callable' | 'method' | 'classParts' | 'functionDeclaration' | 'classDeclaration';

export function createFunctions(cursor: Cursor, grammar: Grammar): Pick<Grammar, Shared> {
  function parameter(): Parameter {
    const { at } = cursor.token;
    if (/^(?:public|private|protected|readonly|override)$/.test(cursor.token.text) && cursor.isModifier()) {
      cursor.token.kind = 'keyword';
      cursor.next();
      const inner = parameter();
      const own = inner.type === 'TSParameterProperty' ? inner.parameter : inner;
      return { type: 'TSParameterProperty', at, parameter: own, end: cursor.last };
    }
    if (cursor.accept('...')) {
      const argument = grammar.binding();
      const annotation = grammar.annotation();
      if (cursor.is(',')) cursor.fail(LAST, at);
      return { type: 'RestElement', at, argument, annotation, end: cursor.last };
    }
    if (cursor.is('this')) {
      const self = grammar.word();
      self.annotation = grammar.annotation();
      return self;
    }
    const target = grammar.binding();
    cursor.accept('?');
    target.annotation = grammar.annotation();
    if (!cursor.accept('=')) return target;
    return { type: 'AssignmentPattern', at, left: target, right: grammar.assignment(), end: cursor.last };
  }

  type Head = Omit<ArrowFunctionExpression, 'type' | 'end' | 'body'>;
  function arrowHead(): Head {
    const { at } = cursor.token;
    const isAsync = cursor.accept('async');
    if (isAsync && cursor.token.broken) cursor.fail('A line cannot end behind async');
    const isShort = isAsync && cursor.isName();
    const typeParameters = isShort ? [] : grammar.typeParameters();
    // In a file with tags `<T>` opens one, and only a comma or a limit says otherwise.
    if (cursor.jsx && typeParameters.length === 1 && cursor.tokens[cursor.tokens.length - 2].text !== ',') {
      if (!typeParameters[0].constraint && !typeParameters[0].default) cursor.fail('This is a tag');
    }
    const params = isShort ? [grammar.identifier()] : grammar.parameters();
    const returnType = isShort ? null : grammar.returnType();
    if (cursor.token.broken) cursor.fail('A line cannot end before =>');
    cursor.expect('=>');
    return { at, typeParameters, params, returnType, async: isAsync };
  }

  function arrowBody(head: Head, inChoice: boolean): ArrowFunctionExpression {
    const body = cursor.within({ async: head.async, generator: false }, () => (
      cursor.is('{') ? cursor.within({ in: true }, grammar.block) : grammar.assignment(inChoice)
    ));
    return { type: 'ArrowFunctionExpression', ...head, body, end: cursor.last };
  }

  function member(): ClassMember {
    const { at } = cursor.token;
    let isStatic = false;
    let declare = false;
    if (cursor.is('static')) {
      if (cursor.ahead().text === '{') {
        cursor.accept('static');
        const { body } = cursor.within({ async: false, generator: false }, grammar.block);
        return { type: 'StaticBlock', at, body, end: cursor.last };
      }
      isStatic = cursor.isModifier(true) && cursor.accept('static');
    }
    while (/^(?:public|private|protected|readonly|abstract|override|declare|static)$/.test(cursor.token.text) && cursor.isModifier()) {
      if (isStatic && cursor.is('static')) break;
      if (cursor.is('declare')) declare = true;
      if (cursor.is('static')) isStatic = true;
      cursor.token.kind = 'keyword';
      cursor.next();
    }
    if (grammar.isIndex()) return grammar.index(at);
    let kind: MethodKind = 'method';
    if ((cursor.is('get') || cursor.is('set')) && cursor.isModifier(true)) {
      kind = cursor.token.text as 'get' | 'set';
      cursor.accept(kind);
    }
    const isAsync = cursor.is('async') && cursor.isModifier() && cursor.accept('async');
    const isGenerator = cursor.accept('*');
    const { token } = cursor;
    const { key, computed } = grammar.key();
    const word = key.type === 'Identifier' ? key.name : key.type === 'Literal' ? key.value : null;
    const isConstructor = !computed && word === 'constructor';
    if (isConstructor && !isStatic && (isAsync || isGenerator || kind !== 'method')) cursor.fail('A constructor is a plain function', at);
    const isSure = !isConstructor && kind === 'method' && !cursor.accept('?') && !cursor.token.broken && cursor.accept('!');
    if (!isSure && (cursor.is('(') || cursor.is('<'))) {
      if (!isStatic && kind === 'method' && isConstructor) {
        kind = 'constructor';
        if (token.kind === 'name') token.kind = 'keyword';
      }
      const value = grammar.method(isAsync, isGenerator, true);
      return { type: 'MethodDefinition', at, key, computed, kind, static: isStatic, value, end: cursor.last };
    }
    if (kind !== 'method' || isAsync || isGenerator || isConstructor) cursor.expect('(');
    const annotation = grammar.annotation();
    const value = cursor.accept('=') ? cursor.within({ in: true, async: false, generator: false }, grammar.assignment) : null;
    cursor.semicolon();
    return { type: 'PropertyDefinition', at, key, computed, static: isStatic, declare, annotation, value, end: cursor.last };
  }

  return {
    parameters: () => cursor.list('(', ')', parameter),

    arrow(inChoice) {
      if (!inChoice) {
        const head = cursor.attempt(arrowHead);
        return head && arrowBody(head, false);
      }
      // In `a ? (b) : c => d` the colon belongs to the question mark, unless another one is left for that.
      return cursor.attempt(() => {
        const whole = arrowBody(arrowHead(), true);
        if (whole.returnType && !cursor.is(':')) cursor.fail('This is no function');
        return whole;
      });
    },

    arrowFrom(name, inChoice) {
      cursor.expect('=>');
      return arrowBody({ at: name.at, typeParameters: [], params: [name], returnType: null, async: false }, inChoice);
    },

    callable(isAsync, isGenerator, isBare) {
      return cursor.within({ async: isAsync, generator: isGenerator, in: true }, () => {
        const typeParameters = grammar.typeParameters();
        const params = grammar.parameters();
        const returnType = grammar.returnType();
        if (cursor.is('{') || !isBare) return { typeParameters, params, returnType, body: grammar.block() };
        cursor.semicolon();
        return { typeParameters, params, returnType, body: null };
      });
    },

    method(isAsync, isGenerator, isBare) {
      const { at } = cursor.token;
      const parts = grammar.callable(isAsync, isGenerator, isBare);
      return { type: 'FunctionExpression', at, id: null, async: isAsync, generator: isGenerator, ...parts, end: cursor.last };
    },

    functionDeclaration(at, declare, isDefault = false) {
      const isAsync = cursor.accept('async');
      cursor.expect('function');
      const isGenerator = cursor.accept('*');
      const id = isDefault && (cursor.is('(') || cursor.is('<')) ? null : grammar.identifier();
      const parts = grammar.callable(isAsync, isGenerator, true);
      return { type: 'FunctionDeclaration', at, id, async: isAsync, generator: isGenerator, ...parts, declare, end: cursor.last };
    },

    classDeclaration(at, declare, isDefault = false) {
      const parts = grammar.classParts();
      if (!parts.id && !isDefault) cursor.fail('This class needs a name', at);
      return { type: 'ClassDeclaration', at, ...parts, declare, end: cursor.last };
    },

    classParts() {
      cursor.accept('abstract');
      cursor.expect('class');
      const id = cursor.isName() ? grammar.identifier() : null;
      const typeParameters = grammar.typeParameters();
      let superClass = cursor.accept('extends') ? grammar.callee() : null;
      let superTypeArguments: ReturnType<Grammar['typeArguments']> = [];
      if (superClass?.type === 'TSInstantiationExpression' && superClass !== cursor.bracketed) {
        ({ expression: superClass, typeArguments: superTypeArguments } = superClass);
      } else if (superClass) superTypeArguments = grammar.typeArguments();
      const promised = cursor.accept('implements') ? grammar.promises() : [];
      const body: ClassMember[] = [];
      cursor.expect('{');
      while (!cursor.accept('}')) if (!cursor.accept(';')) body.push(member());
      return { id, typeParameters, superClass, superTypeArguments, implements: promised, body };
    },
  };
}
