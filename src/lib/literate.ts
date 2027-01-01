/**
 * # Literate
 *
 * Turns a source file into a document: its top-level comments become prose, the code that
 * follows each comment becomes that section's listing. In the tradition of Knuth's literate
 * programming and Docco — except nothing is written twice. The comments are the essay; the
 * site only typesets them. This page is rendered by the module it shows.
 *
 * Only comments at column 0 open a section. Those further in stay with the code around them, or
 * stand beside it, as `src/lib/margin.ts` decides. Where the comments are is told by the parser that the site
 * has for its own language, so a `//` line inside an embedded shader is GLSL, not prose.
 */

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'em'; text: string };

export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; content: Inline[] }
  | { kind: 'paragraph'; content: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'pre'; text: string };

export type Section = {
  prose: Block[];
  code: string;
  /** 1-based line number of the first line of `code`. */
  line: number;
  /** Where `code` begins in the file. */
  at: number;
};

/**
 * Inline markup: `code`, **strong**, *emphasis*. Code spans are matched first and are opaque,
 * so `a * b * c` inside backticks stays arithmetic.
 */
export function parseInline(text: string): Inline[] {
  const tokens: Inline[] = [];
  const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|(?<![\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) tokens.push({ kind: 'text', text: text.slice(cursor, index) });
    if (match[1] !== undefined) tokens.push({ kind: 'code', text: match[1] });
    else if (match[2] !== undefined) tokens.push({ kind: 'strong', text: match[2] });
    else tokens.push({ kind: 'em', text: match[3] });
    cursor = index + match[0].length;
  }
  if (cursor < text.length) tokens.push({ kind: 'text', text: text.slice(cursor) });
  return tokens;
}

/** A small, strict Markdown subset: headings, paragraphs, lists, and 4-space preformatted blocks. */
export function parseProse(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let pre: string[] = [];

  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'paragraph', content: parseInline(paragraph.join(' ')) });
    if (list) blocks.push({ kind: 'list', ordered: list.ordered, items: list.items.map(parseInline) });
    if (pre.length) {
      while (pre.at(-1) === '') pre.pop();
      blocks.push({ kind: 'pre', text: pre.join('\n') });
    }
    paragraph = [];
    list = null;
    pre = [];
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');

    if (/^ {4}/.test(line) && !paragraph.length && !list) {
      pre.push(line.slice(4));
      continue;
    }
    if (pre.length && line === '') {
      pre.push('');
      continue;
    }
    if (pre.length) flush();

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^\s*(?:([-*])|(\d+)\.)\s+(.*)$/.exec(line);

    if (line === '') flush();
    else if (heading) {
      flush();
      blocks.push({ kind: 'heading', level: heading[1].length as 1 | 2 | 3, content: parseInline(heading[2]) });
    } else if (bullet) {
      const ordered = bullet[2] !== undefined;
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push(bullet[3]);
    } else if (list && /^\s+\S/.test(line)) {
      // A continuation line of the current list item.
      list.items[list.items.length - 1] += ` ${line.trim()}`;
    } else {
      if (list) flush();
      paragraph.push(line.trim());
    }
  }
  flush();
  return blocks;
}

/** Lines that are tooling, not prose: lint and compiler directives. */
export const DIRECTIVE = /^\/\/\s*(?:\/|eslint|@ts-|prettier|#region|#endregion)/;

/** The lines of a comment without the signs that make it one. */
export function unwrap(comment: string): string[] {
  if (comment.startsWith('//')) return [comment.replace(/^\/\/\s?/, '')];
  const lines = comment.replace(/^\/\*\*?[ \t]?/, '').replace(/\s*\*\/$/, '').split('\n').map((line, i) => (i ? line.replace(/^\s*\*\s?/, '') : line));
  return lines[0].trim() === '' ? lines.slice(1) : lines;
}

/** `comments`: where they stand, as the parser of this site tells. Only it knows that a line inside an embedded shader is none. */
export function parseLiterate(source: string, comments: readonly { at: number; end: number }[]): Section[] {
  const sections: Section[] = [];
  let from = 0;
  let prose: string[] = [];
  /** Whether the comment before was one of those that end with their line. */
  let isLine = false;

  const close = (to: number) => {
    const text = source.slice(from, to);
    const at = from + /^(?:[ \t]*\n)*/.exec(text)![0].length;
    const code = source.slice(at, to).trimEnd();
    if (prose.length || code) sections.push({ prose: parseProse(prose), code, line: source.slice(0, at).split('\n').length, at });
    prose = [];
  };

  for (const { at, end } of comments) {
    const comment = source.slice(at, end);
    const isAlone = (at === 0 || source[at - 1] === '\n') && /^[ \t]*(?:\n|$)/.test(source.slice(end, end + 80));
    if (!isAlone || DIRECTIVE.test(comment)) continue;
    const between = source.slice(from, at);
    // A new comment closes the previous section — unless that section has no code yet, in which case consecutive comments simply continue
    // its prose: on the next line the same paragraph, and after an empty line another one.
    if (between.trim()) close(at);
    else if (prose.length && !(isLine && comment.startsWith('//') && between === '\n')) prose.push('');
    isLine = comment.startsWith('//');
    prose.push(...unwrap(comment));
    from = end;
  }
  close(source.length);
  return sections;
}

/** Plain-text summary statistics for a listing. */
export function describeSource(source: string) {
  const lines = source.replace(/\n$/, '').split('\n');
  const comment = lines.filter((line) => /^\s*(\/\/|\/\*|\*)/.test(line)).length;
  const blank = lines.filter((line) => line.trim() === '').length;
  return { lines: lines.length, code: lines.length - comment - blank, comment };
}
