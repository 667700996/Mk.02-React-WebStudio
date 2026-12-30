import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Fragment } from 'react';
import Icon from '@/components/Icon';
import BreakIt from '@/components/trace/BreakIt';
import LiveValues from '@/components/trace/LiveValues';
import { canonical, openGraph } from '@/lib/deployment';
import { highlight } from '@/lib/highlight';
import { describeSource, parseLiterate, type Block, type Inline } from '@/lib/literate';
import { siteConfig } from '@/lib/siteConfig';
import { readSource } from '@/lib/sourceFiles';
import { findSourceModule, sourceModules } from '@/lib/sourceIndex';
import { simulation } from '@/lib/trace/faults';

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return sourceModules.map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const entry = findSourceModule(slug);
  if (!entry) return { title: 'Module not found' };
  return {
    title: `${entry.title} — Source`,
    description: entry.summary,
    alternates: canonical(`/source/${entry.slug}`),
    openGraph: openGraph({ type: 'website', locale: 'en_US', siteName: siteConfig.name, title: `${entry.title} — Source`, description: entry.summary, url: `/source/${entry.slug}` }),
  };
}

function Inlines({ content }: { content: Inline[] }) {
  return content.map((token, index) => {
    switch (token.kind) {
      case 'code':
        return <code key={index}>{token.text}</code>;
      case 'strong':
        return <strong key={index}>{token.text}</strong>;
      case 'em':
        return <em key={index}>{token.text}</em>;
      default:
        return <Fragment key={index}>{token.text}</Fragment>;
    }
  });
}

function Prose({ blocks, first }: { blocks: Block[]; first: boolean }) {
  return blocks.map((block, index) => {
    switch (block.kind) {
      case 'heading':
        // The file's own title is the page's h1; headings inside a entry become h2/h3.
        if (first && index === 0 && block.level === 1) return null;
        return block.level <= 2 ? (
          <h2 key={index} className="t-h3"><Inlines content={block.content} /></h2>
        ) : (
          <h3 key={index}><Inlines content={block.content} /></h3>
        );
      case 'paragraph':
        return <p key={index}><Inlines content={block.content} /></p>;
      case 'list': {
        const List = block.ordered ? 'ol' : 'ul';
        return (
          <List key={index}>
            {block.items.map((item, i) => (
              <li key={i}><Inlines content={item} /></li>
            ))}
          </List>
        );
      }
      case 'pre':
        return <pre key={index} className="literate__math">{block.text}</pre>;
    }
  });
}

export default async function SourcePage({ params }: Params) {
  const { slug } = await params;
  const entry = findSourceModule(slug);
  if (!entry) notFound();

  const source = readSource(entry.path);
  const stats = describeSource(source);
  const lang = entry.path.endsWith('.tsx') ? 'tsx' : 'ts';
  const sections = await Promise.all(
    parseLiterate(source).map(async (section) => ({ ...section, html: section.code ? await highlight(section.code, lang) : '' })),
  );

  const position = sourceModules.findIndex((item) => item.slug === entry.slug);
  const next = sourceModules[(position + 1) % sourceModules.length];

  return (
    <article className="literate">
      <header className="container literate__header">
        <div className="article__crumbs t-meta">
          <Link href="/source" className="case__back">
            <Icon name="arrow-left" /> Source
          </Link>
          <span>
            <code>{entry.path}</code> · {stats.lines} lines · {Math.round((stats.comment / stats.lines) * 100)}% commentary
          </span>
        </div>
        <p className="t-meta">{String(position + 1).padStart(2, '0')} / {String(sourceModules.length).padStart(2, '0')} · {entry.topics.join(' · ')}</p>
        <h1 className="t-h1 literate__title">{entry.title}</h1>
        <p className="t-lead literate__lead">{entry.summary}</p>
        {entry.live === 'faults' && <BreakIt source={simulation} />}
        {entry.live && entry.live !== 'faults' && <LiveValues language={entry.live} />}
        {entry.live && entry.live !== 'faults' && (
          <p>
            <Link href="/trace" prefetch={false} className="text-link">
              Watch it compute, value by value <Icon name="arrow-right" />
            </Link>
          </p>
        )}
      </header>

      <div className="container">
        {sections.map((section, index) => (
          <section key={section.line} className="grid literate__section" aria-label={`Lines ${section.line}–${section.line + section.code.split('\n').length - 1}`}>
            <div className="literate__prose">
              <Prose blocks={section.prose} first={index === 0 || (index === 1 && sections[0].prose.length === 0)} />
            </div>
            {section.html ? (
              <div
                className="literate__code"
                style={{ counterReset: `line ${section.line - 1}` }}
                dangerouslySetInnerHTML={{ __html: section.html }}
              />
            ) : (
              <div className="literate__code literate__code--empty" />
            )}
          </section>
        ))}
      </div>

      <nav className="container case__next" aria-label="Next module">
        <Link href={`/source/${next.slug}`}>
          <span className="case__next-meta t-meta">
            <span>Next module · {next.path}</span>
          </span>
          <span className="case__next-title t-display">
            {next.title}
            <Icon name="arrow-right" />
          </span>
          <span className="t-body">{next.summary}</span>
        </Link>
      </nav>
    </article>
  );
}
