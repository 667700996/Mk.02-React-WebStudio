import { siteConfig } from '@/lib/siteConfig';

type LegalPageProps = {
  kicker: string;
  title: string;
  lead: string;
  sections: Array<{ heading: string; body: React.ReactNode }>;
};

export default function LegalPage({ kicker, title, lead, sections }: LegalPageProps) {
  return (
    <>
      <header className="container page-hero page-hero--compact">
        <p className="t-meta page-hero__kicker">{kicker}</p>
        <h1 className="t-h1 page-hero__title">{title}</h1>
        <div className="grid page-hero__body">
          <p className="t-lead page-hero__lead">{lead}</p>
        </div>
      </header>

      <div className="container">
        <ol className="legal">
          {sections.map((section, index) => (
            <li key={section.heading} className="grid">
              <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
              <h2 className="t-h3">{section.heading}</h2>
              <p className="t-body">{section.body}</p>
            </li>
          ))}
          <li className="grid">
            <span className="t-meta">{String(sections.length + 1).padStart(2, '0')}</span>
            <h2 className="t-h3">Contact</h2>
            <p className="t-body">
              Questions can be sent to <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>.
            </p>
          </li>
        </ol>
      </div>
    </>
  );
}
