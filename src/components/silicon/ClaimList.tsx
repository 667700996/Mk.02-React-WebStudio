import { standing } from '@/silicon/answer';
import type { Inquiry } from '@/silicon/inquiry';

/** A claim as it stands in the text. In a loop, or in a chip that is used more than once, it is made several times. */
export type ClaimLine = { words: string; claims: readonly number[]; assumed: boolean };

type ClaimListProps = {
  lines: readonly ClaimLine[];
  inquiry: Inquiry;
  /** The claim whose film is on the bench. */
  shown: number | null;
  onShow: (claim: number) => void;
};

/** What the chip says of itself, and what became of it. */
export default function ClaimList({ lines, inquiry, shown, onShow }: ClaimListProps) {
  const { verdicts } = inquiry;
  return (
    <ul className="claims">
      {lines.map(({ words, claims, assumed }, i) => {
        const [kind, said] = assumed ? ['assumed', 'taken for granted'] : standing(claims.map((claim) => verdicts.get(claim)), inquiry);
        const broken = claims.filter((claim) => verdicts.get(claim)?.kind === 'broken');
        return (
          <li key={i} data-verdict={kind}>
            <code>{words}</code>
            <span className="t-meta">{claims.length > 1 && `${claims.length} times, `}{said}</span>
            {broken.length > 0 && <button type="button" className="playground__reset t-meta" aria-pressed={broken.includes(shown ?? -1)} onClick={() => onShow(broken[0])}>Show how</button>}
          </li>
        );
      })}
    </ul>
  );
}
