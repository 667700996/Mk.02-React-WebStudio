import { useState } from 'react';
import type { Silence } from '@/lib/trace/telling';

export const PICTURES = [['colour', 'Colour'], ['value', 'This line'], ['times', 'How often'], ['edges', 'Edges'], ['drag', 'Drag'], ['zoom', 'Zoom']] as const;
export type Picture = (typeof PICTURES)[number][0];

/** What is asked of the shader: which picture, of which line, and up to which statement of the run. */
export function useQuestion() {
  const [picture, setPicture] = useState<Picture>('colour');
  /** Source offset of the statement asked about: it outlives any one trace. `own`: the visitor has chosen it, and not this page. */
  const [asked, setAsked] = useState<{ at: number; own: boolean } | null>(null);
  /** Why there is no line to show. */
  const [silence, setSilence] = useState<Silence | null>(null);
  /** Statements run so far, or null for all of them. */
  const [playhead, setPlayhead] = useState<number | null>(null);
  return {
    picture, asked, silence, playhead,
    edging: picture === 'edges', dragging: picture === 'drag', zooming: picture === 'zoom',
    seek: setPlayhead,
    /** Asks for the picture of a line, or says why there is none. */
    ask(next: Picture, line: { at: number; own: boolean } | Silence) {
      const silent = typeof line === 'string';
      setPicture(next);
      setAsked(silent ? null : line);
      setSilence(silent ? line : null);
    },
    /** Back to the colour, and every line counts alike. */
    forget() {
      setPicture('colour');
      setAsked(null);
      setSilence(null);
    },
    /** Shows a picture that is of no line. `keep`: the line that is asked about stays. */
    show(next: Picture, keep = false) {
      setPicture(next);
      setSilence(null);
      if (keep) return;
      setAsked(null);
      setPlayhead(null);
    },
  };
}

export type Question = ReturnType<typeof useQuestion>;
