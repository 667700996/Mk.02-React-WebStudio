import type { View } from '@/mirror/trial/record';

/**
 * Writes what a run has computed beside the code. The code is plain HTML that React has set once and never touches again, so the values are
 * written into it by hand, and only where something has changed.
 */
export function besideCode() {
  const rows = new Map<number, HTMLElement>();
  for (const row of document.querySelectorAll<HTMLElement>('.literate__code .line')) rows.set(Number(row.id.slice(1)), row);
  const notes = new Map<number, HTMLElement>();
  /** In some browsers a part of a text can be marked without any element around it. */
  const marker = typeof Highlight === 'undefined' ? null : new Highlight();
  if (marker) CSS.highlights.set('run-now', marker);
  let now: HTMLElement | null = null;

  /** From one letter of a row to another, across all the elements that its words are in. */
  function part(row: HTMLElement, from: number, to: number): Range | null {
    const range = document.createRange();
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    let at = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const { length } = node as Text;
      if (at <= from && from < at + length) range.setStart(node, from - at);
      if (at < to && to <= at + length) {
        range.setEnd(node, to - at);
        return range;
      }
      at += length;
    }
    return null;
  }

  return {
    row: (line: number) => rows.get(line) ?? null,
    /** `missed`: the lines that never ran. */
    show({ lines, here }: View, missed: ReadonlySet<number>) {
      const shown = new Set<number>();
      for (const { line, text, isOpen } of lines) {
        const row = rows.get(line);
        if (!row || !text) continue;
        shown.add(line);
        let note = notes.get(line);
        if (!note) {
          note = document.createElement('samp');
          row.append(note);
          notes.set(line, note);
        }
        if (note.textContent !== text) note.textContent = text;
        note.classList.toggle('is-over', !isOpen);
      }
      for (const [line, note] of notes) {
        if (shown.has(line)) continue;
        note.remove();
        notes.delete(line);
      }
      for (const [line, row] of rows) row.classList.toggle('is-missed', missed.has(line));
      now?.classList.remove('is-now');
      now = rows.get(here.line) ?? null;
      now?.classList.add('is-now');
      marker?.clear();
      const range = now && part(now, here.from, here.to);
      if (range) marker?.add(range);
    },
    clear() {
      for (const note of notes.values()) note.remove();
      for (const row of rows.values()) row.classList.remove('is-missed', 'is-now');
      CSS.highlights?.delete('run-now');
    },
  };
}
