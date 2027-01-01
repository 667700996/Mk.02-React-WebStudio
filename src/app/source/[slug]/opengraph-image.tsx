import { ogSize, renderOgCard } from '@/lib/og';
import { findModule } from '@/lib/sourceAtlas';
import { sourceModules, sourceSystems } from '@/lib/sourceIndex';

export const size = ogSize;
export const contentType = 'image/png';
export const alt = 'Commonline source module';

export const dynamicParams = false;

/** Those to read first have a card of their own. The others share that of the site. */
export function generateStaticParams() {
  return sourceModules.map(({ slug }) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = findModule(slug)!;
  return renderOgCard({
    kicker: `Source · ${sourceSystems[entry.system].name}`,
    title: entry.title,
    subtitle: entry.summary,
    footnote: entry.path,
  });
}
