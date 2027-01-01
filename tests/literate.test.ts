import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sourceModules } from '../src/lib/sourceIndex.ts';
import { describeSource, parseInline, parseLiterate as split, parseProse } from '../src/lib/literate.ts';
import { parse } from '../src/mirror/language/parse.ts';

const parseLiterate = (text: string, jsx = true) => split(text, parse(text, jsx).comments);

const source = [
  "'use client';",
  '',
  "import x from 'y';",
  '',
  '/**',
  ' * # Title',
  ' *',
  ' * Uses `a * b` and **care**.',
  ' *',
  ' *     x″ + x = 0',
  ' */',
  'export const a = 1;',
  '',
  '// Two line',
  '// comment.',
  'function f() {',
  '  // indented stays code',
  '  return 1;',
  '}',
  'const shader = `',
  '// GLSL comment, not prose',
  'void main() {}',
  '`;',
].join('\n');

test('splits at top-level comments and keeps line numbers', () => {
  const sections = parseLiterate(source);
  assert.equal(sections.length, 3);
  assert.deepEqual(sections[0], { prose: [], code: "'use client';\n\nimport x from 'y';", line: 1, at: 0 });
  assert.equal(sections[1].line, 12);
  assert.equal(sections[1].code, 'export const a = 1;');
  assert.equal(sections[2].line, 16);
  assert.match(sections[2].code, /\/\/ indented stays code/);
  assert.match(sections[2].code, /\/\/ GLSL comment, not prose/);
});

test('JSDoc becomes structured prose', () => {
  const [, doc] = parseLiterate(source);
  assert.deepEqual(doc.prose[0], { kind: 'heading', level: 1, content: [{ kind: 'text', text: 'Title' }] });
  assert.deepEqual(doc.prose[1], {
    kind: 'paragraph',
    content: [
      { kind: 'text', text: 'Uses ' },
      { kind: 'code', text: 'a * b' },
      { kind: 'text', text: ' and ' },
      { kind: 'strong', text: 'care' },
      { kind: 'text', text: '.' },
    ],
  });
  assert.deepEqual(doc.prose[2], { kind: 'pre', text: 'x″ + x = 0' });
});

test('inline emphasis needs word boundaries; arithmetic is left alone', () => {
  assert.deepEqual(parseInline('a *word* here'), [
    { kind: 'text', text: 'a ' },
    { kind: 'em', text: 'word' },
    { kind: 'text', text: ' here' },
  ]);
  assert.deepEqual(parseInline('2 * 3 * 4'), [{ kind: 'text', text: '2 * 3 * 4' }]);
});

test('lists, numbered and bulleted, with continuation lines', () => {
  const blocks = parseProse(['1. **One** first', '   continues', '2. Two', '', '- dash']);
  assert.equal(blocks.length, 2);
  assert.deepEqual(blocks[0].kind === 'list' && blocks[0].items.map((item) => item.length), [2, 1]);
  assert.ok(blocks[1].kind === 'list' && !blocks[1].ordered);
});

test('lint directives stay with the code', () => {
  const [section] = parseLiterate('// eslint-disable-next-line no-console\nconsole.log(1);');
  assert.equal(section.prose.length, 0);
  assert.match(section.code, /eslint-disable/);
});

test('every listed module parses without losing a single code line', () => {
  const isComment = (line: string) => /^(\/\/(?!\/)|\/\*| \*)/.test(line) && !/^\/\/\s*(eslint|@ts-)/.test(line);
  for (const file of sourceModules.map((entry) => entry.path)) {
    const text = readFileSync(file, 'utf8');
    const sections = parseLiterate(text, file.endsWith('x'));
    const kept = sections.flatMap((section) => section.code.split('\n')).filter((line) => line.trim());
    // Every line that is plainly code survives, in order…
    const plain = text.split('\n').filter((line) => line.trim() && !isComment(line));
    let cursor = 0;
    for (const line of kept) if (line === plain[cursor]) cursor++;
    assert.equal(cursor, plain.length, `${file}: lost "${plain[cursor]}"`);
    // …and the only comment-looking lines kept as code are those inside template literals (shader source).
    kept.filter(isComment).forEach((line) => assert.match(line, /^\/\/ /, `${file}: "${line}"`));
    // Every section's line number points at its first line of code.
    const lines = text.split('\n');
    for (const { code, line, at } of sections) {
      if (!code) continue;
      assert.equal(lines[line - 1], code.split('\n')[0], file);
      assert.equal(text.slice(at, at + code.length), code, file);
    }
  }
});

test('the lexer is not fooled by backticks in strings, regexes, or nested substitutions', () => {
  const sections = parseLiterate(
    [
      "const tick = '`';",
      'const re = /`/g;',
      'const f = () => { return /`/.test(x); };',
      'const nested = `a ${`b ${c}`} d`;',
      'const ratio = a / b / c;',
      'if (x) /[`]/.test(y);',
      '// still prose',
      'const done = 1;',
    ].join('\n'),
  );
  assert.equal(sections.length, 2);
  assert.deepEqual(sections[1].prose, [{ kind: 'paragraph', content: [{ kind: 'text', text: 'still prose' }] }]);
});

test('what follows tags and patterns with a backtick in them is still prose', () => {
  for (const line of ['const a = <p>a</p>; const t = `x`;', 'const b = <Box {...props} />; const t = `x`;', 'if (x) {} /`/.test(y);']) {
    assert.deepEqual(parseLiterate(`${line}\n// prose\nconst after = 1;`).map(({ code }) => code), [line, 'const after = 1;'], line);
  }
});

test('comments on lines that follow each other are one paragraph, and an empty line parts them', () => {
  const [{ prose }] = parseLiterate('// One\n// sentence.\n\n// Another.\n/* And a third. */\nrun();');
  assert.deepEqual(prose.map((block) => block.kind === 'paragraph' && block.content), ['One sentence.', 'Another.', 'And a third.'].map((text) => [{ kind: 'text', text }]));
});

test('a comment beside code stays in it', () => {
  assert.deepEqual(parseLiterate('/* here */ run();\nstop(); // there\n').map(({ prose, code }) => [prose.length, code]), [[0, '/* here */ run();\nstop(); // there']]);
});

test('describes a listing by code, commentary and size', () => {
  const stats = describeSource('/** a */\nconst x = 1;\n\n// b\nconst y = 2;');
  assert.deepEqual(stats, { lines: 5, code: 2, comment: 2 });
});

test('display blocks keep internal blank lines but not trailing ones', () => {
  assert.deepEqual(parseProse(['    a', '', '    b', '', 'after']), [
    { kind: 'pre', text: 'a\n\nb' },
    { kind: 'paragraph', content: [{ kind: 'text', text: 'after' }] },
  ]);
});
