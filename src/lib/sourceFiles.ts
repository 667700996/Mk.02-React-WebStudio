import fs from 'fs';
import path from 'path';
import { cache } from 'react';

const root = process.cwd();
const SOURCE_FILE = /\.(tsx?|scss)$/;

/** As `wc -l` counts them: what follows the last end of a line is no line. */
export const linesIn = (text: string) => text.split('\n').length - Number(text.endsWith('\n'));

export const readSource = cache((relative: string) => fs.readFileSync(path.join(root, relative), 'utf8'));

function walk(directory: string): string[] {
  return fs.readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(relative);
    // Editor and sync duplicates ("file 2.ts") are not part of the codebase.
    return SOURCE_FILE.test(entry.name) && !/ \d+\.\w+$/.test(entry.name) ? [relative] : [];
  });
}

/** Every file of the site that is written in TypeScript. */
export const codeFiles = () => walk('src').filter((file) => /\.tsx?$/.test(file) && !file.endsWith('.d.ts'));

/** The tests and what they have in common. */
export const testFiles = () => walk('tests').filter((file) => /\.tsx?$/.test(file));

/** The size of the whole thing, measured at build time. */
export const codebaseStats = cache(() => {
  const files = [...walk('src'), ...walk('tests')];
  return { files: files.length, lines: files.reduce((sum, file) => sum + linesIn(readSource(file)), 0) };
});
