import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/Icon';
import { TransitionLink } from '@/components/ViewTransitions';
import ArtworkPlayground from '@/components/work/ArtworkPlayground';
import CaseKeyboard from '@/components/work/CaseKeyboard';
import { getPortfolioProject, portfolioProjects } from '@/lib/portfolioProjects';
import { reveal } from '@/lib/reveal';
import { siteConfig } from '@/lib/siteConfig';

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return portfolioProjects.map((project) => ({ slug: project.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const project = getPortfolioProject(slug);
  if (!project) return { title: 'Project not found' };

  const title = `${project.title} — ${project.type}`;
  return {
    title,
    description: project.description,
    alternates: { canonical: `/work/${project.slug}` },
    openGraph: { siteName: siteConfig.name, title, description: project.description, url: `/work/${project.slug}` },
  };
}

function Chapter({ index, label, children }: { index: string; label: string; children: React.ReactNode }) {
  return (
    <section className="container case__chapter" aria-label={label}>
      <div className="grid">
        <p className="case__chapter-label t-meta" {...reveal()}>
          <span>{index}</span> {label}
        </p>
        <div className="case__chapter-body">{children}</div>
      </div>
    </section>
  );
}

export default async function WorkPage({ params }: Params) {
  const { slug } = await params;
  const project = getPortfolioProject(slug);
  if (!project) notFound();

  const position = portfolioProjects.findIndex((item) => item.slug === project.slug);
  const next = portfolioProjects[(position + 1) % portfolioProjects.length];
  const previous = portfolioProjects[(position - 1 + portfolioProjects.length) % portfolioProjects.length];
  const total = String(portfolioProjects.length).padStart(2, '0');

  return (
    <article className="case">
      <header className="container case__hero">
        <div className="case__crumbs t-meta">
          <Link href="/#work" className="case__back">
            <Icon name="arrow-left" /> Selected work
          </Link>
          <span>{project.context} · {project.year}</span>
        </div>

        <p className="t-meta case__index">{project.index} / {total}</p>
        <h1 className="t-display case__title">
          <span className="vt-title" style={{ viewTransitionName: `title-${project.slug}` }}>
            {project.title}
          </span>
        </h1>

        <div className="grid case__intro">
          <p className="t-h3 case__type">{project.type}</p>
          <p className="t-lead case__lead">{project.description}</p>
        </div>
      </header>

      <div className="container case__art">
        <div className="vt-art" style={{ '--vt-art': `art-${project.slug}` } as React.CSSProperties}>
          <ArtworkPlayground slug={project.slug} />
        </div>
      </div>
      <CaseKeyboard previous={`/work/${previous.slug}`} next={`/work/${next.slug}`} />

      <div className="container">
        <dl className="grid case__brief">
          <div><dt className="t-meta">Role</dt><dd>{project.role}</dd></div>
          <div><dt className="t-meta">Timeline</dt><dd>{project.duration}</dd></div>
          <div><dt className="t-meta">Discipline</dt><dd>{project.tags.join(' · ')}</dd></div>
          <div><dt className="t-meta">Status</dt><dd>Interactive prototype</dd></div>
        </dl>
      </div>

      <Chapter index="01" label="The challenge">
        <h2 className="t-h2" {...reveal()}>
          Complexity without <span className="t-mute">confusion.</span>
        </h2>
        <p className="t-lead" {...reveal(1)}>{project.challenge}</p>
      </Chapter>

      <div className="container">
        <dl className="grid case__metrics" aria-label="Prototype metrics">
          {project.metrics.map((metric, index) => (
            <div key={metric.label} {...reveal(index)}>
              <dt className="t-meta">{metric.label}</dt>
              <dd>{metric.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <Chapter index="02" label="The idea">
        <h2 className="t-h2" {...reveal()}>
          A system that <span className="t-mute">teaches itself.</span>
        </h2>
        <p className="t-lead" {...reveal(1)}>{project.idea}</p>
      </Chapter>

      <Chapter index="03" label="Design principles">
        <h2 className="t-h2" {...reveal()}>
          Every decision <span className="t-mute">earns its place.</span>
        </h2>
        <ol className="case__principles">
          {project.principles.map((principle, index) => (
            <li key={principle.number} {...reveal(index)}>
              <span className="t-meta">{principle.number}</span>
              <h3 className="t-h3">{principle.title}</h3>
              <p className="t-body">{principle.body}</p>
            </li>
          ))}
        </ol>
      </Chapter>

      <Chapter index="04" label="System architecture">
        <h2 className="t-h2" {...reveal()}>
          Designed as a <span className="t-mute">living system.</span>
        </h2>
        <p className="t-lead" {...reveal(1)}>{project.outcome}</p>
        <ol className="case__system">
          {project.system.map((item, index) => (
            <li key={item} {...reveal(index)}>
              <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
              {item}
            </li>
          ))}
        </ol>
      </Chapter>

      <nav className="container case__next" aria-label="Next case study">
        <TransitionLink href={`/work/${next.slug}`}>
          <span className="case__next-meta t-meta">
            <span>Next case study · {next.index} / {total}</span>
            <span className="case__next-keys" aria-hidden="true">
              <kbd>←</kbd>
              <kbd>→</kbd>
            </span>
          </span>
          <span className="case__next-title t-display">
            <span className="vt-title" style={{ viewTransitionName: `title-${next.slug}` }}>{next.title}</span>
            <Icon name="arrow-right" />
          </span>
          <span className="t-body">{next.type}</span>
        </TransitionLink>
      </nav>
    </article>
  );
}
