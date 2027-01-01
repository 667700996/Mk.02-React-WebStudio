/**
 * # What there is to say about a name
 *
 * Somebody who reads a program stops at a name and asks three things: what is it, where does it come from and who else needs it. The
 * answers are all in the text. They are the line that gives the name out, the first sentence of the comment over it, and the places that
 * lead to it.
 */

import { link, type LinkedFile, type Place } from './linker.ts';

export type About = {
  /** The line that gives it out, or nothing if a whole module is meant. */
  text: string;
  /** The first sentence of the comment over it. */
  words: string;
  path: string;
  line: number;
  /** How often it is used in all files. */
  uses: number;
  /** The lines that use it by file, if it was given out in the file that was asked about. */
  places: { path: string; lines: number[] }[];
};

/** The names of one file. Each has a number, in the order in which they are first met. */
export type NamesOfFile = { marks: ReadonlyMap<number, { number: number; isDefinition: boolean }>; names: Place[] };

/** What is given out to others, in the order of the files. */
export type Exported = { name: string; path: string; line: number };

const LONGEST_LINE = 140;

/** A comment without its marks, up to the end of the first sentence. A heading is no sentence. */
export function firstSentence(comment: string): string {
  const lines = comment.replace(/^\/\*\*?|\*\/$/g, '').split('\n').map((line) => line.replace(/^\s*(?:\*|\/\/)?\s?/, '').trim());
  const begin = lines.findIndex((line) => line !== '' && !line.startsWith('#'));
  if (begin < 0) return '';
  const close = lines.findIndex((line, i) => i > begin && line === '');
  const words = lines.slice(begin, close < 0 ? undefined : close).join(' ').replace(/[`*]/g, '');
  // A question mark between two small letters is a choice in the code.
  return /^.*?[.!?](?=\s+[^a-z\s]|$)/.exec(words)?.[0] ?? words;
}

export function createGuide(files: ReadonlyMap<string, string>) {
  const linked = link(files);
  const beginnings = new Map<string, number[]>();

  /** The number of the line that holds the letter at `at`. */
  function lineAt(path: string, at: number): number {
    let begins = beginnings.get(path);
    if (!begins) {
      begins = [0];
      for (const { index } of files.get(path)!.matchAll(/\n/g)) begins.push(index + 1);
      beginnings.set(path, begins);
    }
    let [low, high] = [0, begins.length];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (begins[middle] <= at) low = middle;
      else high = middle;
    }
    return low + 1;
  }

  const fileOf = (path: string): LinkedFile => linked.files.get(path)!;

  /** The comment on the lines right over `at`, as it is written. One that stands beside code, or over an empty line, is about something else. */
  function commentOver(path: string, at: number): string {
    const source = files.get(path)!;
    const comments = fileOf(path).pieces.filter((piece) => piece.look === 'comment' && piece.at < at);
    let begin = source.lastIndexOf('\n', at - 1) + 1;
    if (source.slice(begin, at).trim()) return '';
    const close = begin;
    for (let comment = comments.pop(); comment; comment = comments.pop()) {
      const line = source.lastIndexOf('\n', comment.at - 1) + 1;
      if (source.slice(comment.end, begin) !== '\n' || source.slice(line, comment.at).trim()) break;
      begin = line;
      // Comments that end with their line belong together.
      if (source.startsWith('/*', comment.at)) break;
    }
    return source.slice(begin, close).trim();
  }

  function namesOf(path: string): NamesOfFile {
    const numbers = new Map<string, number>();
    const marks = new Map<number, { number: number; isDefinition: boolean }>();
    const names: Place[] = [];
    const mark = (at: number, place: Place, isDefinition: boolean) => {
      const key = `${place.path} ${place.at}`;
      if (!numbers.has(key)) numbers.set(key, names.push(place) - 1);
      marks.set(at, { number: numbers.get(key)!, isDefinition });
    };
    const { declarations, occurrences } = fileOf(path);
    for (const { kind, at, end } of declarations) if (kind !== 'import' && at !== end) mark(at, { path, at, end }, true);
    for (const { at, target } of occurrences) if (target && !(target.path === path && target.at === at)) mark(at, target, false);
    return { marks, names };
  }

  function about({ path, at, end }: Place, from: string): About {
    const places = linked.usesOf(path, at);
    const lines = new Map<string, Set<number>>();
    if (path === from) for (const use of places) lines.set(use.path, (lines.get(use.path) ?? new Set()).add(lineAt(use.path, use.at)));
    const isModule = at === end;
    const source = files.get(path)!;
    const declared = isModule ? null : fileOf(path).declarations.find((each) => each.at === at);
    const begin = source.lastIndexOf('\n', at - 1) + 1;
    const close = source.indexOf('\n', begin);
    const text = isModule ? '' : source.slice(begin, close < 0 ? undefined : close).trim();
    return {
      text: text.length > LONGEST_LINE ? `${text.slice(0, LONGEST_LINE - 1)}…` : text,
      words: isModule ? introOf(path).words : declared ? firstSentence(commentOver(path, declared.whole.at)) : '',
      path,
      line: isModule ? 1 : lineAt(path, at),
      uses: places.length,
      places: [...lines].map(([file, set]) => ({ path: file, lines: [...set] })),
    };
  }

  /** How a file introduces itself: the heading and the first sentence of the comment that it begins with, or what it says of the first thing it gives to others. */
  function introOf(path: string): { title: string | null; words: string } {
    const first = fileOf(path).pieces.find(({ look }) => look === 'comment');
    const comment = first && files.get(path)!.slice(first.at, first.end);
    const title = comment && /^\s*\*?\s*#\s+(.+?)\s*$/m.exec(comment)?.[1];
    if (title) return { title, words: firstSentence(comment) };
    // A comment that stands for itself at the beginning is about the file as well.
    if (comment && /^\s*(?:'use \w+';\s*)?$/.test(files.get(path)!.slice(0, first.at)) && /^\n(?:\n|import )/.test(files.get(path)!.slice(first.end))) return { title: null, words: firstSentence(comment) };
    const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.\w+$/, '');
    const about = fileOf(path).declarations.filter(({ exported, whole }) => exported && commentOver(path, whole.at));
    const main = about.find((each) => each.name === name) ?? about.find(({ isFunction }) => isFunction) ?? about[0];
    return { title: null, words: main ? firstSentence(commentOver(path, main.whole.at)) : '' };
  }

  function exported(): Exported[] {
    return [...linked.files].flatMap(([path, { declarations }]) =>
      declarations.filter((each) => each.exported && each.kind !== 'default').map(({ name, at }) => ({ name, path, line: lineAt(path, at) })));
  }

  return { files: linked.files, lineAt, namesOf, about, introOf, exported };
}

export type Guide = ReturnType<typeof createGuide>;
