import { useEffect, useId, useMemo, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { CircuitError, type Span } from '@/silicon/language/syntax';
import { tokensOf } from '@/silicon/language/tokens';

type CodeFieldProps = {
  label: string;
  text: string;
  /** Parts of the text that are lit, and one that is wrong. */
  lit: readonly Span[];
  wrong: Span | null;
  describedBy: string;
  longest: number;
  onChange: (text: string) => void;
  onCaret: (at: number) => void;
};

/** Pixels at the edge of the box in which the text fades. */
const EDGE = 32;

type Piece = { text: string; kind: string; lit: boolean; wrong: boolean };

/** What each part of the text is. Comments are found on their own, and what comes after a mistake stays plain. */
function kindsOf(text: string): (Span & { kind: string })[] {
  const comments = [...text.matchAll(/\/\/[^\n]*/g)].map((found) => ({ at: found.index, end: found.index + found[0].length, kind: 'comment' }));
  try {
    return [...tokensOf(text), ...comments];
  } catch (error) {
    if (!(error instanceof CircuitError)) throw error;
    return [...tokensOf(text.slice(0, error.at)), ...comments];
  }
}

function piecesOf(text: string, lit: readonly Span[], wrong: Span | null): Piece[] {
  const kindAt = new Array<string>(text.length).fill('');
  for (const { at, end, kind } of kindsOf(text)) kindAt.fill(kind, at, end);
  const change = new Int32Array(text.length + 1);
  for (const { at, end } of lit) {
    change[at]++;
    change[end]--;
  }
  const pieces: Piece[] = [];
  let inside = 0;
  /** Whether nothing but spaces has come in this line. */
  let blank = true;
  for (let i = 0; i < text.length; i++) {
    inside += change[i];
    blank = text[i] === '\n' || (blank && text[i] === ' ');
    const next = { kind: kindAt[i], lit: inside > 0 && !blank && kindAt[i] !== 'comment', wrong: !!wrong && i >= wrong.at && i < Math.max(wrong.end, wrong.at + 1) };
    const last = pieces.at(-1);
    if (last && last.kind === next.kind && last.lit === next.lit && last.wrong === next.wrong) last.text += text[i];
    else pieces.push({ ...next, text: text[i] });
  }
  return pieces;
}

/** Code that can be written in. The coloured text lies under a field that is written into and shows nothing but its caret. */
export default function CodeField({ label, text, lit, wrong, describedBy, longest, onChange, onCaret }: CodeFieldProps) {
  const id = useId();
  const pieces = useMemo(() => piecesOf(text, lit, wrong), [text, lit, wrong]);
  const still = useReducedMotion();
  const boxRef = useRef<HTMLDivElement>(null);
  // What is lit or wrong stays in sight, and of more than there is room for the end: there stands the claim. Nobody who writes is moved.
  useEffect(() => {
    const box = boxRef.current!;
    const marks = box.querySelectorAll<HTMLElement>('.is-lit, .is-wrong');
    if (!marks.length || box.contains(document.activeElement)) return;
    const [first, last] = [marks[0], marks[marks.length - 1]];
    const [top, bottom] = [first.offsetTop - EDGE, last.offsetTop + last.offsetHeight + EDGE - box.clientHeight];
    box.scrollTo({ top: Math.max(bottom, Math.min(top, box.scrollTop)), behavior: still ? 'instant' : 'smooth' });
  }, [pieces, still]);
  return (
    <div className="code-field" ref={boxRef}>
      <div className="code-field__sheet">
        <pre aria-hidden="true">
          {pieces.map(({ text: part, kind, lit: on, wrong: off }, i) => (
            <span key={i} className={[kind && `is-${kind}`, on && 'is-lit', off && 'is-wrong'].filter(Boolean).join(' ') || undefined}>{part}</span>
          ))}
          {'\n'}
        </pre>
        <textarea
          id={id}
          aria-label={label}
          value={text}
          maxLength={longest}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-invalid={wrong !== null}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          onSelect={({ currentTarget: { selectionStart, selectionEnd } }) => selectionStart === selectionEnd && onCaret(selectionStart)}
        />
      </div>
    </div>
  );
}
