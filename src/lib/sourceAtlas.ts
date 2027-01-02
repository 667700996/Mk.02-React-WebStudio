import { createGuide, type Guide } from '../atlas/guide.ts';
import { htmlOf, type Mark } from '../atlas/html.ts';
import { mapOf } from '../atlas/map.ts';
import { createTrials } from '../atlas/trials.ts';
import { describeSource, parseLiterate, type Block } from './literate.ts';
import { cutSections } from './margin.ts';
import type { Piece } from '../mirror/trial/trial.ts';
import { codeFiles, linesIn, readSource, testFiles } from './sourceFiles.ts';
import { sourceModules, sourceSystems, type SourceModule } from './sourceIndex.ts';

/**
 * # The atlas of this site
 *
 * Every file of the site has a page of its own, and this module knows what stands on it. All files are read and linked once, when the
 * first page is built, which takes a few seconds, and never in front of a reader.
 */

export type ModulePage = Pick<SourceModule, 'slug' | 'path' | 'title' | 'summary'> & {
  /** Its number in `sourceSystems`. */
  system: number;
  lines: number;
  /** What was written about it by hand, if it is one of those worth reading first. */
  chosen: SourceModule | null;
};

/** What an address can be made of. `src/app/work/[slug]/page.tsx` becomes `app-work-slug-page`. */
const slugFor = (path: string) =>
  path.replace(/^src\/(?:lib\/)?|\.tsx?$/g, '').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Pages have names such as page.tsx, so it is the folder that tells them apart. */
const nameFor = (path: string) => path.replace(path.startsWith('src/app/') ? 'src/app/' : /^.*\//, '');

type Atlas = { guide: Guide; modules: ModulePage[]; bySlug: Map<string, ModulePage>; byPath: Map<string, ModulePage> };
let made: Atlas | null = null;

function atlas(): Atlas {
  if (made) return made;
  const guide = createGuide(new Map(codeFiles().map((path) => [path, readSource(path)])));
  const chosen = new Map(sourceModules.map((each, i) => [each.path, { each, i }]));
  const modules = [...guide.files.keys()].map((path): ModulePage => {
    const entry = chosen.get(path)?.each ?? null;
    const intro = guide.introOf(path);
    return {
      slug: entry?.slug ?? slugFor(path),
      path,
      title: entry?.title ?? intro.title ?? nameFor(path),
      summary: entry?.summary ?? intro.words,
      system: sourceSystems.findIndex(({ folders }) => folders.some((folder) => path.startsWith(folder))),
      lines: linesIn(readSource(path)),
      chosen: entry,
    };
  });
  const rank = ({ path }: ModulePage) => chosen.get(path)?.i ?? Infinity;
  modules.sort((a, b) => a.system - b.system || (rank(a) === rank(b) ? (a.path < b.path ? -1 : 1) : rank(a) - rank(b)));
  made = { guide, modules, bySlug: new Map(modules.map((each) => [each.slug, each])), byPath: new Map(modules.map((each) => [each.path, each])) };
  return made;
}

/** By system, and in each of them those to read first at the beginning. */
export const allModules = () => atlas().modules;
export const findModule = (slug: string) => atlas().bySlug.get(slug);

const addressOf = (path: string, line: number) => `/source/${atlas().byPath.get(path)!.slug}${line > 1 ? `#L${line}` : ''}`;

export type ModuleLink = { slug: string; title: string; path: string };
const linkTo = (path: string): ModuleLink => {
  const { slug, title } = atlas().byPath.get(path)!;
  return { slug, title, path };
};

let tried: ReturnType<typeof createTrials> | null = null;
/** The tests that show each file at work, and all that they need to run. */
export const trials = () => (tried ??= createTrials(atlas().guide.files, new Map(testFiles().map((path) => [path, readSource(path)]))));

/** A file as it was written, with what the names of other modules in it mean, and its page if it has one. */
export const pieceOf = (path: string): Piece => ({ text: readSource(path), needs: trials().meaningsIn(path), slug: atlas().byPath.get(path)?.slug });

let first: Record<string, [test: string, name: string] | null> | null = null;
/** The tests that the page of a module offers. The one that showed most of it when they were tried is in front, and if none showed anything there are none. */
export function testsFor(path: string) {
  first ??= JSON.parse(readSource('src/atlas/firstTests.json')) as NonNullable<typeof first>;
  if (first[path] === null) return [];
  const [test, name] = first[path] ?? [];
  return trials().choicesFor(path).sort((a, b) => Number(b.test === test && b.name === name) - Number(a.test === test && a.name === name));
}

export type CodePiece = { prose: Block[]; line: number; end: number; html: string };

/** A module as its page shows it: in sections, and each of them in pieces. */
export function readModule({ path }: ModulePage) {
  const { guide } = atlas();
  const source = readSource(path);
  const { pieces, ends, imports, importedBy } = guide.files.get(path)!;
  const { marks, names } = guide.namesOf(path);
  const leads = new Map<number, Mark>();
  for (const [at, { number, isDefinition }] of marks) {
    const target = names[number];
    leads.set(at, { number, isDefinition, href: target.path === path ? null : addressOf(target.path, guide.lineAt(target.path, target.at)) });
  }
  const comments = pieces.filter(({ look }) => look === 'comment');
  const sections = cutSections(source, parseLiterate(source, comments), comments, ends).map((section) => section.map(({ prose, code, line, at }): CodePiece => ({
    prose,
    line,
    end: line + code.split('\n').length - 1,
    html: code && htmlOf(source, { at, end: at + code.length }, line, pieces, leads),
  })));
  const byTitle = (a: ModuleLink, b: ModuleLink) => a.title.localeCompare(b.title, 'en');
  return { sections, stats: describeSource(source), needs: imports.map(linkTo).sort(byTitle), neededBy: importedBy.map(linkTo).sort(byTitle), leadOf: leadFrom(path) };
}

/**
 * Where a word in the prose of a module leads: to a file, to what the module defines or takes from another, or to what only one file
 * gives out. A word that is plain English, such as `step`, could mean anything, so the last of these has to look like a name.
 */
function leadFrom(path: string) {
  const { guide, byPath } = atlas();
  return (word: string): string | null => {
    if (word.startsWith('src/')) return byPath.has(word) ? addressOf(word, 1) : null;
    const name = /^([A-Za-z_$][\w$]*)(?:\(\))?$/.exec(word)?.[1];
    if (!name) return null;
    const source = readSource(path);
    const { declarations, occurrences } = guide.files.get(path)!;
    const isOutermost = ({ whole }: { whole: { at: number } }) => whole.at === 0 || source[whole.at - 1] === '\n';
    const called = declarations.filter((each) => each.name === name);
    const own = called.find((each) => each.kind === 'import' || isOutermost(each));
    if (own) {
      const taken = own.kind === 'import' ? occurrences.find(({ at }) => at === own.at)?.target : null;
      return taken ? addressOf(taken.path, guide.lineAt(taken.path, taken.at)) : own.kind === 'import' ? null : `#L${guide.lineAt(path, own.at)}`;
    }
    const [found, ...others] = exportsBy(name);
    return found && !others.length && !called.length && /[a-z][A-Z]|^[A-Z][A-Z_]{3,}$/.test(name) ? addressOf(found.path, found.line) : null;
  };
}

let byName: Map<string, { path: string; line: number }[]> | null = null;
function exportsBy(name: string) {
  if (!byName) {
    byName = new Map();
    for (const { name: each, path, line } of atlas().guide.exported()) byName.set(each, [...(byName.get(each) ?? []), { path, line }]);
  }
  return byName.get(name) ?? [];
}

/** What the page tells about each name in its code, when somebody asks. */
export type NameOnPage = {
  text: string;
  words: string;
  /** The line that gives it out, and the file if that is another one. */
  line: number;
  from: { title: string; path: string; href: string } | null;
  uses: number;
  places: { title: string; href: string; lines: number[] }[];
};

/** So many files are listed under a name. The others are counted. */
const LISTED = 12;

export function namesOnPage({ path }: ModulePage): NameOnPage[] {
  const { guide } = atlas();
  return guide.namesOf(path).names.map((place) => {
    const { text, words, path: from, line, uses, places } = guide.about(place, path);
    return {
      text,
      words,
      line,
      from: from === path ? null : { title: linkTo(from).title, path: from, href: addressOf(from, line) },
      uses,
      places: places.filter((each) => each.path !== path).slice(0, LISTED).map((each) => ({ title: linkTo(each.path).title, href: addressOf(each.path, each.lines[0]), lines: each.lines })),
    };
  });
}

/** How many names in the code lead to something in this site. */
export const linkedNames = () => [...atlas().guide.files.values()].reduce((sum, { occurrences }) => sum + occurrences.filter(({ target }) => target).length, 0);

/** Name, slug and line of everything that one file gives to others. */
export type FoundName = [name: string, slug: string, line: number];
export const everyName = (): FoundName[] => atlas().guide.exported().map(({ name, path, line }) => [name, atlas().byPath.get(path)!.slug, line]);

export type SourceMapData = {
  width: number;
  height: number;
  systems: { name: string; at: number }[];
  modules: (ModuleLink & { summary: string; lines: number; system: number; x: number; y: number })[];
  /** Two numbers for every import: the module that is needed, and the one that needs it. */
  arcs: number[];
};

/** The map runs downwards. What the layout calls a band is a column here. */
export function sourceMap(): SourceMapData {
  const { guide, modules } = atlas();
  const numbers = new Map(modules.map(({ path }, i) => [path, i]));
  const arcs = modules.flatMap(({ path }, i) => guide.files.get(path)!.imports.flatMap((other) => [numbers.get(other)!, i]));
  const { x, y, width, height, bands } = mapOf(modules.length, arcs, modules.map(({ system }) => system), sourceSystems.length);
  return {
    width: height,
    height: width,
    systems: sourceSystems.map(({ name }, i) => ({ name, at: (bands[i].from + bands[i].to) / 2 })),
    modules: modules.map(({ slug, title, path, summary, lines, system }, i) => ({ slug, title, path, summary, lines, system, x: Math.round(y[i]), y: Math.round(x[i]) })),
    arcs,
  };
}
