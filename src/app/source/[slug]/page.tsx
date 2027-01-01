import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Fragment } from 'react';
import Icon from '@/components/Icon';
import CodeReader from '@/components/source/CodeReader';
import Prose from '@/components/source/Prose';
import RunIt from '@/components/source/RunIt';
import BreakIt from '@/components/trace/BreakIt';
import LiveValues from '@/components/trace/LiveValues';
import { canonical, ogImage, openGraph } from '@/lib/deployment';
import { siteConfig } from '@/lib/siteConfig';
import { allModules, findModule, readModule, trials, type ModuleLink } from '@/lib/sourceAtlas';
import { sourceSystems } from '@/lib/sourceIndex';
import { simulation } from '@/lib/trace/faults';
import '@/styles/source.scss';

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return allModules().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const entry = findModule(slug);
  if (!entry) return { title: 'Module not found' };
  const title = `${entry.title} — Source`;
  const description = entry.summary || `${entry.path}, with every name linked to where it is defined.`;
  return {
    title,
    description,
    alternates: canonical(`/source/${slug}`),
    openGraph: openGraph({ type: 'website', locale: 'en_US', siteName: siteConfig.name, title, description, url: `/source/${slug}`, ...(!entry.chosen && { images: [ogImage] }) }),
  };
}

function Neighbours({ title, modules, none }: { title: string; modules: ModuleLink[]; none: string }) {
  return (
    <div>
      <h2 className="t-meta">{title}{modules.length > 0 && ` ${modules.length}`}</h2>
      {modules.length ? (
        <ul>{modules.map(({ slug, title: name, path }) => <li key={slug}><Link href={`/source/${slug}`} prefetch={false} title={path}>{name}</Link></li>)}</ul>
      ) : (
        <p>{none}</p>
      )}
    </div>
  );
}

export default async function SourcePage({ params }: Params) {
  const { slug } = await params;
  const entry = findModule(slug);
  if (!entry) notFound();

  const { sections, stats, needs, neededBy, leadOf } = readModule(entry);
  const system = sourceSystems[entry.system];
  const live = entry.chosen?.live;
  const choices = live ? [] : trials().choicesFor(entry.path);
  const inSystem = allModules().filter((each) => each.system === entry.system);
  const next = inSystem[(inSystem.indexOf(entry) + 1) % inSystem.length];

  return (
    <article className="literate">
      <header className="container literate__header">
        <div className="article__crumbs t-meta">
          <Link href={`/source#${system.id}`} className="case__back">
            <Icon name="arrow-left" /> Source, {system.name}
          </Link>
          <span>
            <code>{entry.path}</code> · {stats.lines} lines · {Math.round((stats.comment / stats.lines) * 100)}% commentary
          </span>
        </div>
        <h1 className="t-h1 literate__title">{entry.title}</h1>
        {entry.summary && <p className="t-lead literate__lead">{entry.summary}</p>}
        {live === 'faults' && <BreakIt source={simulation} />}
        {live && live !== 'faults' && (
          <>
            <LiveValues language={live} />
            <p>
              <Link href="/trace" prefetch={false} className="text-link">
                Watch it compute, value by value <Icon name="arrow-right" />
              </Link>
            </p>
          </>
        )}
        {choices.length > 0 && <RunIt key={slug} path={entry.path} choices={choices} />}
        <nav className="literate__neighbours" aria-label="Modules next to this one">
          <Neighbours title="Needs" modules={needs} none="No other file of this site." />
          <Neighbours title="Needed by" modules={neededBy} none="No other file. It is started by the browser or by Next.js." />
        </nav>
      </header>

      <div className="container">
        <p className="literate__hint t-meta">A name leads to its definition. Rest on it to see what it is. With the keyboard, Tab enters the code and the arrow keys go from name to name.</p>
        <CodeReader slug={slug}>
          {sections.map((pieces, index) => (
            <section key={pieces[0].line} className="grid literate__section" aria-label={`Lines ${pieces[0].line}–${pieces.at(-1)!.end}`}>
              {pieces.map(({ prose, line, html }, i) => (
                <Fragment key={line}>
                  <div className="literate__beside">
                    <div className="literate__prose">
                      <Prose blocks={prose} leadOf={leadOf} hasTitle={i === 0 && (index === 0 || (index === 1 && sections[0][0].prose.length === 0))} />
                    </div>
                  </div>
                  {/* One stop for the Tab key in each section. From there the arrow keys reach all of its names. */}
                  <div
                    className={`literate__code${html ? '' : ' literate__code--empty'}`}
                    {...(html && i === 0 && { tabIndex: 0, role: 'group', 'aria-label': `Code from line ${line}` })}
                    style={{ counterReset: `line ${line - 1}` }}
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                </Fragment>
              ))}
            </section>
          ))}
        </CodeReader>
      </div>

      <nav className="container case__next" aria-label="Next module">
        <Link href={`/source/${next.slug}`}>
          <span className="case__next-meta t-meta">
            <span>Next in {system.name} · {next.path}</span>
          </span>
          <span className="case__next-title t-display">
            {next.title}
            <Icon name="arrow-right" />
          </span>
          {next.summary && <span className="t-body">{next.summary}</span>}
        </Link>
      </nav>
    </article>
  );
}
