/**
 * The linker follows names from file to file with nothing but the texts. Here it does so for this whole repository, and TypeScript's
 * checker, which has all types and all packages at hand, has to come to the same place for every single name.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { importGraph } from '../../scripts/imports.ts';
import { link } from '../../src/atlas/linker.ts';
import { compareNames, programOf } from '../mirror/checker.ts';
import { repository, ROOT } from '../mirror/judge.ts';

const files = repository();
const graph = importGraph();
const linked = link(files);

test('every name of this repository leads to where the checker finds it, and all others lead outside', (t) => {
  const program = programOf(files);
  const checker = program.getTypeChecker();
  const sum = { compared: 0, inside: 0, wrong: [] as string[] };
  for (const [name, file] of linked.files) {
    const { compared, inside, wrong } = compareNames(program.getSourceFile(path.join(ROOT, name))!, checker, file, files);
    sum.compared += compared;
    sum.inside += inside;
    sum.wrong.push(...wrong);
  }
  t.diagnostic(`${sum.compared} names, ${sum.inside} of them defined here`);
  assert.deepEqual(sum.wrong.slice(0, 20), []);
  assert.ok(sum.inside > 50_000);
});

test('the modules need each other as the graph of imports says', () => {
  for (const [name, { imports, importedBy }] of linked.files) {
    assert.deepEqual([...imports].sort(), graph.get(name)!.filter((other) => files.has(other)).sort(), name);
    for (const other of importedBy) assert.ok(linked.files.get(other)!.imports.includes(name));
  }
});

/** Where each name of a file leads, as `name > place`. The names of files have no endings here, and all of them lie in `src`. */
function leads(files: Record<string, string>, name: string): string[] {
  const texts = new Map(Object.entries(files).map(([each, text]) => [`src/${each}`, text]));
  const { files: all } = link(texts);
  return all.get(`src/${name}`)!.occurrences.map(({ at, end, target }) => {
    const place = target && `${target.path.slice(4)}:${texts.get(target.path)!.slice(target.at, target.end) || '*'}@${target.at}`;
    return `${files[name].slice(at, end)} > ${place ?? 'outside'}`;
  });
}

test('a name is followed through every module that only hands it on', () => {
  const files = {
    'a.ts': 'export const one = 1; export default function two() {} export type one = 2;',
    'b.ts': "export { one as eins, default as zwei } from './a'; export * as all from './a.ts';",
    'c/index.ts': "import { eins } from '../b'; export { eins as un }; export * from '@/b'; import two from '../a'; export default two;",
  };
  const top = (text: string) => leads({ ...files, 'd.ts': text }, 'd.ts');
  assert.deepEqual(top("import { un, zwei } from './c'; un; zwei;"), [
    'un > a.ts:one@13', 'zwei > a.ts:two@46', 'un > a.ts:one@13', 'zwei > a.ts:two@46',
  ]);
  assert.deepEqual(top("import drei from '@/c'; drei;"), ['drei > a.ts:two@46', 'drei > a.ts:two@46']);
  assert.deepEqual(top("import { all as x } from './c/'; x.one;"), ['all > a.ts:*@0', 'x > a.ts:*@0', 'x > a.ts:*@0', 'one > a.ts:one@13']);
  // A default is the only thing that is not handed on with everything.
  assert.deepEqual(leads({ ...files, 'e.ts': "export * from './a';", 'd.ts': "import one from './e';" }, 'd.ts'), ['one > outside']);
  // The same name as a type is another thing.
  assert.deepEqual(top("import { un } from './c'; let a: un;").at(-1), 'un > a.ts:one@67');
  assert.deepEqual(top("import * as x from './a'; let a: x.one; x.three; <x>1;").slice(1), [
    'x > a.ts:*@0', 'one > a.ts:one@67', 'x > a.ts:*@0', 'three > outside', 'x > a.ts:*@0',
  ]);
  assert.ok(top("import { one } from 'a'; import { two } from './none'; one; two;").every((each) => / > outside$/.test(each)));
});

test('modules that hand on everything of each other come to an end, whoever is asked first', () => {
  const files = {
    'a.ts': "export * from './b';",
    'b.ts': "export * from './a'; export * from './c'; export * from './b';",
    'c.ts': "export const x = 1; export { y } from './d'; export { z } from './e';",
    'd.ts': "export { y } from './c';",
    'e.ts': "import { z } from './c'; export { z };",
  };
  for (const order of [['b', 'a'], ['a', 'b']]) {
    const [first, second] = order;
    const text = `import { x, y, z } from './${first}'; import { x as again } from './${second}';`;
    assert.deepEqual(leads({ ...files, 'f.ts': text }, 'f.ts'), [
      'x > c.ts:x@13', 'y > outside', 'z > outside', 'x > c.ts:x@13', 'again > c.ts:x@13',
    ]);
  }
});

test('a chain of a thousand modules is followed to its end', () => {
  const chain = Array.from({ length: 1000 }, (_, i) => [`${i}.ts`, i ? `export * from './${i - 1}';` : 'export let a;']);
  assert.deepEqual(leads({ ...Object.fromEntries(chain), 'z.ts': "import { a } from './999';" }, 'z.ts'), ['a > 0.ts:a@11']);
});

test('the uses of a declaration are the links that lead to it', () => {
  let count = 0;
  for (const [name, { occurrences }] of linked.files) {
    for (const { at, end, target } of occurrences) {
      if (!target) continue;
      count += 1;
      assert.ok(at % 16 || linked.usesOf(target.path, target.at).some((use) => use.path === name && use.at === at && use.end === end));
    }
  }
  for (const [name, { declarations }] of linked.files) {
    for (const at of new Set([0, ...declarations.map((each) => each.at)])) count -= linked.usesOf(name, at).length;
  }
  assert.equal(count, 0);
  assert.deepEqual(linked.usesOf('src/none.ts', 1), []);
});

test('every piece of a text has a look, and only space is left between them', () => {
  const text = `// Adds
    import { Box, other } from 'x'; /* two */
    const add = <T,>(a: T, b = 1n) => <Box at={add(a, /b/g)}>It is {\`\${b.c(d.e)}\`}</Box>;
    class C { #f; g() {} } C; function h() {} h; let i: Box; // end`;
  const { pieces } = link(new Map([['a.tsx', text]])).files.get('a.tsx')!;
  const looks = (look: string) => pieces.filter((each) => each.look === look).map(({ at, end }) => text.slice(at, end)).join(' ');
  assert.equal(looks('comment'), '// Adds /* two */ // end');
  assert.equal(looks('keyword'), 'import from const class function let');
  assert.equal(looks('function'), 'add add c g h h');
  assert.equal(looks('type'), 'T T C C Box');
  assert.equal(looks('parameter'), 'a b a b');
  assert.equal(looks('name'), 'Box other d e #f i');
  assert.equal(looks('tag'), 'Box Box');
  assert.equal(looks('attribute'), 'at');
  assert.equal(looks('number'), '1n');
  assert.equal(looks('pattern'), '/b/g');
  let end = 0;
  for (const piece of pieces) {
    assert.match(text.slice(end, piece.at), /^\s*$/);
    ({ end } = piece);
  }
  assert.equal(end, text.length);
});

test('a file that cannot be read is named in the error', () => {
  assert.throws(() => link(new Map([['a.ts', 'a;'], ['b/c.ts', 'let a;\nlet = ;']])), /^Error: b\/c\.ts:2:\d+ [A-Z]/);
});
