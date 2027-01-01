import type { MetadataRoute } from 'next';
import { notFound } from 'next/navigation';
import { siteUrl } from '@/lib/deployment';
import { labs } from '@/lib/labs';
import { getSortedPostsData } from '@/lib/posts';
import { portfolioProjects } from '@/lib/portfolioProjects';
import { sourceModules } from '@/lib/sourceIndex';

/** A sitemap lists full addresses, so without one there is none. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!siteUrl) notFound();

  const posts = getSortedPostsData();
  const page = (path: string, priority: number, lastModified?: string) => ({
    url: `${siteUrl}${path}`,
    ...(lastModified && { lastModified }),
    priority,
  });

  return [
    page('', 1),
    ...portfolioProjects.map((project) => page(`/work/${project.slug}`, 0.9)),
    page('/about', 0.8),
    ...(posts.length ? [page('/blog', 0.8)] : []),
    page('/contact', 0.8),
    page('/colophon', 0.5),
    page('/source', 0.6),
    ...labs.map(({ href }) => page(href, 0.7)),
    ...sourceModules.map((entry) => page(`/source/${entry.slug}`, 0.4)),
    ...posts.map((post) => page(`/blog/${post.id}`, 0.6, post.date)),
    page('/privacy', 0.3),
    page('/terms', 0.3),
  ];
}
