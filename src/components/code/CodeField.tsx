import { useEffect, useId, useRef } from 'react';
import Pieces, { type PiecesProps } from '@/components/code/Pieces';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { Span } from '@/ground/text/reading';

type CodeFieldProps = Required<PiecesProps> & {
  label: string;
  describedBy: string;
  longest: number;
  onChange: (text: string) => void;
  onCaret?: (at: number) => void;
};

/** Pixels at the edge of the box in which the text fades. */
const EDGE = 32;

/** Code that can be written in. The coloured text lies under a field that is written into and shows nothing but its caret. */
export default function CodeField({ label, text, tokensOf, lit, wrong, describedBy, longest, onChange, onCaret }: CodeFieldProps) {
  const id = useId();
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
  }, [text, lit, wrong, still]);
  return (
    <div className="code-field" ref={boxRef}>
      <div className="code-field__sheet">
        <pre aria-hidden="true">
          <Pieces text={text} tokensOf={tokensOf} lit={lit} wrong={wrong} />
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
          onSelect={({ currentTarget: { selectionStart, selectionEnd } }) => selectionStart === selectionEnd && onCaret?.(selectionStart)}
        />
      </div>
    </div>
  );
}
