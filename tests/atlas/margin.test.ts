import assert from 'node:assert/strict';
import test from 'node:test';
import { parseLiterate } from '../../src/lib/literate.ts';
import { cutSections } from '../../src/lib/margin.ts';
import { codeFiles, readSource } from '../../src/lib/sourceFiles.ts';
import { parse } from '../../src/mirror/language/parse.ts';
import { endsOf } from '../../src/mirror/language/syntax.ts';

const cut = (source: string, jsx = false) => {
  const { program, comments } = parse(source, jsx);
  return { pieces: cutSections(source, parseLiterate(source, comments), comments, endsOf(program)), comments };
};
const textOf = (prose: { kind: string; content?: { text: string }[] }[]) => prose.map(({ content }) => content?.map(({ text }) => text).join('')).join('\n');

const block = (...lines: string[]) => lines.join('\n');

test('a note stands beside what it describes, and not beside what comes after', () => {
  const source = block(
    '/** Makes one. */', 'function make() {', '  let a = 1;', '', '  /** Counts on. */', '  function count() {', '    a++;', '    return a;', '  }', '',
    '  function other() {', '    return 0;', '  }', '  return { count, other };', '}', '', 'const after = 2;',
  );
  const { pieces } = cut(source);
  assert.equal(pieces.length, 1);
  assert.deepEqual(pieces[0].map(({ prose, line }) => [textOf(prose), line]), [['Makes one.', 2], ['Counts on.', 6], ['', 10]]);
});

test('a comment stays in the code if that has no room beside it', () => {
  const words = 'So many words about so little that they would stand far below the only line that they describe.';
  const { pieces } = cut(block('function f() {', `  // ${words}`, '  run();', '}'));
  assert.deepEqual(pieces[0].map(({ code }) => code.includes(words)), [true]);
});

test('short things in a row belong together, up to an empty line', () => {
  const { pieces } = cut(block('/** Two of them. */', 'const a = 1;', 'const b = 2;', '', 'const c = 3;'));
  assert.deepEqual(pieces[0].map(({ prose, code }) => [prose.length, code.trim()]), [[1, block('const a = 1;', 'const b = 2;')], [0, 'const c = 3;']]);
});

test('what a module says of itself is beside all that it takes from others', () => {
  const { pieces } = cut(block('/** What it is for. */', '', "import a from './a.ts';", "import b from './b.ts';", '', 'run(a, b);'));
  assert.equal(pieces[0].length, 1);
});

test('no line of any file is lost or told twice, and every note ends where its thing ends', () => {
  let notes = 0;
  for (const path of codeFiles()) {
    const source = readSource(path);
    const lines = source.split('\n');
    const { pieces, comments } = cut(source, path.endsWith('x'));
    const shown = new Map<number, string>();
    for (const { code, line, at, prose } of pieces.flat()) {
      if (code) assert.equal(source.slice(at, at + code.length), code, path);
      if (code) code.split('\n').forEach((text, i) => {
        assert.ok(!shown.has(line + i), `${path}:${line + i} twice`);
        shown.set(line + i, text);
      });
      if (prose.length) notes++;
    }
    const inComment = new Set<number>();
    for (const { at, end } of comments) {
      const first = source.slice(0, at).split('\n').length;
      for (let i = 0; i < source.slice(at, end).split('\n').length; i++) inComment.add(first + i);
    }
    lines.forEach((text, i) => {
      if (shown.has(i + 1)) assert.equal(shown.get(i + 1), text, `${path}:${i + 1}`);
      else assert.ok(!text.trim() || inComment.has(i + 1), `${path}:${i + 1} is missing: ${text}`);
    });
  }
  assert.ok(notes > 2000, `only ${notes} notes`);
});
