/**
 * # Notes in the margin
 *
 * A section of a module may be a function of four hundred lines, and one sentence beside it says little. Its comments know more. So each of
 * them leaves the code and goes into the margin, right beside what it describes, if there is room: if that code is at least as high as
 * the words are. The others stay where they were written.
 *
 * What a comment describes is told by the syntax tree: it is the largest thing that begins right after it. Below its end the margin is
 * empty again, so no words stand beside something that they are not about.
 */

import type { Span } from '../mirror/language/syntax.ts';
import { DIRECTIVE, parseProse, unwrap, type Section } from './literate.ts';

/** Letters in a line of the margin, and how much higher that line is than one of code. */
const ACROSS = 46;
const HIGHER = 1.12;

type Note = Span & { words: string[]; /** Where the code begins that it describes, and where that ends. */ from: number; to: number };

/** Cuts the sections of a module into pieces. `ends`: what `endsOf` says of it. The first of a section has its prose, and each of the others a note, or nothing beside it. */
export function cutSections(source: string, sections: readonly Section[], comments: readonly Span[], ends: ReadonlyMap<number, number>): Section[][] {
  const lineEnd = (at: number) => (source.indexOf('\n', at) < 0 ? source.length : source.indexOf('\n', at));
  const indentAt = (at: number) => /^[ \t]*/.exec(source.slice(at, at + 80))![0];

  /** To the end of what begins at `from`. Short things in a row, without an empty line between them, belong together. */
  function reachOf(from: number): number | null {
    const end = ends.get(from);
    if (end === undefined) return null;
    const begin = source.lastIndexOf('\n', from - 1) + 1;
    let to = lineEnd(end);
    if (source.slice(from, end).includes('\n')) return to;
    const indent = indentAt(begin);
    while (to < source.length) {
      const next = to + 1;
      const first = next + indent.length;
      const inner = ends.get(first);
      if (indentAt(next) !== indent || inner === undefined || source.slice(first, inner).includes('\n')) break;
      to = lineEnd(inner);
    }
    return to;
  }

  /** The comments inside a section that have their lines for themselves. Those that end with their line are read together. */
  function notesIn({ at, code }: Section): Note[] {
    const notes: Note[] = [];
    for (const comment of comments) {
      if (comment.at < at || comment.end > at + code.length) continue;
      const begin = source.lastIndexOf('\n', comment.at - 1) + 1;
      const text = source.slice(comment.at, comment.end);
      if (source.slice(begin, comment.at).trim() || source.slice(comment.end, lineEnd(comment.end)).trim() || DIRECTIVE.test(text)) continue;
      const from = lineEnd(comment.end) + 1;
      const last = notes.at(-1);
      if (last?.from === begin && text.startsWith('//')) {
        last.words.push(...unwrap(text));
        last.end = comment.end;
        last.from = from;
      } else notes.push({ at: begin, end: comment.end, words: unwrap(text), from, to: 0 });
    }
    return notes.flatMap((note) => {
      const to = reachOf(note.from + indentAt(note.from).length);
      return to === null ? [] : [{ ...note, to }];
    });
  }

  const linesIn = (from: number, to: number) => source.slice(from, to).trimEnd().split('\n').length;
  const heightOf = (words: string[]) => Math.ceil(words.join(' ').trim().length / ACROSS) * HIGHER;

  return sections.map((section) => {
    const { at, code, prose } = section;
    const close = at + code.length;
    const chosen: Note[] = [];
    let limit = close;
    for (const note of notesIn(section).reverse()) {
      if (note.from > limit || linesIn(note.from, Math.min(note.to, limit)) < heightOf(note.words)) continue;
      chosen.unshift(note);
      limit = note.at;
    }

    const pieces: Section[] = [];
    const add = (words: Section['prose'], from: number, to: number) => {
      const text = source.slice(from, to);
      if (words.length || text.trim()) pieces.push({ prose: words, code: text, line: source.slice(0, from).split('\n').length, at: from });
    };
    // What a module says of itself stands at its beginning, over an empty line. It is beside what the module takes from others.
    const isAbout = !/\S[ \t]*\n$/.test(source.slice(0, at)) || source.startsWith('import', at);
    let end = prose.length && !isAbout ? Math.min(reachOf(at) ?? close, close) : close;
    let [from, words] = [at, prose];
    for (const note of [...chosen, { at: close + 1, from: close, to: close, words: [] }]) {
      const to = Math.max(from, Math.min(end, note.at - 1));
      if (note.at > from) add(words, from, Math.min(to, close));
      if (end < note.at - 1) add([], end + 1, note.at - 1);
      [from, words, end] = [note.from, parseProse(note.words), note.to];
    }
    return pieces.length ? pieces : [section];
  });
}
