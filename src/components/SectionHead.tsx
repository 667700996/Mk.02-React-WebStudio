type SectionHeadProps = {
  index: string;
  label: string;
  aside?: string;
};

/** The hairline that opens every section: index, label, and a quiet aside on one baseline. */
export default function SectionHead({ index, label, aside }: SectionHeadProps) {
  return (
    <div className="section-head t-meta" data-reveal="">
      <span className="section-head__index">{index}</span>
      <span className="section-head__label">{label}</span>
      {aside && <span className="section-head__aside">{aside}</span>}
    </div>
  );
}
