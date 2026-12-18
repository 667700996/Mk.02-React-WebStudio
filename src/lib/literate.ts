/**
 * # Literate
 *
 * Turns a source file into a document: its top-level comments become prose, the code that
 * follows each comment becomes that section's listing. In the tradition of Knuth's literate
 * programming and Docco — except nothing is written twice. The comments are the essay; the
 * site only typesets them. This page is rendered by the module it shows.
 *
 * Only comments at column 0 open a section. Indented comments belong to the code around them,
 * so a function is never split mid-body. Template literals are tracked, so a `//` line inside
 * an embedded shader is GLSL, not prose.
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

/**
 * Just enough of a JavaScript lexer to know, at the end of each line, whether we are inside
 * a template literal. It understands strings, comments, regular-expression literals (by the
 * classic rule: a `/` that follows an operator or opening bracket starts a regex, unless it is
 * plainly a JSX tag), and `${…}` substitutions, which may nest templates of their own.
 */
const REGEX_KEYWORDS = new Set(['return', 'typeof', 'case', 'in', 'of', 'void', 'yield', 'await', 'delete', 'instanceof', 'new', 'else', 'do']);

export function createTemplateTracker() {
  // A stack of contexts: 'code' inside `${…}` counts braces, so its closing `}` is recognised.
  const stack: Array<{ kind: 'code'; depth: number } | { kind: 'template' }> = [{ kind: 'code', depth: 0 }];
  let block = false; // Inside /* … */, which may span lines.
  let previous = '('; // Last significant character: decides whether `/` is division or a regex.

  const top = () => stack[stack.length - 1];

  return {
    /** Consumes one line; returns true if the line ends inside a template literal. */
    feed(line: string) {
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        const next = line[i + 1];
        const context = top();

        if (block) {
          if (char === '*' && next === '/') {
            block = false;
            i++;
          }
          continue;
        }

        if (context.kind === 'template') {
          if (char === '\\') i++;
          else if (char === '`') {
            stack.pop();
            previous = ')';
          } else if (char === '$' && next === '{') {
            stack.push({ kind: 'code', depth: 0 });
            previous = '(';
            i++;
          }
          continue;
        }

        if (char === '/' && next === '/') break;
        if (char === '/' && next === '*') {
          block = true;
          i++;
          continue;
        }
        if (char === "'" || char === '"') {
          for (i++; i < line.length && line[i] !== char; i++) if (line[i] === '\\') i++;
          previous = ')';
          continue;
        }
        // JSX: `</tag>` and `<Tag {...props} />` put a slash where the rule above expects a regex.
        if (char === '/' && (line[i - 1] === '<' || next === '>')) {
          previous = ')';
          continue;
        }
        // Only a slash needs the look-behind, so the keyword scan runs once per slash, not per character.
        if (char === '/' && (/[(,=:[!&|?{};+\-*%<>~^]/.test(previous) || REGEX_KEYWORDS.has(/(\w+)\s*$/.exec(line.slice(0, i))?.[1] ?? ''))) {
          let inClass = false;
          for (i++; i < line.length; i++) {
            const c = line[i];
            if (c === '\\') i++;
            else if (c === '[') inClass = true;
            else if (c === ']') inClass = false;
            else if (c === '/' && !inClass) break;
          }
          previous = ')';
          continue;
        }
        if (char === '`') {
          stack.push({ kind: 'template' });
          continue;
        }
        if (char === '{') context.depth++;
        else if (char === '}') {
          if (context.depth === 0 && stack.length > 1) {
            stack.pop(); // Closes a `${…}`: back inside the enclosing template.
            continue;
          }
          context.depth--;
        }
        if (!/\s/.test(char)) previous = /[\w$)\]]/.test(char) ? ')' : char;
      }
      return top().kind === 'template';
    },
  };
}

/** Lines that are tooling, not prose: lint and compiler directives. */
const DIRECTIVE = /^\s*\/\/\s*(eslint|@ts-|prettier|#region|#endregion)/;

export function parseLiterate(source: string): Section[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const sections: Section[] = [];
  let current: { prose: string[]; code: string[]; line: number } = { prose: [], code: [], line: 1 };
  const tracker = createTemplateTracker();
  let inTemplate = false;

  const close = () => {
    let start = 0;
    while (start < current.code.length && current.code[start].trim() === '') start++;
    let end = current.code.length;
    while (end > start && current.code[end - 1].trim() === '') end--;
    const code = current.code.slice(start, end).join('\n');
    if (current.prose.length || code) {
      sections.push({ prose: parseProse(current.prose), code, line: current.line + start });
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const opensDoc = !inTemplate && /^\/\*\*?(?!\/)/.test(line);
    const opensLine = !inTemplate && /^\/\/(?!\/)/.test(line) && !DIRECTIVE.test(line);

    if (opensDoc || opensLine) {
      // A new comment closes the previous section — unless that section has no code yet,
      // in which case consecutive comments simply continue its prose.
      if (current.code.some((codeLine) => codeLine.trim() !== '')) {
        close();
        current = { prose: [], code: [], line: i + 1 };
      } else {
        // Only blank lines since the last comment: drop them, and separate the two by a paragraph break.
        current.code = [];
        if (current.prose.length) current.prose.push('');
      }

      if (opensDoc) {
        let j = i;
        for (; j < lines.length; j++) {
          const body = lines[j]
            .replace(j === i ? /^\/\*\*?\s?/ : /^\s*\*(?!\/)\s?/, '')
            .replace(/\s*\*\/\s*$/, '');
          if (!(j === i && body.trim() === '') && !(lines[j].trim() === '*/')) current.prose.push(body);
          if (/\*\//.test(lines[j])) break;
        }
        i = j;
      } else {
        for (; i < lines.length && /^\/\/(?!\/)/.test(lines[i]) && !DIRECTIVE.test(lines[i]); i++) {
          current.prose.push(lines[i].replace(/^\/\/\s?/, ''));
        }
        i -= 1;
      }
      current.line = i + 2;
      continue;
    }

    current.code.push(line);
    inTemplate = tracker.feed(line);
  }
  close();
  return sections;
}

/** Plain-text summary statistics for a listing. */
export function describeSource(source: string) {
  const lines = source.split('\n');
  const comment = lines.filter((line) => /^\s*(\/\/|\/\*|\*)/.test(line)).length;
  const blank = lines.filter((line) => line.trim() === '').length;
  return { lines: lines.length, code: lines.length - comment - blank, comment };
}
