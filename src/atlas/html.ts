/**
 * # Code as a page
 *
 * Sets a part of a program as HTML, one element for each line and one for each word that is to look different. A name that leads somewhere
 * carries a number, by which the page finds what there is to say about it. If it leads to another file it is a link as well, so the way is
 * open without any script.
 */

import type { Span } from '../mirror/language/syntax.ts';
import type { Look, Piece } from './typeset.ts';

export type Mark = { number: number; /** Where it leads, unless that is this page. */ href: string | null; isDefinition: boolean };

/** Names and signs look like the text around them. */
const LETTERS: Partial<Record<Look, string>> = {
  keyword: 'k', function: 'f', type: 't', parameter: 'p', number: 'n', text: 's', pattern: 's', comment: 'c', tag: 'g', attribute: 'a',
};

/** A line of so many letters fits on a phone. */
const SHORT = 36;

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escaped = (text: string) => text.replace(/[&<>"]/g, (sign) => ENTITIES[sign]);

function setPiece(text: string, letter: string | undefined, mark: Mark | undefined): string {
  const classes = [letter, mark?.isDefinition && 'd'].filter(Boolean).join(' ');
  const looks = classes && ` class="${classes}"`;
  if (!mark) return looks ? `<span${looks}>${escaped(text)}</span>` : escaped(text);
  return mark.href
    ? `<a${looks} data-n="${mark.number}" href="${escaped(mark.href)}" tabindex="-1">${escaped(text)}</a>`
    : `<span${looks} data-n="${mark.number}">${escaped(text)}</span>`;
}

/** A long line goes on below, a little further in than it begins. */
function indent(html: string): string {
  const deep = /^ */.exec(html)![0].length;
  return deep && html.replace(/<[^>]*>/g, '').length > SHORT ? ` style="--in:${deep}"` : '';
}

/** `line`: the number of the line in which the part begins. `marks`: by where a name begins. */
export function htmlOf(source: string, { at, end }: Span, line: number, pieces: readonly Piece[], marks: ReadonlyMap<number, Mark>): string {
  const lines = [''];
  /** A comment or a template may go over many lines, and then each of its lines is set by itself. */
  const add = (text: string, letter?: string, mark?: Mark) =>
    text.split('\n').forEach((part, i) => {
      if (i) lines.push('');
      if (part) lines[lines.length - 1] += setPiece(part, letter, mark);
    });

  let next = at;
  for (const piece of pieces) {
    if (piece.at < at || piece.at >= end || piece.at === piece.end) continue;
    add(source.slice(next, piece.at));
    add(source.slice(piece.at, piece.end), LETTERS[piece.look], marks.get(piece.at));
    next = piece.end;
  }
  add(source.slice(next, end));
  return `<pre><code>${lines.map((text, i) => `<span class="line" id="L${line + i}"${indent(text)}>${text}</span>`).join('\n')}</code></pre>`;
}
