import { formatDate } from '@/lib/format';
import { ogSize, renderOgCard } from '@/lib/og';
import { findPost, getSortedPostsData } from '@/lib/posts';

export const size = ogSize;
export const contentType = 'image/png';
export const alt = 'Commonline insight';

export function generateStaticParams() {
  return getSortedPostsData().map((post) => ({ slug: post.id }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = findPost(slug)!;
  return renderOgCard({
    kicker: `Insight · ${post.category ?? 'Notes'}`,
    title: post.title,
    subtitle: post.excerpt,
    footnote: `${formatDate(post.date)} · ${post.readingTimeMinutes} min read`,
  });
}
