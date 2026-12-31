import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import SectionHead from '@/components/SectionHead';
import { canonical } from '@/lib/deployment';
import { describeSource } from '@/lib/literate';
import { reveal } from '@/lib/reveal';
import { codebaseStats, readSource } from '@/lib/sourceFiles';
import { sourceModules } from '@/lib/sourceIndex';

export const metadata: Metadata = {
  title: 'Source',
  description: 'The code behind this site, typeset from its own comments: physics, GPU simulation, scheduling, parsing.',
  alternates: canonical('/source'),
};

export default function SourceIndex() {
  const stats = codebaseStats();
  const modules = sourceModules.map((entry) => ({ ...entry, ...describeSource(readSource(entry.path)) }));

  return (
    <>
      <header className="container page-hero">
        <p className="t-meta page-hero__kicker">Source</p>
        <h1 className="t-display page-hero__title">
          Read the code
          <br />
          <span className="t-mute">like an essay.</span>
        </h1>
        <div className="grid page-hero__body">
          <p className="t-lead page-hero__lead">
            The modules that do the interesting work, typeset from the files themselves at build time. The prose is
            the code’s own comments—nothing here is written twice, so nothing here can drift.
          </p>
          <dl className="page-hero__aside source-stats t-meta">
            <div><dt>Files</dt><dd>{stats.files}</dd></div>
            <div><dt>Lines</dt><dd>{stats.lines.toLocaleString('en-US')}</dd></div>
            <div><dt>Tests</dt><dd>{stats.tests}</dd></div>
            <div><dt>Modules here</dt><dd>{modules.length}</dd></div>
          </dl>
        </div>
      </header>

      <section className="section container" aria-labelledby="modules-title">
        <div className="grid">
          <SectionHead index="01" label="Modules" aside="In reading order" />
          <h2 id="modules-title" className="visually-hidden">Modules</h2>
        </div>
        <ol className="source-list">
          {modules.map((entry, index) => (
            <li key={entry.slug} {...reveal(index % 4)}>
              <Link href={`/source/${entry.slug}`} className="grid source-row">
                <span className="source-row__index t-meta">{String(index + 1).padStart(2, '0')}</span>
                <span className="source-row__body">
                  <span className="t-h3 source-row__title">{entry.title}</span>
                  <span className="t-body source-row__summary">{entry.summary}</span>
                  <code className="t-meta">{entry.path}</code>
                </span>
                <span className="source-row__meta t-meta">
                  <span>{entry.code} lines of code</span>
                  <span className="source-row__density" role="img" aria-label={`${Math.round((entry.comment / entry.lines) * 100)}% commentary`}>
                    <i style={{ '--density': entry.comment / entry.lines } as React.CSSProperties} />
                  </span>
                  <span>{entry.topics.join(' · ')}</span>
                </span>
                <Icon name="arrow-right" className="source-row__arrow" />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
