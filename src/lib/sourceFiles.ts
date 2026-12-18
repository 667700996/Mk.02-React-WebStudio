import fs from 'fs';
import path from 'path';
import { cache } from 'react';

const root = process.cwd();
const SOURCE_FILE = /\.(tsx?|scss)$/;

export const readSource = cache((relative: string) => fs.readFileSync(path.join(root, relative), 'utf8'));

function walk(directory: string): string[] {
  return fs.readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(relative);
    // Editor and sync duplicates ("file 2.ts") are not part of the codebase.
    return SOURCE_FILE.test(entry.name) && !/ \d+\.\w+$/.test(entry.name) ? [relative] : [];
  });
}

/** The size of the whole thing, measured at build time. */
export const codebaseStats = cache(() => {
  const files = [...walk('src'), ...walk('tests')];
  const lines = files.reduce((sum, file) => sum + readSource(file).split('\n').length, 0);
  const tests = walk('tests').reduce((sum, file) => sum + (readSource(file).match(/^test\(/gm)?.length ?? 0), 0);
  const glsl = readSource('src/lib/field/shaders.ts').split('\n').length;
  return { files: files.length, lines, tests, glsl };
});
