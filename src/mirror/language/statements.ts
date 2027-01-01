/**
 * # Statements
 *
 * Nearly every statement says with its first word what it is. The words that TypeScript added are the exception, for `type`, `declare` or
 * `namespace` may be names as well. They mean something only when another word follows on the same line.
 *
 * A semicolon may be left out where a line ends, or before a closing brace. That sounds harmless and is not: a line that begins with a
 * bracket goes on with the one before. The parser needs no rule for it, because an expression takes whatever fits, over any number of
 * lines.
 */

import type { Cursor, Grammar } from './cursor.ts';
import type { Declaration, EnumMember, Identifier, Literal, Statement, SwitchCase, VariableDeclaration } from './syntax.ts';

type Shared = 'statement' | 'statements' | 'block' | 'variables' | 'declaration';

export function createStatements(cursor: Cursor, grammar: Grammar): Pick<Grammar, Shared> {
  const { mode } = cursor;

  function inBrackets<T>(read: () => T): T {
    cursor.expect('(');
    const result = cursor.within({ in: true }, read);
    cursor.expect(')');
    return result;
  }

  function statements(isTop = false): Statement[] {
    const body: Statement[] = [];
    while (!cursor.is('}') && cursor.token.kind !== 'end') body.push(statement(isTop));
    return body;
  }

  function block(isTop = false): Extract<Statement, { type: 'BlockStatement' }> {
    const { at } = cursor.token;
    cursor.expect('{');
    const body = statements(isTop);
    if (cursor.token.kind === 'end') cursor.fail('This brace is never closed', at);
    cursor.expect('}');
    return { type: 'BlockStatement', at, body, end: cursor.last };
  }

  /** `isHead`: in the head of a loop, where the value may come from elsewhere. */
  function variables(declare: boolean, isHead = false): VariableDeclaration {
    const { at, text } = cursor.token;
    cursor.accept(text);
    const declarations: VariableDeclaration['declarations'] = [];
    do {
      const id = grammar.binding();
      if (!isHead && id.type === 'Identifier' && !cursor.token.broken) cursor.accept('!');
      id.annotation = grammar.annotation();
      const init = cursor.accept('=') ? grammar.assignment() : null;
      const isWalked = isHead && (cursor.is('of') || cursor.is('in'));
      const mayBeEmpty = isWalked || declare || mode.ambient || (text !== 'const' && id.type === 'Identifier');
      if (!init && !mayBeEmpty) cursor.fail('This is never given a value', id.at);
      declarations.push({ type: 'VariableDeclarator', at: id.at, id, init, end: cursor.last });
    } while (cursor.accept(','));
    if (!isHead) cursor.semicolon();
    return { type: 'VariableDeclaration', at, kind: text as 'var' | 'let' | 'const', declarations, declare, end: cursor.last };
  }

  function loop(at: number): Statement {
    const isAwait = cursor.accept('await');
    cursor.expect('(');
    const { token } = cursor;
    const isDeclared = /^(?:var|let|const)$/.test(token.text);
    const init = cursor.is(';') ? null : cursor.within({ in: false }, () => (isDeclared ? variables(false, true) : grammar.expression()));
    const isOf = cursor.is('of');
    if (init && (isOf || cursor.is('in'))) {
      const isSingle = init.type !== 'VariableDeclaration' || (init.declarations.length === 1 && !init.declarations[0].init);
      if (!isSingle) cursor.fail('Such a loop gives its values to one variable', init.at);
      const left = init.type === 'VariableDeclaration' ? init : grammar.toPattern(init);
      cursor.accept(cursor.token.text);
      const right = isOf ? grammar.assignment() : grammar.expression();
      cursor.expect(')');
      const body = statement();
      if (isOf) return { type: 'ForOfStatement', at, await: isAwait, left, right, body, end: cursor.last };
      return { type: 'ForInStatement', at, left, right, body, end: cursor.last };
    }
    cursor.expect(';');
    const test = cursor.is(';') ? null : grammar.expression();
    cursor.expect(';');
    const update = cursor.is(')') ? null : grammar.expression();
    cursor.expect(')');
    return { type: 'ForStatement', at, init, test, update, body: statement(), end: cursor.last };
  }

  function choice(at: number): Statement {
    const discriminant = inBrackets(grammar.expression);
    const cases: SwitchCase[] = [];
    cursor.expect('{');
    while (!cursor.accept('}')) {
      const start = cursor.token.at;
      const test = cursor.accept('case') ? grammar.expression() : null;
      if (!test) cursor.expect('default');
      cursor.expect(':');
      const consequent: Statement[] = [];
      while (!cursor.is('case') && !cursor.is('default') && !cursor.is('}')) consequent.push(statement());
      cases.push({ type: 'SwitchCase', at: start, test, consequent, end: cursor.last });
    }
    return { type: 'SwitchStatement', at, discriminant, cases, end: cursor.last };
  }

  function trial(at: number): Statement {
    const inner = block();
    const start = cursor.token.at;
    let handler: Extract<Statement, { type: 'TryStatement' }>['handler'] = null;
    if (cursor.accept('catch')) {
      const param = cursor.is('(') ? inBrackets(() => {
        const target = grammar.binding();
        target.annotation = grammar.annotation();
        return target;
      }) : null;
      handler = { type: 'CatchClause', at: start, param, body: block(), end: cursor.last };
    }
    const finalizer = cursor.accept('finally') ? block() : null;
    if (!handler && !finalizer) cursor.fail('Behind try and its block catch or finally has to follow');
    return { type: 'TryStatement', at, block: inner, handler, finalizer, end: cursor.last };
  }

  function statement(isTop = false): Statement {
    const { token } = cursor;
    const { at, kind, text } = token;
    if (kind === 'sign') {
      if (text === '{') return block();
      if (text === '@') cursor.fail('Decorators are not read here');
      if (!cursor.accept(';')) return simple();
      return { type: 'EmptyStatement', at, end: cursor.last };
    }
    if (kind !== 'name' && kind !== 'keyword') return simple();
    const declared = grammar.declaration();
    if (declared) return declared;
    if (kind === 'name') return simple();
    if (text === 'import' || text === 'export') {
      if (text === 'import' && /^[.(]$/.test(cursor.ahead().text)) return simple();
      if (!isTop) cursor.fail(`${text} can only stand at the top of a module`);
      return text === 'import' ? grammar.imported() : grammar.exported();
    }
    if (!/^(?:if|for|while|do|return|break|continue|throw|switch|try|debugger|with)$/.test(text)) return simple();
    cursor.next();
    switch (text) {
      case 'if': {
        const test = inBrackets(grammar.expression);
        const consequent = statement();
        return { type: 'IfStatement', at, test, consequent, alternate: cursor.accept('else') ? statement() : null, end: cursor.last };
      }
      case 'for': return loop(at);
      case 'while': return { type: 'WhileStatement', at, test: inBrackets(grammar.expression), body: statement(), end: cursor.last };
      case 'do': {
        const body = statement();
        cursor.expect('while');
        const test = inBrackets(grammar.expression);
        cursor.accept(';');
        return { type: 'DoWhileStatement', at, body, test, end: cursor.last };
      }
      case 'switch': return choice(at);
      case 'try': return trial(at);
      case 'with': return cursor.fail('A module cannot have a with', at);
    }
    // What is left ends as soon as the line does.
    const isOver = cursor.token.broken || cursor.token.kind === 'end' || cursor.is(';') || cursor.is('}');
    if (text === 'return' || text === 'throw') {
      if (isOver && text === 'throw') cursor.fail('What is thrown has to stand on the same line');
      const argument = isOver ? null : grammar.expression();
      cursor.semicolon();
      if (argument && text === 'throw') return { type: 'ThrowStatement', at, argument, end: cursor.last };
      return { type: 'ReturnStatement', at, argument, end: cursor.last };
    }
    const label = isOver || text === 'debugger' ? null : grammar.identifier();
    cursor.semicolon();
    if (text === 'debugger') return { type: 'DebuggerStatement', at, end: cursor.last };
    return { type: text === 'break' ? 'BreakStatement' : 'ContinueStatement', at, label, end: cursor.last };
  }

  function simple(): Statement {
    const { at } = cursor.token;
    const expression = grammar.expression();
    if (expression.type === 'Identifier' && expression !== cursor.bracketed && cursor.accept(':')) {
      return { type: 'LabeledStatement', at, label: expression, body: statement(), end: cursor.last };
    }
    cursor.semicolon();
    return { type: 'ExpressionStatement', at, expression, end: cursor.last };
  }

  /** Whether the word at hand is one that begins a declaration here, and not a name. */
  function declares(text: string): boolean {
    const { kind, text: next, broken } = cursor.ahead();
    if (text === 'let') return kind === 'name' || next === '[' || next === '{';
    if (broken) return false;
    if (text === 'async') return next === 'function';
    if (text === 'abstract') return next === 'class';
    if (text === 'global') return next === '{';
    if (text === 'declare') return kind === 'name' || /^(?:const|var|function|class|enum)$/.test(next);
    return kind === 'name' || (text === 'module' && kind === 'string');
  }

  function declaration(isDefault = false): Declaration | null {
    const { at, kind, text } = cursor.token;
    if (kind === 'keyword') {
      if (text === 'var') return variables(false);
      if (text === 'function') return grammar.functionDeclaration(at, false, isDefault);
      if (text === 'class') return grammar.classDeclaration(at, false, isDefault);
      if (text === 'enum' || (text === 'const' && cursor.ahead().text === 'enum')) return enumeration(at, false);
      return text === 'const' ? variables(false) : null;
    }
    if (!/^(?:let|async|type|interface|declare|abstract|namespace|module|global)$/.test(text) || !declares(text)) return null;
    if (text === 'let') return variables(false);
    if (text === 'async') return grammar.functionDeclaration(at, false, isDefault);
    if (text === 'abstract') return grammar.classDeclaration(at, false, isDefault);
    if (text !== 'declare') return named(at, text, false);
    cursor.accept('declare');
    return cursor.within({ ambient: true }, () => {
      const { text: next } = cursor.token;
      if (next === 'function') return grammar.functionDeclaration(at, true);
      if (next === 'class' || next === 'abstract') return grammar.classDeclaration(at, true);
      if (next === 'enum' || (next === 'const' && cursor.ahead().text === 'enum')) return enumeration(at, true);
      if (next === 'const' || next === 'let' || next === 'var') return { ...variables(true), at };
      if (/^(?:type|interface|namespace|module|global)$/.test(next) && declares(next)) return named(at, next, true);
      return cursor.fail(`${cursor.found()} cannot be declared`);
    });
  }

  function named(at: number, text: string, declare: boolean): Declaration {
    if (text === 'namespace' || text === 'module' || text === 'global') {
      const isGlobal = text === 'global';
      if (!isGlobal) cursor.accept(text);
      const id = cursor.token.kind === 'string' ? grammar.literal() : grammar.identifier();
      const body = cursor.is('.') ? [inside()] : id.type === 'Literal' && !cursor.is('{') ? (cursor.semicolon(), []) : block(true).body;
      return { type: 'TSModuleDeclaration', at, id, body, global: isGlobal, declare, end: cursor.last };
    }
    cursor.accept(text);
    const id = grammar.identifier();
    const typeParameters = grammar.typeParameters();
    if (text === 'type') {
      cursor.expect('=');
      const annotation = grammar.type();
      cursor.semicolon();
      return { type: 'TSTypeAliasDeclaration', at, id, typeParameters, annotation, end: cursor.last };
    }
    const wider = cursor.accept('extends') ? grammar.promises() : [];
    return { type: 'TSInterfaceDeclaration', at, id, typeParameters, extends: wider, body: grammar.members(), end: cursor.last };
  }

  /** `namespace a.b {}` is one namespace in another. */
  function inside(): Statement {
    cursor.next();
    const { at } = cursor.token;
    const id = grammar.identifier();
    const body = cursor.is('.') ? [inside()] : block(true).body;
    return { type: 'TSModuleDeclaration', at, id, body, global: false, declare: false, end: cursor.last };
  }

  function enumeration(at: number, declare: boolean): Declaration {
    cursor.accept('const');
    cursor.expect('enum');
    const id = grammar.identifier();
    const members = cursor.list('{', '}', (): EnumMember => {
      const start = cursor.token.at;
      const { key, computed } = grammar.key();
      if (computed || key.type === 'PrivateIdentifier') cursor.fail('A member of an enum has a plain name', start);
      const initializer = cursor.accept('=') ? grammar.assignment() : null;
      return { type: 'TSEnumMember', at: start, id: key as Identifier | Literal, initializer, end: cursor.last };
    });
    return { type: 'TSEnumDeclaration', at, id, members, declare, end: cursor.last };
  }

  return { statement, statements, block: () => block(), variables, declaration };
}
