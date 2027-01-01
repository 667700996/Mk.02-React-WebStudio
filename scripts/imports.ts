/**
 * Who imports whom, for every source file of the repository. The rule on layers is checked against
 * it, and the command that tests only what a change can reach walks it backwards.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export const ROOT = path.resolve(import.meta.dirname, '..');

const ENDINGS = ['', '.ts', '.tsx', '/index.ts'];

function walk(folder: string, found: string[] = []): string[] {
  for (const entry of readdirSync(path.join(ROOT, folder), { withFileTypes: true })) {
    const name = `${folder}/${entry.name}`;
    // Finder and iCloud leave copies such as "file 2.ts" behind; git ignores them, and so does this.
    if (/ [2-9](\.|$)/.test(entry.name)) continue;
    if (entry.isDirectory()) walk(name, found);
    else if (/\.tsx?$/.test(entry.name)) found.push(name);
  }
  return found;
}

/** The file of the repository that a specifier names, or null for a package. */
function resolve(from: string, specifier: string): string | null {
  const base = specifier.startsWith('@/') ? `src/${specifier.slice(2)}` : specifier.startsWith('.') ? path.posix.join(path.posix.dirname(from), specifier) : null;
  if (base === null) return null;
  const file = ENDINGS.map((ending) => base + ending).find((name) => existsSync(path.join(ROOT, name)) && statSync(path.join(ROOT, name)).isFile());
  return file ?? null;
}

/** Workers are started through `new URL('./x.worker.ts', import.meta.url)`, which no import statement shows. */
const WORKER = /new URL\(\s*'([^']+)',\s*import\.meta\.url/g;

/** Every file with the files it imports, itself and through workers and `import()`. */
export function importGraph(folders = ['src', 'tests', 'scripts']): Map<string, string[]> {
  return new Map(folders.flatMap((folder) => walk(folder)).map((file) => {
    const text = readFileSync(path.join(ROOT, file), 'utf8');
    const named = ts.preProcessFile(text, true, true).importedFiles.map(({ fileName }) => fileName);
    const started = [...text.matchAll(WORKER)].map(([, name]) => name);
    return [file, [...new Set([...named, ...started].flatMap((name) => resolve(file, name) ?? []))]];
  }));
}

/** The files that import one of these, directly or through others, and these themselves. */
export function reaching(graph: Map<string, string[]>, changed: Iterable<string>): Set<string> {
  const users = new Map<string, string[]>();
  for (const [file, imports] of graph) for (const to of imports) users.set(to, [...(users.get(to) ?? []), file]);
  const reached = new Set(changed);
  for (const file of reached) for (const user of users.get(file) ?? []) reached.add(user);
  return reached;
}
