import { ogSize, renderOgCard } from '@/lib/og';
import { getPortfolioProject, portfolioProjects } from '@/lib/portfolioProjects';

export const size = ogSize;
export const contentType = 'image/png';
export const alt = 'Commonline case study';

export function generateStaticParams() {
  return portfolioProjects.map((project) => ({ slug: project.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = getPortfolioProject(slug)!;
  return renderOgCard({
    kicker: `Case study ${project.index} / ${String(portfolioProjects.length).padStart(2, '0')}`,
    title: project.title,
    subtitle: project.description,
    footnote: `${project.type} · ${project.year}`,
  });
}
