import { ogSize, renderOgCard } from '@/lib/og';
import { findSourceModule, sourceModules } from '@/lib/sourceIndex';

export const size = ogSize;
export const contentType = 'image/png';
export const alt = 'Commonline source module';

export function generateStaticParams() {
  return sourceModules.map((entry) => ({ slug: entry.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = findSourceModule(slug)!;
  const position = sourceModules.indexOf(entry) + 1;
  return renderOgCard({
    kicker: `Source ${String(position).padStart(2, '0')} / ${String(sourceModules.length).padStart(2, '0')}`,
    title: entry.title,
    subtitle: entry.summary,
    footnote: entry.path,
  });
}
