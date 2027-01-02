import { useMemo } from 'react';
import { TextError, type Span, type Token } from '@/ground/text/reading';

export type PiecesProps = {
  text: string;
  /** Cuts a text of this language into its tokens. */
  tokensOf: (text: string) => Token[];
  /** Parts of the text that are lit, and one that is wrong. */
  lit?: readonly Span[];
  wrong?: Span | null;
};

const NONE: readonly Span[] = [];

type Piece = { text: string; kind: string; lit: boolean; wrong: boolean };

/** What each part of the text is. Comments are found on their own, and what comes after a mistake stays plain. */
function kindsOf(text: string, tokensOf: PiecesProps['tokensOf']): (Span & { kind: string })[] {
  const comments = [...text.matchAll(/\/\/[^\n]*/g)].map((found) => ({ at: found.index, end: found.index + found[0].length, kind: 'comment' }));
  try {
    return [...tokensOf(text), ...comments];
  } catch (error) {
    if (!(error instanceof TextError)) throw error;
    return [...tokensOf(text.slice(0, error.at)), ...comments];
  }
}

function piecesOf(text: string, tokensOf: PiecesProps['tokensOf'], lit: readonly Span[], wrong: Span | null): Piece[] {
  const kindAt = new Array<string>(text.length).fill('');
  for (const { at, end, kind } of kindsOf(text, tokensOf)) kindAt.fill(kind, at, end);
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

/** A piece of code with each of its words in the colour of its kind. */
export default function Pieces({ text, tokensOf, lit = NONE, wrong = null }: PiecesProps) {
  const pieces = useMemo(() => piecesOf(text, tokensOf, lit, wrong), [text, tokensOf, lit, wrong]);
  return pieces.map(({ text: part, kind, lit: on, wrong: off }, i) => (
    <span key={i} className={[kind && `is-${kind}`, on && 'is-lit', off && 'is-wrong'].filter(Boolean).join(' ') || undefined}>{part}</span>
  ));
}
