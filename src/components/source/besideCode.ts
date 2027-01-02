import type { Because, Reason } from '@/mirror/trial/inquiry';
import type { Spot } from '@/mirror/trial/lines';
import type { LineNow, View } from '@/mirror/trial/record';
import type { Doubt } from '@/mirror/whatif/doubt';
import type { Instead, LineThen } from '@/mirror/whatif/whatif';
import { createThreads } from './threads';

/** What a run shows. A changed one may say as well what stood there before. */
type Shown = Omit<View, 'lines'> & { lines: (LineNow & Partial<Pick<LineThen, 'was'>>)[] };

/** So many letters lie at least between a line and its value, and with so many a value can say what it is. */
const APART = 3;
const ENOUGH = 14;

/**
 * Writes what a run has computed beside the code. The code is plain HTML that React has set once and never touches again, so the values are
 * written into it by hand, and only where something has changed.
 *
 * While somebody goes through a run, no line may move. So before the first value is written, it is settled where those of each row will
 * stand: behind the code, where a long one is cut short, or on a line of their own if the code leaves too little.
 */
export function besideCode() {
  const rows = new Map<number, HTMLElement>();
  for (const row of document.querySelectorAll<HTMLElement>('.literate__code .line')) rows.set(Number(row.id.slice(1)), row);
  const notes = new Map<number, HTMLElement>();
  /** In some browsers a part of a text can be marked without any element around it. */
  const markerOf = (name: string) => {
    const made = typeof Highlight === 'undefined' ? null : new Highlight();
    if (made) CSS.highlights.set(name, made);
    return made;
  };
  const marker = markerOf('run-now');
  const causes = markerOf('run-why');
  const doubted = markerOf('run-doubt');
  const gone = markerOf('run-gone');
  const threads = createThreads();
  let now: HTMLElement | null = null;
  let needed: readonly (readonly [line: number, letters: number])[] = [];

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

  /** The same without the spaces at which a row is broken, for they would stand out behind its end. */
  function pieces(row: HTMLElement, from: number, to: number): Range[] {
    const whole = part(row, from, to);
    if (!whole || new Set([...whole.getClientRects()].map(({ bottom }) => Math.round(bottom))).size < 2) return whole ? [whole] : [];
    const topOf = (at: number) => part(row, at, at + 1)?.getBoundingClientRect().top ?? 0;
    const found: (Range | null)[] = [];
    let begin = from;
    for (const { index, 0: { length } } of whole.toString().matchAll(/\s+/g)) {
      const [end, next] = [from + index, from + index + length];
      if (end === begin || next >= to || topOf(next) < topOf(end - 1) + APART) continue;
      found.push(part(row, begin, end));
      begin = next;
    }
    return [...found, part(row, begin, to)].filter((range) => range !== null);
  }
  /** What is marked, since a row may be broken at other places later. */
  const marked = new Map<Highlight | null, readonly (readonly [row: HTMLElement, from: number, to: number])[]>();
  function mark(pen: Highlight | null, spots: readonly (readonly [HTMLElement, number, number])[]) {
    marked.set(pen, spots);
    pen?.clear();
    for (const [row, from, to] of spots) for (const range of pieces(row, from, to)) pen?.add(range);
  }

  /** Gives these rows a class, and takes it from all others. */
  function tell(name: string, lines: readonly number[] = []) {
    const isMeant = new Set(lines);
    for (const [line, row] of rows) row.classList.toggle(name, isMeant.has(line));
  }

  /** All of a row but the spaces that it begins with. */
  const wordsOf = (line: number): [HTMLElement, number, number][] => {
    const row = rows.get(line);
    const text = (row?.textContent ?? '').slice(0, -(notes.get(line)?.textContent?.length ?? 0) || undefined);
    return row ? [[row, text.search(/\S/), text.trimEnd().length]] : [];
  };
  function erase(line: number) {
    notes.get(line)?.remove();
    notes.delete(line);
  }

  /** How many letters would still fit behind the code of a row. */
  function roomIn(row: HTMLElement, letter: number): number {
    const code = document.createRange();
    code.selectNodeContents(row);
    const note = notes.get(Number(row.id.slice(1)));
    if (note) code.setEndBefore(note);
    const end = [...code.getClientRects()].at(-1);
    return end ? (row.getBoundingClientRect().right - end.right) / letter - APART : Infinity;
  }
  function makeRoom() {
    const [first] = rows.values();
    if (!first) return;
    const ruler = document.createElement('samp');
    ruler.textContent = '0'.repeat(10);
    first.append(ruler);
    const letter = ruler.getBoundingClientRect().width / 10;
    ruler.remove();
    // First everything is measured and then everything is changed, so that the browser works out the page only once.
    const rooms = new Map(needed.map(([line, letters]) => {
      const room = roomIn(rows.get(line) ?? first, letter);
      return [line, letters <= room || room >= ENOUGH ? room : 0];
    }));
    for (const [line, row] of rows) {
      const room = rooms.get(line) ?? Infinity;
      row.classList.toggle('is-low', room === 0);
      if (room && room < Infinity) row.style.setProperty('--room', `${Math.floor(room)}ch`);
      else row.style.removeProperty('--room');
    }
  }
  let width = innerWidth;
  const onResize = () => {
    if (width === innerWidth) return;
    width = innerWidth;
    makeRoom();
    threads.lay();
    for (const [which, spots] of marked) mark(which, spots);
  };
  addEventListener('resize', onResize);

  return {
    row: (line: number) => rows.get(line) ?? null,
    /** `longest`: how many letters the longest value of each line has. `missed`: the lines that never ran. */
    begin(longest: typeof needed, missed: readonly number[]) {
      needed = longest;
      const isMissed = new Set(missed);
      for (const [line, row] of rows) {
        row.classList.toggle('is-missed', isMissed.has(line));
        row.title = isMissed.has(line) ? 'This line did not run' : '';
      }
      for (const [line] of longest) if (rows.has(line)) rows.get(line)!.title = 'Go to the next time that this line ran';
      makeRoom();
    },
    /** `here`: what is looked at, or null if that is in another file. */
    show({ lines }: Shown, here: Spot | null) {
      const shown = new Set<number>();
      for (const { line, text, isOpen, was = null } of lines) {
        const row = rows.get(line);
        if (!row || !(text || was)) continue;
        shown.add(line);
        let note = notes.get(line);
        if (!note) {
          note = document.createElement('samp');
          row.append(note);
          notes.set(line, note);
        }
        const key = `${was ?? ''}\n${text}`;
        if (note.dataset.shown !== key) {
          note.dataset.shown = key;
          note.textContent = text;
          if (was) {
            const before = document.createElement('del');
            before.textContent = was;
            note.append(' ', before);
          }
        }
        note.classList.toggle('is-over', !isOpen);
      }
      for (const line of [...notes.keys()]) if (!shown.has(line)) erase(line);
      now?.classList.remove('is-now');
      now = (here && rows.get(here.line)) ?? null;
      now?.classList.add('is-now');
      mark(marker, now && here ? [[now, here.from, here.to]] : []);
    },
    /** Shows what is behind a value: the lines that it came through, those that only had a say in it, and the nearest ones with a thread to it. */
    explain(because: Because | null, path: string) {
      const lit = new Map(because?.lines);
      for (const [line, row] of rows) {
        row.classList.toggle('is-source', lit.get(line) === true);
        row.classList.toggle('is-part', lit.get(line) === false);
      }
      const isHere = (reason: Reason) => reason.path === path && rows.has(reason.line);
      const near = because ? [...because.values, ...because.places, ...because.because].filter(isHere) : [];
      mark(causes, near.map(({ line, from, to }) => [rows.get(line)!, from, to]));
      const root = because && isHere(because.root) ? rows.get(because.root.line)! : null;
      threads.draw(root, [...new Set(near.map(({ line }) => rows.get(line)!))].filter((row) => row !== root));
      document.body.classList.toggle('is-asking', because !== null);
    },
    /** Marks the lines in which a changed run is not as the other was. */
    differ(instead: Instead | null) {
      tell('is-other', instead?.lines);
      tell('is-begun', instead?.begun);
      tell('is-gone', instead?.gone);
      mark(gone, (instead?.gone ?? []).flatMap(wordsOf));
      document.body.classList.toggle('is-changed', instead !== null);
    },
    /** Marks the line that somebody would like to see running. */
    seekFor: (line: number | null) => tell('is-sought', line === null ? [] : [line]),
    /** Marks the lines that a test has an eye on, and those expressions that could be something else. */
    doubt(tried: readonly Doubt[]) {
      const unseen = tried.filter(({ state, isTaken }) => state === 'passed' && isTaken).map(({ spot }) => spot);
      tell('is-checked', tried.filter(({ state }) => state === 'failed').map(({ spot }) => spot.line));
      tell('is-unchecked', unseen.map(({ line }) => line));
      mark(doubted, unseen.filter(({ line }) => rows.has(line)).map(({ line, from, to }) => [rows.get(line)!, from, to]));
    },
    clear() {
      removeEventListener('resize', onResize);
      for (const line of [...notes.keys()]) erase(line);
      this.explain(null, '');
      this.differ(null);
      this.doubt([]);
      this.seekFor(null);
      threads.end();
      for (const row of rows.values()) {
        row.classList.remove('is-missed', 'is-now', 'is-low');
        row.removeAttribute('title');
        row.style.removeProperty('--room');
      }
      for (const name of ['run-now', 'run-why', 'run-doubt', 'run-gone']) CSS.highlights?.delete(name);
    },
  };
}
