/**
 * # What a module takes and gives
 *
 * `import` and `export` in all their forms. TypeScript leaves out what only concerns types before a program runs, so where it says `type`,
 * that is kept.
 */

import type { Cursor, Grammar } from './cursor.ts';
import type { Declaration, Expression, ExportSpecifier, ImportSpecifier, Literal, ModuleName, Property } from './syntax.ts';

export function createModules(cursor: Cursor, grammar: Grammar): Pick<Grammar, 'imported' | 'exported'> {
  function source(): Literal {
    if (cursor.token.kind !== 'string') cursor.fail(`Expected the name of a module in quotes, found ${cursor.found()}`);
    return grammar.literal();
  }

  function attribute(): Property {
    const { at } = cursor.token;
    const key = moduleName();
    cursor.expect(':');
    if (cursor.token.kind !== 'string') cursor.fail('An attribute of an import is a text');
    const value = grammar.literal();
    return { type: 'Property', at, key, value, kind: 'init', method: false, shorthand: false, computed: false, end: cursor.last };
  }

  /** `with { type: 'json' }` and the end. */
  function attributes(): Property[] {
    const found = !cursor.token.broken && cursor.accept('with') ? cursor.list('{', '}', attribute) : [];
    cursor.semicolon();
    return found;
  }

  const moduleName = (): ModuleName => (cursor.token.kind === 'string' ? grammar.literal() : grammar.word());

  const isWord = () => ['name', 'keyword', 'string'].includes(cursor.token.kind);
  /** Takes the `type` before a name, unless it is the name itself. With `as` behind it both can be meant, and what follows decides. */
  function onlyType(): 'type' | 'value' {
    const isSaid = cursor.is('type') && cursor.foresee(() => {
      cursor.next();
      if (!cursor.is('as')) return isWord();
      cursor.next();
      if (!cursor.is('as')) return !isWord();
      cursor.next();
      return isWord();
    });
    return isSaid && cursor.accept('type') ? 'type' : 'value';
  }

  function importSpecifier(): ImportSpecifier {
    const { at } = cursor.token;
    const importKind = onlyType();
    const isPlain = cursor.isName();
    const imported = moduleName();
    if (!cursor.accept('as')) {
      if (imported.type !== 'Identifier' || !isPlain) return cursor.fail('This needs another name here, behind as', at);
      return { type: 'ImportSpecifier', at, importKind, imported, local: imported, end: cursor.last };
    }
    return { type: 'ImportSpecifier', at, importKind, imported, local: grammar.identifier(), end: cursor.last };
  }

  function exportSpecifier(): ExportSpecifier {
    const { at } = cursor.token;
    const exportKind = onlyType();
    const local = moduleName();
    return { type: 'ExportSpecifier', at, exportKind, local, exported: cursor.accept('as') ? moduleName() : local, end: cursor.last };
  }

  return {
    imported() {
      const { at } = cursor.next();
      if (cursor.token.kind === 'string') {
        const from = { source: source(), attributes: attributes() };
        return { type: 'ImportDeclaration', at, importKind: 'value', specifiers: [], ...from, end: cursor.last };
      }
      const next = cursor.ahead();
      const isType = (next.text === '{' || next.text === '*' || (next.kind === 'name' && next.text !== 'from')) && cursor.accept('type');
      const specifiers: ImportSpecifier[] = [];
      if (cursor.isName()) {
        const local = grammar.identifier();
        if (cursor.is('=')) cursor.fail('Such an import is no part of a module; it needs a from');
        specifiers.push({ type: 'ImportDefaultSpecifier', at: local.at, end: local.end, local });
      }
      if (!specifiers.length || cursor.accept(',')) {
        const start = cursor.token.at;
        if (cursor.accept('*')) {
          cursor.expect('as');
          specifiers.push({ type: 'ImportNamespaceSpecifier', at: start, local: grammar.identifier(), end: cursor.last });
        } else specifiers.push(...cursor.list('{', '}', importSpecifier));
      }
      cursor.expect('from');
      const parts = { importKind: isType ? 'type' : 'value', specifiers, source: source(), attributes: attributes() } as const;
      return { type: 'ImportDeclaration', at, ...parts, end: cursor.last };
    },

    exported() {
      const { at } = cursor.next();
      if (cursor.accept('default')) {
        const { text } = cursor.token;
        const isDeclared = text === 'function' || text === 'class' || text === 'async' || text === 'abstract' || text === 'interface';
        const declared: Declaration | null = isDeclared ? grammar.declaration(true) : null;
        const declaration: Declaration | Expression = declared ?? grammar.assignment();
        if (!declared) cursor.semicolon();
        return { type: 'ExportDefaultDeclaration', at, declaration, end: cursor.last };
      }
      const next = cursor.ahead().text;
      const exportKind = (next === '{' || next === '*') && cursor.accept('type') ? 'type' : 'value';
      if (cursor.accept('*')) {
        const exported = cursor.accept('as') ? moduleName() : null;
        cursor.expect('from');
        return { type: 'ExportAllDeclaration', at, exportKind, exported, source: source(), attributes: attributes(), end: cursor.last };
      }
      const parts = { type: 'ExportNamedDeclaration', at, exportKind } as const;
      if (cursor.is('{')) {
        const specifiers = cursor.list('{', '}', exportSpecifier);
        const from = cursor.accept('from') ? source() : null;
        const named = specifiers.find((each) => each.local.type === 'Literal');
        if (named && !from) cursor.fail('Nothing in a module is named by a text', named.at);
        return { ...parts, declaration: null, specifiers, source: from, attributes: attributes(), end: cursor.last };
      }
      const declaration = grammar.declaration() ?? cursor.fail(`Expected something to give away, found ${cursor.found()}`);
      return { ...parts, declaration, specifiers: [], source: null, attributes: [], end: cursor.last };
    },
  };
}
