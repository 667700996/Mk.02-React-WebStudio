/**
 * # Types
 *
 * TypeScript has a second language inside the first, with its own operators, functions and even conditions. Nothing of it is left when a
 * program runs, but its names have to be found like all others, so it is read just as carefully.
 *
 * Two places need a look ahead. A bracket may hold a type or the parameters of a function type, and a brace may open a list of members or
 * a rule for all of them at once.
 */

import type { Cursor, Grammar } from './cursor.ts';
import type { EntityName, ImportType, Type, TypeMember, TypeParameter } from './syntax.ts';

const WORDS = new Set('any unknown never void string number boolean bigint symbol object undefined'.split(' '));

type Shared = 'type' | 'annotation' | 'returnType' | 'typeParameters' | 'typeArguments' | 'promises' | 'members' | 'isIndex' | 'index';

export function createTypes(cursor: Cursor, grammar: Grammar): Pick<Grammar, Shared> {
  const { mode } = cursor;

  /** Whether brackets hold parameters. Mostly their first two tokens tell. */
  const isFunction = () => cursor.foresee(() => {
    cursor.expect('(');
    if (cursor.is(')') || cursor.is('...')) return true;
    if (!cursor.accept('this')) grammar.binding();
    return /^[:,?=]$/.test(cursor.token.text) || (cursor.accept(')') && cursor.is('=>'));
  });

  function type(): Type {
    const { at, text } = cursor.token;
    if (text === '<' || text === 'new' || (text === 'abstract' && cursor.ahead().text === 'new') || (text === '(' && isFunction())) {
      cursor.accept('abstract');
      const isNew = cursor.accept('new');
      const parts = { typeParameters: typeParameters(), params: grammar.parameters() };
      cursor.expect('=>');
      return { type: isNew ? 'TSConstructorType' : 'TSFunctionType', at, ...parts, returnType: returned(), end: cursor.last };
    }
    const check = row('|', 'TSUnionType', () => row('&', 'TSIntersectionType', operator));
    if (!mode.conditional || cursor.token.broken || !cursor.accept('extends')) return check;
    const limit = cursor.within({ conditional: false }, type);
    cursor.expect('?');
    const trueType = type();
    cursor.expect(':');
    return { type: 'TSConditionalType', at, check, extends: limit, trueType, falseType: type(), end: cursor.last };
  }

  function row(sign: string, name: 'TSUnionType' | 'TSIntersectionType', member: () => Type): Type {
    const { at } = cursor.token;
    const isLed = cursor.accept(sign);
    const first = member();
    if (!isLed && !cursor.is(sign)) return first;
    const types = [first];
    while (cursor.accept(sign)) types.push(member());
    return { type: name, at, types, end: cursor.last };
  }

  function operator(): Type {
    const { at, kind, text } = cursor.token;
    if (kind === 'name') {
      if (cursor.accept('keyof') || cursor.accept('unique') || cursor.accept('readonly')) {
        return { type: 'TSTypeOperator', at, operator: text, annotation: operator(), end: cursor.last };
      }
      if (cursor.accept('infer')) {
        const name = grammar.identifier();
        // Behind `infer U` an `extends` may be a limit, or the question of the condition around it.
        const constraint = cursor.is('extends') ? cursor.attempt(() => {
          cursor.expect('extends');
          const limit = cursor.within({ conditional: false }, type);
          if (mode.conditional && cursor.is('?')) cursor.fail('This is the question');
          return limit;
        }) : null;
        const parameter: TypeParameter = { type: 'TSTypeParameter', at: name.at, name, constraint, default: null, end: cursor.last };
        return { type: 'TSInferType', at, parameter, end: cursor.last };
      }
    }
    return freely(postfix);
  }

  function postfix(): Type {
    const { at } = cursor.token;
    let node = primary();
    while (!cursor.token.broken && cursor.accept('[')) {
      if (cursor.accept(']')) node = { type: 'TSArrayType', at, element: node, end: cursor.last };
      else {
        const index = type();
        cursor.expect(']');
        node = { type: 'TSIndexedAccessType', at, object: node, index, end: cursor.last };
      }
    }
    return node;
  }

  function primary(): Type {
    const { at, kind, text } = cursor.token;
    if (kind === 'template') {
      const { quasis, inner: types } = grammar.template(type);
      return { type: 'TSTemplateLiteralType', at, quasis, types, end: cursor.last };
    }
    const isMinus = text === '-' && cursor.accept('-');
    if (kind === 'number' || kind === 'bigint' || kind === 'string' || isMinus || /^(?:null|true|false)$/.test(text)) {
      if (isMinus && cursor.token.kind !== 'number' && cursor.token.kind !== 'bigint') cursor.fail('Only a number can follow a minus here');
      return { type: 'TSLiteralType', at, literal: grammar.literal(), end: cursor.last };
    }
    if (text === '{') return isMapped() ? mapped() : { type: 'TSTypeLiteral', at, members: members(), end: cursor.last };
    if (text === '[') return { type: 'TSTupleType', at, elements: cursor.list('[', ']', element), end: cursor.last };
    if (cursor.accept('(')) {
      const inner = type();
      cursor.expect(')');
      return inner;
    }
    if (cursor.accept('this')) return { type: 'TSThisType', at, end: cursor.last };
    if (cursor.accept('typeof')) {
      const name = cursor.is('import') ? imported() : entity(cursor.is('this') ? grammar.word() : grammar.identifier());
      return { type: 'TSTypeQuery', at, name, typeArguments: cursor.token.broken ? [] : typeArguments(), end: cursor.last };
    }
    if (text === 'import') return imported();
    if (WORDS.has(text) && cursor.ahead().text !== '.') {
      cursor.accept(text);
      return { type: 'TSKeyword', at, end: cursor.last, word: text };
    }
    if (!cursor.isName()) cursor.fail(`Expected a type, found ${cursor.found()}`);
    const name = entity(grammar.identifier());
    return { type: 'TSTypeReference', at, name, typeArguments: cursor.token.broken ? [] : typeArguments(), end: cursor.last };
  }

  function entity(first: EntityName): EntityName {
    let name = first;
    while (cursor.accept('.')) name = { type: 'TSQualifiedName', at: first.at, left: name, right: grammar.word(), end: cursor.last };
    return name;
  }

  function imported(): ImportType {
    const { at } = cursor.next();
    cursor.expect('(');
    if (cursor.token.kind !== 'string') cursor.fail('Expected the name of a module');
    const source = grammar.literal();
    if (cursor.accept(',') && cursor.is('{')) grammar.object();
    cursor.expect(')');
    const qualifier = cursor.accept('.') ? entity(grammar.word()) : null;
    return { type: 'TSImportType', at, source, qualifier, typeArguments: typeArguments(), end: cursor.last };
  }

  /** A member of a tuple, which may have a name. */
  function element(): Type {
    const { at } = cursor.token;
    const rest = cursor.accept('...');
    const isNamed = (cursor.token.kind === 'name' || cursor.token.kind === 'keyword') && cursor.foresee(() => {
      grammar.word();
      return cursor.is(':') || (cursor.accept('?') && cursor.is(':'));
    });
    if (isNamed) {
      const label = grammar.word();
      cursor.accept('?');
      cursor.expect(':');
      return { type: 'TSNamedTupleMember', at, label, element: type(), rest, end: cursor.last };
    }
    const annotation = type();
    if (rest) return { type: 'TSRestType', at, annotation, end: cursor.last };
    return cursor.accept('?') ? { type: 'TSOptionalType', at, annotation, end: cursor.last } : annotation;
  }

  /** `readonly` and ?, with a + or a - before it that says whether it comes or goes. */
  const changed = (sign: string) => {
    if (cursor.accept('+') || cursor.accept('-')) cursor.expect(sign);
    else cursor.accept(sign);
  };
  const isMapped = () => cursor.foresee(() => {
    cursor.expect('{');
    changed('readonly');
    cursor.expect('[');
    grammar.word();
    return cursor.is('in');
  });

  function mapped(): Type {
    const { at } = cursor.next();
    changed('readonly');
    cursor.expect('[');
    const name = grammar.identifier();
    cursor.expect('in');
    const parameter: TypeParameter = { type: 'TSTypeParameter', at: name.at, name, constraint: type(), default: null, end: cursor.last };
    const nameType = cursor.accept('as') ? type() : null;
    cursor.expect(']');
    changed('?');
    const annotation = given();
    cursor.accept(';');
    cursor.expect('}');
    return { type: 'TSMappedType', at, parameter, nameType, annotation, end: cursor.last };
  }

  function member(): TypeMember {
    const { at } = cursor.token;
    const parts = () => ({ typeParameters: typeParameters(), params: grammar.parameters(), returnType: returnType() });
    const isNew = cursor.is('new') && /^[(<]$/.test(cursor.ahead().text) && cursor.accept('new');
    if (isNew || cursor.is('(') || cursor.is('<')) {
      return { type: isNew ? 'TSConstructSignatureDeclaration' : 'TSCallSignatureDeclaration', at, ...parts(), end: separator() };
    }
    if (cursor.is('readonly') && cursor.isModifier()) cursor.accept('readonly');
    if (isIndex()) return index(at);
    const isAccessor = (cursor.is('get') || cursor.is('set')) && cursor.isModifier(true) && cursor.accept(cursor.token.text);
    const { key, computed } = grammar.key();
    if (!isAccessor) cursor.accept('?');
    if (isAccessor || cursor.is('(') || cursor.is('<')) {
      return { type: 'TSMethodSignature', at, key, computed, ...parts(), end: separator() };
    }
    return { type: 'TSPropertySignature', at, key, computed, annotation: given(), end: separator() };
  }

  function separator(): number {
    if (!cursor.accept(',')) cursor.semicolon();
    return cursor.last;
  }

  function members(): TypeMember[] {
    const found: TypeMember[] = [];
    cursor.expect('{');
    while (!cursor.accept('}')) found.push(member());
    return found;
  }

  const isIndex = () => cursor.is('[') && cursor.foresee(() => {
    cursor.expect('[');
    grammar.identifier();
    return cursor.is(':');
  });

  function index(at: number): Extract<TypeMember, { type: 'TSIndexSignature' }> {
    cursor.expect('[');
    const parameter = grammar.identifier();
    parameter.annotation = given();
    cursor.expect(']');
    return { type: 'TSIndexSignature', at, parameter, annotation: given(), end: separator() };
  }

  /** In brackets of its own a condition is allowed again. */
  const freely = <T>(read: () => T): T => (mode.conditional ? read() : cursor.within({ conditional: true }, read));
  const given = () => (cursor.accept(':') ? freely(type) : null);

  /** What a function returns, or what is known of a parameter once it has. */
  function returned(): Type {
    const { at, kind, text } = cursor.token;
    const predicate = (): Type => {
      const start = cursor.token.at;
      const parameter = cursor.accept('this') ? { type: 'TSThisType' as const, at: start, end: cursor.last } : grammar.identifier();
      const annotation = !cursor.token.broken && cursor.accept('is') ? type() : null;
      return { type: 'TSTypePredicate', at, parameter, annotation, end: cursor.last };
    };
    if (kind !== 'name' && text !== 'this') return type();
    const next = cursor.ahead();
    if (next.broken) return type();
    if (next.text === 'is') return predicate();
    if (text === 'asserts' && (next.kind === 'name' || next.text === 'this')) {
      cursor.accept('asserts');
      return predicate();
    }
    return type();
  }

  const returnType = () => (cursor.accept(':') ? freely(returned) : null);

  function filled<T>(member: () => T): T[] {
    const found = cursor.list('<', '>', member);
    return found.length ? found : cursor.fail('There is nothing between < and >');
  }

  function typeParameters(): TypeParameter[] {
    return cursor.is('<') ? filled(() => {
      const { at } = cursor.token;
      const isSaid = () => /^(?:const|in|out)$/.test(cursor.token.text) && cursor.ahead().kind !== 'sign' && !cursor.ahead().broken;
      while (isSaid()) cursor.accept(cursor.token.text);
      const name = grammar.identifier();
      const constraint = cursor.accept('extends') ? type() : null;
      return { type: 'TSTypeParameter', at, name, constraint, default: cursor.accept('=') ? type() : null, end: cursor.last };
    }) : [];
  }

  function typeArguments(): Type[] {
    if (cursor.is('<<')) cursor.reread.narrower();
    return cursor.is('<') ? freely(() => filled(type)) : [];
  }

  function promises(): Type[] {
    const named: Type[] = [];
    do {
      const each = type();
      if (each.type !== 'TSTypeReference') cursor.fail('Only a type with a name can stand here', each.at);
      named.push(each);
    } while (cursor.accept(','));
    return named;
  }

  return { type, annotation: given, returnType, typeParameters, typeArguments, promises, members, isIndex, index };
}
