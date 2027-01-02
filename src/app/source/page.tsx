import type { Metadata } from 'next';
import Link from 'next/link';
import SectionHead from '@/components/SectionHead';
import SourceMap from '@/components/source/SourceMap';
import { many } from '@/ground/plural';
import { canonical } from '@/lib/deployment';
import { allModules, linkedNames, sourceMap } from '@/lib/sourceAtlas';
import { codebaseStats } from '@/lib/sourceFiles';
import { sourceSystems } from '@/lib/sourceIndex';
import '@/styles/source.scss';

export const metadata: Metadata = {
  title: 'Source',
  description: 'All the code behind this site as a map: every file a page that can be read, followed from name to name, and run with a value beside every line.',
  alternates: canonical('/source'),
};

export default function SourceIndex() {
  const stats = codebaseStats();
  const modules = allModules();

  return (
    <>
      <section className="container source-hero">
        <header className="grid">
          <h1 className="t-h1">
            Read the code
            <br />
            <span className="t-mute">like an essay.</span>
          </h1>
          <p>
            Every TypeScript file that makes this site has a page, set from the file itself when the site is built. Its comments are the
            essay, the names in its code lead to where they are defined, and most of them can be run where they stand, with a value beside every
            line. <Link href="/source/decide-solver">Try it on the solver</Link>.
          </p>
        </header>
        <SourceMap map={sourceMap()} />
        <dl className="source-stats t-meta">
          <div><dt>Files, with styles and tests</dt><dd>{stats.files}</dd></div>
          <div><dt>Lines in them</dt><dd>{stats.lines.toLocaleString('en-US')}</dd></div>
          <div><dt>Pages of code here</dt><dd>{modules.length}</dd></div>
          <div><dt>Names in them that lead somewhere</dt><dd>{linkedNames().toLocaleString('en-US')}</dd></div>
        </dl>
      </section>

      <section className="section container" aria-labelledby="systems-title">
        <div className="grid">
          <SectionHead index="01" label="Systems" aside="From the ground up" />
          <h2 id="systems-title" className="visually-hidden">Systems</h2>
        </div>
        {sourceSystems.map(({ id, name, about }, system) => {
          const all = modules.filter((each) => each.system === system);
          const others = all.filter(({ chosen }) => !chosen);
          return (
            <section key={id} id={id} className="grid source-system" aria-labelledby={`${id}-title`}>
              <div className="source-system__about">
                <h3 id={`${id}-title`} className="t-h2">{name}</h3>
                <p>{about}</p>
                <p className="t-meta">{many(all.length, 'file')}, {many(all.reduce((sum, { lines }) => sum + lines, 0), 'line')}</p>
              </div>
              <div className="source-system__modules">
                {all.length > others.length && (
                  <ul>
                    {all.filter(({ chosen }) => chosen).map(({ slug, title, summary }) => (
                      <li key={slug}><Link href={`/source/${slug}`} prefetch={false}><span>{title}</span> <span>{summary}</span></Link></li>
                    ))}
                  </ul>
                )}
                {others.length > 0 && (
                  <p className="source-system__others">
                    {all.length > others.length && <span className="t-meta">And also</span>}
                    {others.map(({ slug, title, path }) => <Link key={slug} href={`/source/${slug}`} prefetch={false} title={path}>{title}</Link>)}
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </section>
    </>
  );
}
