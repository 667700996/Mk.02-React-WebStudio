/**
 * Tries the tests that each source page offers and writes down which one to begin with, in src/atlas/firstTests.json. Worth running
 * after tests were added or moved.
 *
 *     npm run rehearse
 */
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { bestOf } from '../src/atlas/rehearse.ts';
import { allModules, pieceOf, trials } from '../src/lib/sourceAtlas.ts';

type Found = [path: string, first: [test: string, name: string] | null];

/** What one thread finds out about every so many-th file. */
function part({ from, of }: { from: number; of: number }): Found[] {
  const pieces = new Map(trials().files.map((path) => [path, pieceOf(path)]));
  return allModules().filter((_, i) => i % of === from).flatMap(({ path }): Found[] => {
    const choices = trials().choicesFor(path);
    if (!choices.length) return [];
    const best = bestOf(pieces, path, choices);
    return best === choices[0] ? [] : [[path, best && [best.test, best.name]]];
  });
}

if (isMainThread) {
  const threads = Math.max(1, availableParallelism() - 2);
  const parts = await Promise.all(Array.from({ length: threads }, (_, from) => new Promise<Found[]>((resolve, reject) => {
    new Worker(new URL(import.meta.url), { workerData: { from, of: threads } }).once('message', resolve).once('error', reject);
  })));
  const found = parts.flat().sort(([a], [b]) => (a < b ? -1 : 1));
  writeFileSync('src/atlas/firstTests.json', `{\n${found.map(([path, first]) => `  ${JSON.stringify(path)}: ${JSON.stringify(first)}`).join(',\n')}\n}\n`);
  console.log(`${found.length} files do not begin with the nearest test, ${found.filter(([, first]) => !first).length} of them because nothing runs there.`);
} else parentPort!.postMessage(part(workerData as { from: number; of: number }));
