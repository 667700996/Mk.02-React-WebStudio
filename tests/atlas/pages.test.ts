/** The pages of the source, made from this repository itself: nothing of a file is lost on them, and everything they say can be checked against its text. */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createGuide, firstSentence } from '../../src/atlas/guide.ts';
import { escaped, htmlOf } from '../../src/atlas/html.ts';
import { mapOf } from '../../src/atlas/map.ts';
import { sourceModules, sourceSystems } from '../../src/lib/sourceIndex.ts';
import { allModules, everyName, findModule, namesOnPage, readModule, sourceMap } from '../../src/lib/sourceAtlas.ts';
import { codeFiles, readSource } from '../../src/lib/sourceFiles.ts';
import { forAll, gen } from '../support/property.ts';

const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot);/g, (_, name: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"' })[name]!);
const modules = allModules();

test('every file has a page, an address of its own and a system', () => {
  assert.deepEqual(modules.map(({ path }) => path).sort(), codeFiles().sort());
  assert.equal(new Set(modules.map(({ slug }) => slug)).size, modules.length);
  for (const { slug, path, system, title } of modules) {
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, path);
    assert.ok(system >= 0 && system < sourceSystems.length && title, path);
  }
  for (const { slug, path } of sourceModules) assert.equal(findModule(slug)?.path, path);
});

test('the lines on a page are those of the file, with their numbers', () => {
  for (const entry of modules) {
    const lines = readSource(entry.path).split('\n');
    for (const { html, line, end } of readModule(entry).sections.flat()) {
      if (!html) continue;
      const found = [...html.matchAll(/<span class="line" id="L(\d+)"[^>]*>(.*?)<\/span>(?=\n<span class="line"|<\/code>)/g)];
      assert.equal(found.length, end - line + 1, `${entry.path} from ${line}`);
      for (const [, number, text] of found) assert.equal(plain(text).trimEnd(), lines[Number(number) - 1].trimEnd(), `${entry.path}:${number}`);
    }
  }
});

test('a link leads to the line that gives the name out', () => {
  let followed = 0;
  const places = new Map(modules.map((entry) => [entry.slug, readSource(entry.path).split('\n')]));
  for (const entry of modules) {
    for (const { html } of readModule(entry).sections.flat()) {
      for (const [, slug, line, text] of html.matchAll(/ href="\/source\/([a-z0-9-]+)#L(\d+)" tabindex="-1">([^<]*)</g)) {
        const target = places.get(slug)![Number(line) - 1];
        followed++;
        // What is imported under another name stands there under its first one.
        if (!target.includes(text)) assert.match(readSource(entry.path), new RegExp(`\\b\\w+ as ${text}\\b|import ${text}\\b|, ${text} \\}|default`), `${entry.path}: ${text} leads to ${slug}:${line}`);
      }
    }
  }
  assert.ok(followed > 4000);
});

test('what is told of a name can be read in the file', () => {
  const entry = findModule('atlas-linker')!;
  const html = readModule(entry).sections.flat().map((section) => section.html).join('');
  const names = namesOnPage(entry);
  const numberOf = (name: string) => Number(new RegExp(`data-n="(\\d+)"[^>]*>${name}<`).exec(html)![1]);

  const own = names[numberOf('link')];
  assert.match(own.text, /^export function link\(/);
  assert.match(own.words, /^files: texts by their paths/);
  assert.equal(own.from, null);
  assert.ok(own.places.some(({ title }) => title === 'About a name'));
  assert.ok(own.uses >= own.places.length);

  const other = names[numberOf('parse')];
  assert.equal(other.from?.path, 'src/mirror/language/parse.ts');
  assert.match(other.text, /^export function parse\(/);
  assert.match(readSource(other.from!.path).split('\n')[other.line - 1], /function parse\(/);
});

test('names in the prose lead to what they mean, and only if that is plain', () => {
  const { leadOf } = readModule(findModule('atlas-linker')!);
  const line = readSource('src/atlas/linker.ts').split('\n').findIndex((text) => text.startsWith('export function link(')) + 1;
  assert.equal(leadOf('link'), `#L${line}`);
  assert.equal(leadOf('link()'), `#L${line}`);
  assert.match(leadOf('createSolver')!, /^\/source\/decide-solver#L\d+$/);
  assert.equal(leadOf('src/lib/spring.ts'), '/source/spring');
  for (const word of ['const x = 1', 'nowhere', 'src/nothing.ts', 'x']) assert.equal(leadOf(word), null, word);
  // Words of plain English, of the language itself, and names that mean something else inside the file.
  for (const [slug, word] of [['mirror-language-modules', 'type'], ['field-protocol', 'never'], ['atlas-typeset', 'known'], ['trace-clock', 'step'], ['shader-enclose', 'within']]) {
    assert.ok(readSource(findModule(slug)!.path).includes(word), `${slug}: ${word}`);
    assert.equal(readModule(findModule(slug)!).leadOf(word), null, `${slug}: ${word}`);
  }
  // What a file takes from another is what its comments mean, however plain the word.
  assert.match(readModule(findModule('atlas-guide')!).leadOf('link')!, /^\/source\/atlas-linker#L\d+$/);
});

test('a comment is told of what stands right under it, and of nothing else', () => {
  const text = [
    '// Two lines', '// that belong together.', 'export const one = 1; // Beside one.', 'export const two = 2;', '', '/** About nothing. */', '', 'export const three = 3;',
    'export function four() {', '  // Inside.', '  const five = 5;', '  return five;', '}', '/** An old one. */', '/** The one. */', 'export const six = 6;',
  ].join('\n');
  const guide = createGuide(new Map([['a.ts', text]]));
  const words = guide.files.get('a.ts')!.declarations.map(({ name, at, end }) => [name, guide.about({ path: 'a.ts', at, end }, 'a.ts').words]);
  assert.deepEqual(words, [['one', 'Two lines that belong together.'], ['two', ''], ['three', ''], ['four', ''], ['five', 'Inside.'], ['six', 'The one.']]);
});

test('every name that is given to others can be searched for', () => {
  const names = everyName();
  assert.ok(names.length > 1000);
  for (const [name, slug, line] of names) assert.ok(readSource(findModule(slug)!.path).split('\n')[line - 1].includes(name), `${slug}:${line} ${name}`);
});

test('the map shows every module below what it needs, in the column of its system', () => {
  const { modules: dots, arcs, systems, width, height } = sourceMap();
  assert.equal(dots.length, modules.length);
  let back = 0;
  for (let i = 0; i < arcs.length; i += 2) if (dots[arcs[i]].y >= dots[arcs[i + 1]].y) back++;
  // Only types that need each other in a circle can make a line run back.
  assert.ok(back <= 6, `${back} lines run back`);
  const columns = systems.map((_, system) => dots.filter((dot) => dot.system === system).map(({ x }) => x));
  columns.forEach((column, i) => i && assert.ok(Math.min(...column) > Math.max(...columns[i - 1])));
  assert.equal(new Set(dots.map(({ x, y }) => `${x} ${y}`)).size, dots.length);
  for (const { x, y } of dots) assert.ok(x >= 0 && y >= 0 && x <= width && y <= height);
});

test('any program that runs one way is drawn one way', () => {
  const programs = gen.array(gen.record({ from: gen.int(0, 29), to: gen.int(0, 29) }), 0, 90);
  forAll(programs, (pairs) => {
    const arcs = pairs.filter(({ from, to }) => from < to).flatMap(({ from, to }) => [from, to]);
    const { x, y } = mapOf(30, arcs, Array.from({ length: 30 }, (_, i) => i % 4), 4);
    for (let i = 0; i < arcs.length; i += 2) assert.ok(x[arcs[i]] < x[arcs[i + 1]]);
    for (let a = 0; a < 30; a++) for (let b = 0; b < a; b++) assert.ok(Math.hypot(x[a] - x[b], y[a] - y[b]) > 12);
  }, { runs: 100 });
});

test('the first sentence of a comment stops where it should', () => {
  assert.equal(firstSentence('/** How many, in 1.5 ms. Not more. */'), 'How many, in 1.5 ms.');
  assert.equal(firstSentence('/**\n * # A heading\n *\n * Two lines\n * of `words`\n *\n * And more.\n */'), 'Two lines of words');
  assert.equal(firstSentence('// Is it? Yes.'), 'Is it?');
  assert.equal(firstSentence('/** # Only a heading */'), '');
});

test('a name at the edge of a part, and a text over several lines, keep their looks', () => {
  const files = new Map([['a.ts', "export const text = `one\n<two> ${1} & \"three\"\n`;\nexport const again = text;\n"]]);
  const guide = createGuide(files);
  const source = files.get('a.ts')!;
  const marks = new Map([...guide.namesOf('a.ts').marks].map(([at, mark]) => [at, { ...mark, href: null }]));
  const html = htmlOf(source, { at: 0, end: source.length - 1 }, 1, guide.files.get('a.ts')!.pieces, marks);
  assert.equal(plain(html), source.trimEnd());
  assert.match(html, /id="L2"><span class="s">&lt;two&gt; \$\{<\/span>/);
  assert.equal(html.match(/data-n="0"/g)?.length, 2);
  assert.equal(html.match(/class="d"/g)?.length, 2);
  assert.equal(escaped('a < b && "c"'), 'a &lt; b &amp;&amp; &quot;c&quot;');
});
