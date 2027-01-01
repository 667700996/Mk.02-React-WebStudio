/**
 * # One module among others
 *
 * What a file takes from others and what it hands on, by name and without a look into those others. The name of a module is a path as seen
 * from the file, or one from `src` if it begins with @. Whatever is neither, or is not among the files at hand, comes from outside.
 *
 * Which modules a file needs is read off its tokens. The name of one always stands behind `from` or `import`, also where a function
 * imports it later, or in the address from which a worker is started.
 */

import { cooked, type Token } from '../mirror/language/lexer.ts';
import type { ModuleName, Program, Span, Statement } from '../mirror/language/syntax.ts';

/** A name in another module. `from` is null outside, and `*` stands for the whole module. */
export type Taken = { from: string | null; name: string };

export type Links = {
  /** What an import has brought, by its name here. */
  taken: ReadonlyMap<string, Taken>;
  /** What is handed on without a name of its own here, by the name others know it under. */
  passed: ReadonlyMap<string, Taken>;
  /** Modules of which everything is handed on. */
  open: readonly string[];
  /** Where the names of other modules are written. */
  mentions: readonly (Span & Taken)[];
  imports: readonly string[];
  /** What has to be there when it runs, by the names it uses: types are gone by then. Null for what comes from outside. */
  needs: ReadonlyMap<string, string | null>;
};

type Files = { has(path: string): boolean };

const ENDINGS = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];

/** The file that a module name means. */
function resolve(path: string, name: string, files: Files): string | null {
  const isInside = name.startsWith('@/');
  if (!isInside && !/^\.\.?(?:\/|$)/.test(name)) return null;
  const parts = isInside ? ['src'] : path.split('/').slice(0, -1);
  for (const part of name.slice(isInside ? 2 : 0).split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.' && part !== '') parts.push(part);
  }
  const base = parts.join('/');
  const ending = ENDINGS.find((each) => files.has(base + each));
  return ending === undefined ? null : base + ending;
}

/** Whether a statement brings anything but types. */
function isNeeded(node: Statement): boolean {
  if (node.type === 'ImportDeclaration') return node.importKind === 'value' && (!node.specifiers.length || node.specifiers.some((each) => each.type !== 'ImportSpecifier' || each.importKind === 'value'));
  return (node.type === 'ExportAllDeclaration' || node.type === 'ExportNamedDeclaration') && node.exportKind === 'value';
}

export function linksOf(path: string, source: string, program: Program, tokens: readonly Token[], files: Files): Links {
  const taken = new Map<string, Taken>();
  const passed = new Map<string, Taken>();
  const open: string[] = [];
  const mentions: (Span & Taken)[] = [];
  const spelt = (name: ModuleName) => (name.type === 'Identifier' ? name.name : String(name.value));
  const needs = new Map<string, string | null>();
  const mention = ({ at, end }: Span, what: Taken) => mentions.push({ at, end, ...what });

  for (const node of program.body) {
    if (!('source' in node) || !node.source) continue;
    const name = String(node.source.value);
    const from = resolve(path, name, files);
    if (isNeeded(node)) needs.set(name, from);
    if (node.type === 'ExportAllDeclaration') {
      if (node.exported) passed.set(spelt(node.exported), { from, name: '*' });
      else if (from) open.push(from);
    } else if (node.type === 'ExportNamedDeclaration') {
      for (const { local, exported } of node.specifiers) {
        passed.set(spelt(exported), { from, name: spelt(local) });
        mention(local, { from, name: spelt(local) });
      }
    } else {
      for (const each of node.specifiers) {
        const isNamed = each.type === 'ImportSpecifier';
        const what = { from, name: isNamed ? spelt(each.imported) : each.type === 'ImportDefaultSpecifier' ? 'default' : '*' };
        taken.set(each.local.name, what);
        mention(each.local, what);
        if (isNamed && each.imported !== each.local) mention(each.imported, what);
      }
    }
  }

  const imports = new Set<string>();
  tokens.forEach(({ kind, at, end }, i) => {
    if (i === 0) return;
    // Which one it is turns out only when it runs, so nobody can have it ready.
    if (kind !== 'string' && i > 1 && tokens[i - 1].text === '(' && tokens[i - 2].kind === 'keyword' && tokens[i - 2].text === 'import') needs.set('', null);
    if (kind !== 'string') return;
    const before = tokens[i - 1].text === '(' && i > 1 ? tokens[i - 2] : tokens[i - 1];
    const isNamed = before.kind === 'keyword' && (before.text === 'from' || before.text === 'import');
    const isAddress = before.text === 'URL' && tokens.slice(i + 1, i + 7).map(({ text }) => text).join('') === ',import.meta.url';
    if (!isNamed && !isAddress) return;
    const name = cooked(source.slice(at + 1, end - 1)) ?? '';
    const file = resolve(path, name, files);
    if (file) imports.add(file);
    if (tokens[i - 1].text === '(' && isNamed) needs.set(name, file);
  });
  return { taken, passed, open, mentions, imports: [...imports], needs };
}
