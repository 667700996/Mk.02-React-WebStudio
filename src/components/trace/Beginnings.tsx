type BeginningsProps = {
  of: ReadonlyArray<{ name: string; text: string }>;
  /** What the visitor wrote last. It stays within reach when another beginning takes its place. */
  mine: string | null;
  onChoose: (text: string) => void;
};

/** Texts to start from, and the way back to one's own. */
export default function Beginnings({ of, mine, onChoose }: BeginningsProps) {
  const own = mine !== null && !of.some(({ text }) => text.trim() === mine.trim()) ? [{ name: 'Yours', text: mine }] : [];
  return (
    <div className="law__buttons" role="group" aria-label="Start from">
      {[...of, ...own].map(({ name, text }) => (
        <button key={name} type="button" className="playground__reset t-meta" onClick={() => onChoose(text)}>{name}</button>
      ))}
    </div>
  );
}
