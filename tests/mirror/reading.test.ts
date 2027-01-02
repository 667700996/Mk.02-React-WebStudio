/**
 * A program is made as a tree, written down with as few brackets as it can do with, and read again. What comes back has to be the same tree.
 * So the parser is held against the table of how tightly each operator binds, and no other parser is needed for it.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from '../../src/mirror/language/parse.ts';
import { forAll } from '../support/property.ts';

/** How tightly each binds. The power is the only one that starts from the right. */
const BINDS: Record<string, number> = {
  '||': 3, '&&': 4, '|': 5, '^': 6, '&': 7, '==': 8, '!==': 8, '<': 9, '>=': 9, in: 9, instanceof: 9, '<<': 10, '>>>': 10, '+': 11, '-': 11, '*': 12, '/': 12, '%': 12, '**': 13,
};
const UNARY = 14;
const CALL = 17;
const ALONE = 20;

type Tree = [kind: string, ...parts: (Tree | string)[]];
type Written = { text: string; binds: number };

const tree = (random: () => number): Tree => {
  const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)];
  const make = (depth: number): Tree => {
    const part = () => make(depth + 1);
    const kind = depth > 4 ? 'name' : pick(['name', 'name', 'number', 'text', 'binary', 'binary', 'binary', 'unary', 'choice', 'assign', 'member', 'at', 'call', 'new', 'list', 'object', 'arrow', 'template', 'pattern', 'maybe']);
    switch (kind) {
      case 'name': return [kind, pick(['a', 'b', 'of', 'get', 'type', 'async', '$1', 'π'])];
      case 'number': return [kind, pick(['0', '1.5', '1e3', '0xff', '7n'])];
      case 'text': return [kind, pick(["'a'", "'/'", '"}"'])];
      case 'pattern': return [kind, pick(['/a/g', '/[/]/', '/\\//'])];
      case 'binary': return [kind, pick(Object.keys(BINDS)), part(), part()];
      case 'unary': return [kind, pick(['-', '!', '~', 'typeof', 'void']), part()];
      case 'choice': return [kind, part(), part(), part()];
      case 'assign': return [kind, pick(['=', '+=', '??=']), pick(['a', 'b']), part()];
      case 'member': return [kind, part(), pick(['x', 'delete', 'if'])];
      case 'maybe': return [kind, part(), 'x'];
      case 'list': return [kind, ...Array.from({ length: Math.floor(random() * 3) }, part)];
      case 'arrow': return [kind, pick(['', 'a', 'a, b']), part()];
      case 'object': case 'template': return [kind, part()];
      default: return [kind, part(), part()];
    }
  };
  return make(0);
};

/** With brackets only where the tree would fall apart without them, and the spaces left out where they can be. */
function write([kind, ...parts]: Tree): Written {
  const inside = (part: Tree | string, least: number) => {
    const { text, binds } = write(part as Tree);
    return binds < least ? `(${text})` : text;
  };
  const [first, second, third] = parts as [Tree, Tree, Tree];
  const word = parts[0] as string;
  switch (kind) {
    case 'name': case 'number': case 'text': case 'pattern': return { text: word, binds: ALONE };
    case 'binary': {
      const binds = BINDS[word];
      const isPower = word === '**';
      // Before a power nothing may stand that would leave it open what is raised.
      return { text: `${inside(second, isPower ? UNARY + 1 : binds)} ${word} ${inside(third, isPower ? binds : binds + 1)}`, binds };
    }
    case 'unary': return { text: `${word} ${inside(second, UNARY)}`, binds: UNARY };
    case 'choice': return { text: `${inside(first, 3)}?${inside(second, 1)}:${inside(third, 1)}`, binds: 2 };
    case 'assign': return { text: `${parts[1] as string}${word}${inside(third, 1)}`, binds: 1 };
    case 'member': return { text: `${first[0] === 'number' ? `(${inside(first, CALL)})` : inside(first, CALL)}.${parts[1] as string}`, binds: CALL };
    case 'maybe': return { text: `(${first[0] === 'number' ? `(${inside(first, CALL)})` : inside(first, CALL)}?.${parts[1] as string})`, binds: ALONE };
    case 'at': return { text: `${inside(first, CALL)}[${inside(second, 0)}]`, binds: CALL };
    case 'call': return { text: `${inside(first, CALL)}(${inside(second, 1)})`, binds: CALL };
    case 'new': return { text: `new (${inside(first, 0)})(${inside(second, 1)})`, binds: CALL };
    case 'list': return { text: `[${parts.map((part) => inside(part, 1)).join(',')}]`, binds: ALONE };
    case 'object': return { text: `{k:${inside(first, 1)}}`, binds: ALONE };
    case 'arrow': {
      // What begins with a brace would be taken for the body of a function.
      const body = inside(second, 1);
      return { text: `(${word})=>${body.startsWith('{') ? `(${body})` : body}`, binds: 1 };
    }
    default: return { text: `\`}${'${'}${inside(first, 0)}}{\``, binds: ALONE };
  }
}

type Node = { type: string; at: number; end: number } & Record<string, unknown>;
/** The same kind of tree from what the parser says. */
function read(node: Node, source: string): Tree {
  const go = (name: string) => read(node[name] as Node, source);
  const all = (name: string) => (node[name] as Node[]).map((each) => read(each, source));
  const word = source.slice(node.at, node.end);
  const { operator } = node as unknown as { operator: string };
  switch (node.type) {
    case 'Identifier': return ['name', node.name as string];
    case 'Literal': return [node.regex ? 'pattern' : typeof node.value === 'string' ? 'text' : 'number', word];
    case 'BinaryExpression': case 'LogicalExpression': return ['binary', operator, go('left'), go('right')];
    case 'UnaryExpression': return ['unary', operator, go('argument')];
    case 'ConditionalExpression': return ['choice', go('test'), go('consequent'), go('alternate')];
    case 'AssignmentExpression': return ['assign', operator, go('left')[1], go('right')];
    case 'MemberExpression': return node.computed ? ['at', go('object'), go('property')] : [node.optional ? 'maybe' : 'member', go('object'), go('property')[1]];
    case 'ChainExpression': return go('expression');
    case 'CallExpression': return ['call', go('callee'), ...all('arguments')];
    case 'NewExpression': return ['new', go('callee'), ...all('arguments')];
    case 'ArrayExpression': return ['list', ...all('elements')];
    case 'ObjectExpression': return ['object', read((node.properties as Node[])[0].value as Node, source)];
    case 'ArrowFunctionExpression': return ['arrow', all('params').map(([, name]) => name).join(', '), go('body')];
    case 'TemplateLiteral': return ['template', ...all('expressions')];
    default: throw new Error(node.type);
  }
}

test('what is written with as few brackets as possible is read as it was meant', () => {
  forAll(tree, (made) => {
    const { text } = write(made);
    const source = `x = (${text});`;
    const [statement] = parse(source).program.body as unknown as { expression: { right: Node } }[];
    assert.deepEqual(read(statement.expression.right, source), made, text);
  }, { runs: 2000 });
});

/** A line that takes something from another module or gives something away. `names`: what it is called there and here. */
type Trade = { way: 'import' | 'export'; isType: boolean; main: string | null; all: string | null | undefined; names: { isType: boolean; there: string; here: string }[] | null; from: string };
const WORDS = ['a', 'type', 'from', 'as', 'of', 'async', 'β'];
const THERE = [...WORDS, 'default', 'if', "'two words'"];

const trade = (random: () => number): Trade => {
  const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)];
  const way = pick(['import', 'export'] as const);
  const isImport = way === 'import';
  const isWhole = random() < 0.3;
  const main = isImport && random() < 0.4 ? pick(['a', 'b', 'of']) : null;
  const isType = main === null && random() < 0.3;
  const names = Array.from({ length: Math.floor(random() * 4) }, () => ({ isType: !isType && random() < 0.3, there: pick(THERE), here: pick(isImport ? WORDS : THERE) }));
  return { way, isType, main, all: isWhole ? (isImport ? pick(WORDS) : pick([null, ...THERE])) : undefined, names: isWhole || (main && random() < 0.5) ? null : names, from: pick(['./a.ts', 'react', '#x']) };
};

/** In as few words as it can be said. What has the same name on both sides is named once. */
function writeTrade({ way, isType, main, all, names, from }: Trade): string {
  const named = names?.map((each) => `${each.isType ? 'type ' : ''}${each.there === each.here && /^[aβ]$/.test(each.here) ? each.here : `${each.there} as ${each.here}`}`);
  const parts = [main, all === undefined ? null : all === null ? '*' : `* as ${all}`, named ? `{${named.join(',')}}` : null];
  return `${way}${isType ? ' type' : ''} ${parts.filter((part) => part !== null).join(',')} from '${from}'`;
}
function readTrade(node: Node): Trade {
  const textOf = (name: unknown) => (name as { name?: string; raw?: string } | null)?.name ?? (name as { raw: string } | null)?.raw ?? null;
  const isImport = node.type === 'ImportDeclaration';
  const specifiers = (node.specifiers ?? []) as (Node & { type: string })[];
  const of = (kind: string) => specifiers.filter(({ type }) => type === kind);
  const names = of(isImport ? 'ImportSpecifier' : 'ExportSpecifier').map((each) => ({
    isType: (each.importKind ?? each.exportKind) === 'type', there: textOf(isImport ? each.imported : each.local)!, here: textOf(isImport ? each.local : each.exported)!,
  }));
  const [main] = of('ImportDefaultSpecifier');
  const [whole] = of('ImportNamespaceSpecifier');
  return {
    way: isImport ? 'import' : 'export', isType: (node.importKind ?? node.exportKind) === 'type', main: main ? textOf(main.local) : null,
    all: node.type === 'ExportAllDeclaration' ? textOf(node.exported) : whole ? textOf(whole.local) : undefined, names, from: (node.source as { value: string }).value,
  };
}

test('what a module takes and gives is read from every form in which it can be said', () => {
  forAll((random) => Array.from({ length: 1 + Math.floor(random() * 4) }, () => trade(random)), (lines) => {
    const text = lines.map(writeTrade).join('\n');
    // Where no names are listed, an empty list comes back.
    assert.deepEqual((parse(text).program.body as unknown as Node[]).map(readTrade), lines.map((line) => ({ ...line, names: line.names ?? [] })), text);
  }, { runs: 1000 });
});

/** A tag with what is in it, a text, or a name of the program in braces. */
type Tag = string | { name: string; given: [name: string, value: string | Tag | null][]; inside: Tag[] } | { braces: string };
const tag = (random: () => number): Tag => {
  const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)];
  const make = (depth: number): Tag => {
    const few = <T>(most: number, one: () => T) => Array.from({ length: depth > 3 ? 0 : Math.floor(random() * most) }, one);
    const inside = few(5, () => {
      const kind = random();
      return kind < 0.4 ? pick(["it's // no comment", ' ', '\n  two\n', '"', '&amp; = ;']) : kind < 0.6 ? { braces: pick(['a', 'of', '']) } : make(depth + 1);
    });
    // Two texts beside each other would be one.
    const apart = inside.filter((each, i) => typeof each !== 'string' || typeof inside[i - 1] !== 'string');
    const given = few(3, (): [string, string | Tag | null] => [pick(['a', 'aria-label', 'xlink:href', 'class']), pick([null, "it's", '<b>', '{}'])]);
    return { name: pick(['a', 'my-tag', 'A.B.c', 'svg:g', '']), given, inside: apart };
  };
  return make(0);
};
function writeTag(made: Tag): string {
  if (typeof made === 'string') return made;
  if ('braces' in made) return `{${made.braces}}`;
  const given = made.name ? made.given.map(([name, value]) => ` ${name}${value === null ? '' : `="${value as string}"`}`).join('') : '';
  return made.name && !made.inside.length ? `<${made.name}${given}/>` : `<${made.name}${given}>${made.inside.map(writeTag).join('')}</${made.name}>`;
}
function readTag(node: Node, source: string): Tag {
  if (node.type === 'JSXText') return node.raw as string;
  if (node.type === 'JSXExpressionContainer') return { braces: source.slice((node.expression as Node).at, (node.expression as Node).end) };
  const { name, attributes } = (node.openingElement ?? { name: null, attributes: [] }) as { name: Node | null; attributes: (Node & { name: Node; value: { value: string } | null })[] };
  const textOf = ({ at, end }: Node) => source.slice(at, end);
  return { name: name ? textOf(name) : '', given: attributes.map((each) => [textOf(each.name), each.value?.value ?? null]), inside: (node.children as Node[]).map((each) => readTag(each, source)) };
}

test('tags come back with everything in them, and the text between them is no program', () => {
  forAll(tag, (made) => {
    const text = `x = ${writeTag(made)} / 2; // the program goes on`;
    const [{ expression }] = parse(text, true).program.body as unknown as { expression: { right: { left: Node } } }[];
    const wanted = typeof made === 'object' && 'name' in made && !made.name ? { ...made, given: [] } : made;
    const bare = (each: Tag): Tag => (typeof each === 'object' && 'inside' in each ? { ...each, given: each.name ? each.given : [], inside: each.inside.map(bare) } : each);
    assert.deepEqual(readTag(expression.right.left, text), bare(wanted), text);
  }, { runs: 1000 });
});
