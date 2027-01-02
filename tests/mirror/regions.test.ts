/**
 * How far a decision reaches, found a second time in the way in which it is defined: a step is passed by every way to the end if the end
 * cannot be reached once that step is taken out. This takes one search for every pair of steps, and needs no tree.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileModule } from '../../src/mirror/machine/compile/module.ts';
import type { FunctionCode } from '../../src/mirror/machine/frame.ts';
import { meetings, waysOf } from '../../src/mirror/why/regions.ts';
import { importGraph, ROOT } from '../../scripts/imports.ts';
import { forAll, type Gen } from '../support/property.ts';

/** From where the end can be reached without passing `without`. */
function reaching(ways: readonly (readonly number[])[], without = -1): Uint8Array {
  const reached = new Uint8Array(ways.length + 1);
  reached[ways.length] = 1;
  for (let isDone = false; !isDone;) {
    isDone = true;
    for (let at = ways.length - 1; at >= 0; at--) {
      if (reached[at] || at === without || !ways[at].some((to) => reached[to])) continue;
      reached[at] = 1;
      isDone = false;
    }
  }
  return reached;
}
/** The same by definition. Of all steps that cannot be avoided, the first is the one from which all others still cannot be. */
function byHand(ways: readonly (readonly number[])[]): number[] {
  const end = ways.length;
  const all = reaching(ways);
  const without = ways.map((_, at) => reaching(ways, at));
  const cannotAvoid = (at: number, other: number) => other !== at && !without[other][at];
  return ways.map((_, at) => {
    if (!all[at]) return end;
    const passed = ways.flatMap((_, other) => (all[other] && cannotAvoid(at, other) ? [other] : []));
    return passed.find((one) => passed.every((other) => other === one || cannotAvoid(one, other))) ?? end;
  });
}

const maze: Gen<number[][]> = (random) => {
  const count = 1 + Math.floor(random() * 14);
  return Array.from({ length: count }, (_, at) => Array.from({ length: 1 + Number(random() < 0.5) }, () => (random() < 0.6 ? Math.min(count, at + 1) : Math.floor(random() * (count + 1)))));
};

test('a region ends at the first step that no way to the end avoids', () => {
  forAll(maze, (ways) => assert.deepEqual([...meetings(ways)], byHand(ways)), { runs: 2000 });
});

test('and so it does in every function of this site that is not too long to be looked through by hand', () => {
  let count = 0;
  const visit = (code: FunctionCode) => {
    const ways = waysOf(code);
    if (ways.length <= 120) {
      assert.deepEqual([...meetings(ways)], byHand(ways), `${code.file.path}, ${code.name}`);
      count++;
    }
    code.codes.forEach(visit);
  };
  for (const path of importGraph(['src']).keys()) if (/^src\/(mirror|decide|silicon|compile|ground|exact)\/.*\.ts$/.test(path)) visit(compileModule(path, readFileSync(`${ROOT}/${path}`, 'utf8'), false).code);
  assert.ok(count > 1000, String(count));
});

/** The steps of `f` and where the region of its first step of that kind ends, as the text that stands there. */
test('what is decided in a try reaches to where the paths come together behind it', () => {
  const ends = (body: string, of: string) => {
    const source = `export function f(a, b) { ${body} }`;
    const [code] = compileModule('own.ts', source, false).code.codes;
    const at = [...Array(code.words.length / 2).keys()].find((i) => code.places[i * 2] === source.indexOf(of) || source.slice(code.places[i * 2], code.places[i * 2 + 1]) === of);
    const ways = waysOf(code);
    // The fork that stands for the whole statement follows its condition.
    let fork = at!;
    while (ways[fork].length < 2) fork++;
    const end = meetings(ways)[fork];
    return end === ways.length ? 'the end' : source.slice(code.places[end * 2], code.places[end * 2 + 1]);
  };
  assert.equal(ends('if (a) b = 1; b = 2;', 'a) b'.slice(0, 1)), '2');
  assert.equal(ends('if (b > 1) return 1; b = 2;', 'b > 1'), 'the end');
  assert.equal(ends('try { if (b > 1) throw 5; a = 3; } catch { a = 4; } b = 2;', 'b > 1'), '2');
  assert.equal(ends('while (b > 1) { if (a) continue; b--; } b = 2;', 'b > 1'), '2');
});
