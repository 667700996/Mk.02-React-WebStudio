import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/deployment';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    ...(siteUrl && { sitemap: `${siteUrl}/sitemap.xml` }),
  };
}
