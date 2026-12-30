import { memo, type RefObject } from 'react';
import type { Note } from '@/lib/trace/annotate';
import type { Piece } from '@/lib/trace/listing';

type LineProps = { index: number; pieces: Piece[]; notes: Note[] | undefined; faded: boolean; active: boolean; mapped: boolean; verb: 'Map' | 'Why'; onAsk: (event: number) => void };

const sameNotes = (a: Note[] | undefined, b: Note[] | undefined) =>
  a === b || (a?.length === b?.length && !!a?.every((note, i) => note.text === b![i].text && note.event === b![i].event));

/** One line of source and the values it last produced. Redrawn only when one of them changes. */
const Line = memo(function Line({ index, pieces, notes, faded, active, mapped, verb, onAsk }: LineProps) {
  return (
    <li className="listing__line" data-faded={faded || undefined} data-active={active || undefined} data-mapped={mapped || undefined}>
      <code>
        {pieces.map((piece, i) => (piece.kind === 'space' ? piece.text : <span key={i} data-kind={piece.kind}>{piece.text}</span>))}
      </code>
      {notes && (
        <span className="listing__notes">
          {notes.map((note) => (
            // Reachable by keyboard through the step slider and its “Why this value?” button.
            <button key={note.event} type="button" tabIndex={-1} onClick={() => onAsk(note.event)} aria-label={verb === 'Map' ? `Map ${note.text} on line ${index + 1}` : `Why ${note.text} on line ${index + 1}?`}>
              {note.text}
            </button>
          ))}
        </span>
      )}
    </li>
  );
}, (a, b) => a.pieces === b.pieces && a.faded === b.faded && a.active === b.active && a.mapped === b.mapped && a.verb === b.verb && a.onAsk === b.onAsk && sameNotes(a.notes, b.notes));

type ListingProps = {
  ref: RefObject<HTMLOListElement | null>;
  /** Tells one text from another: lines of a new one are new lines. */
  name: string;
  lines: Piece[][];
  notes: Map<number, Note[]> | null;
  /** The lines that an answer rests on. The others are dimmed. */
  kept: ReadonlySet<number> | undefined;
  mapped: number | undefined;
  active: number | null;
  verb: LineProps['verb'];
  onAsk: LineProps['onAsk'];
};

/** The source, with the values that each line last produced beside it. */
export default function Listing({ ref, name, lines, notes, kept, mapped, active, verb, onAsk }: ListingProps) {
  return (
    <ol ref={ref} className="listing" data-asked={!!kept || undefined} tabIndex={0} aria-label="Shader source with the values it computed">
      {lines.map((pieces, index) => (
        <Line
          key={`${name}-${index}`}
          index={index}
          pieces={pieces}
          notes={notes?.get(index)}
          faded={!!kept && !kept.has(index)}
          mapped={mapped === index}
          active={active === index}
          verb={verb}
          onAsk={onAsk}
        />
      ))}
    </ol>
  );
}
