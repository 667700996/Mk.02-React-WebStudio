/**
 * # What would show a file at work
 *
 * Nearly every file of this site is used by some test, and a test is the best example there is: it is small, it is real, and it says what
 * should come out. So for each file the tests are found that would show most of it. One that speaks of something from the file itself comes
 * first, and then those from which the file is only a few imports away.
 *
 * A test is of use here if everything it needs is written in this repository. Those that read from a disk or ask another program are not.
 */

import { parse } from '../mirror/language/parse.ts';
import type { Expression, Program, Span, Statement } from '../mirror/language/syntax.ts';
import { AROUND, STAND_INS } from '../mirror/world/standIns.ts';
import { linksOf, type Links } from './modules.ts';

/** So many tests can be chosen from. */
const OFFERED = 6;

export type Choice = { test: string; name: string };
type Needs = Links['needs'];
type Case = Choice & { /** How often it speaks of something from each file. */ spoken: ReadonlyMap<string, number>; size: number; away: ReadonlyMap<string, number> };

const NONE: Needs = new Map();

/** The names that a statement gives out at the outermost level. */
function namesIn(node: Statement): string[] {
  if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') return node.id ? [node.id.name] : [];
  return node.type === 'VariableDeclaration' ? node.declarations.flatMap(({ id }) => (id.type === 'Identifier' ? [id.name] : [])) : [];
}

/** `test('name', …)`: the name, if the statement is one of these and says it outright. */
function titleOf(node: Statement): string | null {
  const call: Expression | null = node.type === 'ExpressionStatement' ? node.expression : null;
  if (call?.type !== 'CallExpression' || call.callee.type !== 'Identifier' || call.callee.name !== 'test') return null;
  const [title] = call.arguments;
  return title?.type === 'Literal' && typeof title.value === 'string' ? title.value : null;
}

/** For every test of a file, how often it speaks of what comes from elsewhere, also through the helpers that stand beside it. */
function casesOf(program: Program, words: readonly (Span & { text: string })[], links: Links): { name: string; spoken: Map<string, number> }[] {
  const wordsIn = ({ at, end }: Span) => words.filter((word) => word.at >= at && word.end <= end).map(({ text }) => text);
  const helpers = new Map(program.body.flatMap((node) => namesIn(node).map((name) => [name, wordsIn(node)] as const)));
  return program.body.flatMap((node) => {
    const name = titleOf(node);
    if (name === null) return [];
    const spoken = new Map<string, number>();
    const asked = new Set<string>();
    const listen = (list: readonly string[]) => {
      for (const word of list) {
        const from = links.taken.get(word)?.from;
        if (from) spoken.set(from, (spoken.get(from) ?? 0) + 1);
        const helper = helpers.get(word);
        if (!helper || asked.has(word)) continue;
        asked.add(word);
        listen(helper);
      }
    };
    listen(wordsIn(node));
    return [{ name, spoken }];
  });
}

/** `site`: what each file of the site needs. `beside`: the texts of the tests and of what they have in common. */
export function createTrials(site: ReadonlyMap<string, { needs: Needs }>, beside: ReadonlyMap<string, string>) {
  const files = { has: (path: string) => site.has(path) || beside.has(path) };
  const read = new Map([...beside].map(([path, source]) => {
    const { program, tokens } = parse(source, path.endsWith('x'));
    return [path, { program, words: tokens.filter(({ kind }) => kind === 'name'), links: linksOf(path, source, program, tokens, files) }];
  }));
  const needsOf = (path: string): Needs => site.get(path)?.needs ?? read.get(path)?.links.needs ?? NONE;
  const meant = (name: string, path: string | null) => path ?? STAND_INS[name] ?? null;

  /** Everything that has to be there for a file to run, or null if something of it cannot be. */
  function reach(path: string): Set<string> | null {
    const met = new Set([path]);
    for (const each of met) {
      for (const [name, to] of needsOf(each)) {
        const file = meant(name, to);
        if (file === null) return null;
        met.add(file);
      }
    }
    return met;
  }

  /** How many imports lie between what a test speaks of and every other file. */
  function awayFrom(spoken: Iterable<string>): Map<string, number> {
    const away = new Map([...spoken].map((path) => [path, 0]));
    for (const [path, steps] of away) for (const to of needsOf(path).values()) if (to && !away.has(to)) away.set(to, steps + 1);
    return away;
  }

  const needed = new Set([AROUND]);
  const cases: Case[] = [];
  for (const [path, { program, words, links }] of read) {
    const reached = path.endsWith('.test.ts') ? reach(path) : null;
    if (!reached) continue;
    for (const each of reached) needed.add(each);
    for (const { name, spoken } of casesOf(program, words, links)) cases.push({ test: path, name, spoken, size: reached.size, away: awayFrom(spoken.keys()) });
  }

  return {
    /** All files that some test needs, and the tests themselves. */
    files: [...needed].sort(),
    /** What each of the names of other modules in a file means. */
    meaningsIn: (path: string): Record<string, string> =>
      Object.fromEntries([...needsOf(path)].flatMap(([name, to]) => (meant(name, to) === null ? [] : [[name, meant(name, to)!]]))),
    /** The tests that show a file at work, the nearest first. */
    choicesFor(path: string): Choice[] {
      const fitting = cases.filter(({ away }) => away.has(path));
      const isAbout = ({ test }: Case) => Number(path.split('/').includes(test.slice(test.lastIndexOf('/') + 1, -'.test.ts'.length)));
      fitting.sort((a, b) => a.away.get(path)! - b.away.get(path)! || isAbout(b) - isAbout(a) || a.size - b.size || (b.spoken.get(path) ?? 0) - (a.spoken.get(path) ?? 0));
      // Of those that are equally far away, each file of tests gives two at first. They all show much the same of something deep below.
      const given = new Map<string, number>();
      const turns = new Map(fitting.map((each) => {
        const key = `${each.away.get(path)} ${each.test}`;
        given.set(key, (given.get(key) ?? 0) + 1);
        return [each, given.get(key)! > 2 ? 1 : 0];
      }));
      fitting.sort((a, b) => a.away.get(path)! - b.away.get(path)! || turns.get(a)! - turns.get(b)!);
      return fitting.slice(0, OFFERED).map(({ test, name }) => ({ test, name }));
    },
  };
}
