import { notFound } from 'next/navigation';
import { siteUrl } from '@/lib/deployment';
import { getSortedPostsData } from '@/lib/posts';
import { siteConfig } from '@/lib/siteConfig';

export const dynamic = 'force-static';

const escape = (value: string) =>
  value.replace(/[<>&'"]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[char]!);

/** RSS 2.0 for Insights, generated at build time, once there is an address and something to read. */
export function GET() {
  const posts = getSortedPostsData();
  if (!siteUrl || !posts.length) notFound();

  const items = posts
    .map((post) => {
      const url = `${siteUrl}/blog/${post.id}`;
      return [
        '<item>',
        `<title>${escape(post.title)}</title>`,
        `<link>${url}</link>`,
        `<guid isPermaLink="true">${url}</guid>`,
        `<pubDate>${new Date(`${post.date}T00:00:00Z`).toUTCString()}</pubDate>`,
        `<description>${escape(post.excerpt)}</description>`,
        ...post.tags.map((tag) => `<category>${escape(tag)}</category>`),
        '</item>',
      ].join('');
    })
    .join('');

  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>' +
    `<title>${escape(`${siteConfig.name} — Insights`)}</title>` +
    `<link>${siteUrl}/blog</link>` +
    `<description>${escape(siteConfig.description)}</description>` +
    '<language>en</language>' +
    `<atom:link href="${siteUrl}/feed.xml" rel="self" type="application/rss+xml"/>` +
    `<lastBuildDate>${new Date(`${posts[0].date}T00:00:00Z`).toUTCString()}</lastBuildDate>` +
    items +
    '</channel></rss>';

  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
