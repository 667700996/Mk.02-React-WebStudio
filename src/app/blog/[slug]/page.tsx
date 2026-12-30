import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MDXRemote, type MDXRemoteProps } from 'next-mdx-remote/rsc';
import rehypePrettyCode, { type Options as PrettyCodeOptions } from 'rehype-pretty-code';
import Icon from '@/components/Icon';
import { canonical, openGraph } from '@/lib/deployment';
import { formatDate } from '@/lib/format';
import { findPost, getSortedPostsData } from '@/lib/posts';
import { siteConfig } from '@/lib/siteConfig';

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return getSortedPostsData().map((post) => ({ slug: post.id }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const post = findPost(slug);
  if (!post) return { title: 'Article not found' };

  return {
    title: post.title,
    description: post.excerpt,
    alternates: canonical(`/blog/${post.id}`),
    openGraph: openGraph({
      siteName: siteConfig.name,
      title: post.title,
      description: post.excerpt,
      url: `/blog/${post.id}`,
      type: 'article',
      publishedTime: post.date,
      tags: post.tags,
    }),
  };
}

const prettyCode: PrettyCodeOptions = { theme: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' }, keepBackground: false };
const mdxOptions: MDXRemoteProps['options'] = { mdxOptions: { rehypePlugins: [[rehypePrettyCode, prettyCode]] } };

export default async function PostPage({ params }: Params) {
  const { slug } = await params;
  const post = findPost(slug);
  if (!post) notFound();

  const posts = getSortedPostsData();
  const index = posts.findIndex((item) => item.id === post.id);
  const newer = posts[index - 1];
  const older = posts[index + 1];

  return (
    <article className="container article">
      <header className="grid article__header">
        <div className="article__crumbs t-meta">
          <Link href="/blog" className="case__back">
            <Icon name="arrow-left" /> Insights
          </Link>
          <span>
            {post.category ?? 'Insight'} · <time dateTime={post.date}>{formatDate(post.date)}</time> ·{' '}
            {post.readingTimeMinutes} min read
          </span>
        </div>
        <h1 className="t-h1 article__title">{post.title}</h1>
        <p className="t-lead article__lead">{post.excerpt}</p>
        {post.tags.length > 0 && (
          <ul className="article__tags t-meta" aria-label="Tags">
            {post.tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        )}
      </header>

      <div className="grid">
        <div className="prose">
          <MDXRemote source={post.content} options={mdxOptions} />
        </div>
      </div>

      <nav className="grid article__pager" aria-label="More insights">
        {older ? (
          <Link href={`/blog/${older.id}`} className="article__pager-link">
            <span className="t-meta">Previous</span>
            <span className="t-h3">{older.title}</span>
          </Link>
        ) : <span />}
        {newer && (
          <Link href={`/blog/${newer.id}`} className="article__pager-link article__pager-link--next">
            <span className="t-meta">Next</span>
            <span className="t-h3">{newer.title}</span>
          </Link>
        )}
      </nav>
    </article>
  );
}
