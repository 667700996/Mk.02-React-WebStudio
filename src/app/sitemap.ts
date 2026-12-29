import type { MetadataRoute } from 'next';
import { getSortedPostsData } from '@/lib/posts';
import { portfolioProjects } from '@/lib/portfolioProjects';
import { siteConfig } from '@/lib/siteConfig';
import { sourceModules } from '@/lib/sourceIndex';

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number, lastModified?: string) => ({
    url: `${siteConfig.url}${path}`,
    ...(lastModified && { lastModified }),
    priority,
  });

  return [
    page('', 1),
    ...portfolioProjects.map((project) => page(`/work/${project.slug}`, 0.9)),
    page('/about', 0.8),
    page('/blog', 0.8),
    page('/contact', 0.8),
    page('/colophon', 0.5),
    page('/source', 0.6),
    page('/trace', 0.7),
    ...sourceModules.map((entry) => page(`/source/${entry.slug}`, 0.4)),
    ...getSortedPostsData().map((post) => page(`/blog/${post.id}`, 0.6, post.date)),
    page('/privacy', 0.3),
    page('/terms', 0.3),
  ];
}
