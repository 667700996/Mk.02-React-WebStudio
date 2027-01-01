/**
 * Checks what a change can have broken, and nothing else:
 *
 *     npm run affected            # what differs from the last commit
 *     npm run affected -- main    # what differs from a branch or commit
 *
 * Changed files are linted; every test that reaches one of them through its imports is run. The type
 * check always covers everything, since it remembers what it has already seen.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { importGraph, reaching, ROOT } from './imports.ts';

const git = (...args: string[]) => execFileSync('git', ['-c', 'core.quotePath=false', ...args, '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
const since = process.argv[2] ?? 'HEAD';
const changed = [...new Set([...git('diff', '--name-only', since), ...git('ls-files', '--others', '--exclude-standard')])];

const reached = reaching(importGraph(), changed);
// Anything that is not a module may be read by any test: a fixture, a stylesheet, the lock file.
const loose = changed.filter((file) => /^(tests\/fixtures|package)/.test(file));
const tests = [...reached].filter((file) => /\.test\.ts$/.test(file) && existsSync(path.join(ROOT, file))).sort();
const lintable = changed.filter((file) => /\.(tsx?|mjs)$/.test(file) && existsSync(path.join(ROOT, file)));

const run = (title: string, command: string, args: string[]) => {
  console.log(`\n${title}`);
  const { status } = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
};

if (lintable.length) run(`Lint: ${lintable.length} files`, 'npx', ['--no-install', 'eslint', ...lintable]);
run('Types', 'npx', ['--no-install', 'tsc', '--noEmit']);
if (loose.length) run(`All tests, since ${loose[0]} changed`, 'npm', ['test']);
else if (tests.length) run(`Tests: ${tests.length} files`, process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', '--test', ...tests]);
else console.log('\nNo test reaches the change.');
