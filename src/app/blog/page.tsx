import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { canonical } from '@/lib/deployment';
import { formatDate } from '@/lib/format';
import { getSortedPostsData } from '@/lib/posts';
import { reveal } from '@/lib/reveal';

export const metadata: Metadata = {
  title: 'Insights',
  description: 'Notes on the code and the design of this site.',
  alternates: canonical('/blog'),
  ...(getSortedPostsData().length === 0 && { robots: { index: false } }),
};

export default function BlogPage() {
  const posts = getSortedPostsData();

  return (
    <>
      <header className="container page-hero">
        <p className="t-meta page-hero__kicker">Insights</p>
        <h1 className="t-display page-hero__title">
          Field notes<span className="accent-dot">.</span>
        </h1>
        <div className="grid page-hero__body">
          <p className="t-lead page-hero__lead">
            Notes on the code and the design of this site.
          </p>
          <p className="t-meta page-hero__aside">{posts.length} entries</p>
        </div>
      </header>

      <section className="section container" aria-label="All insights">
        {posts.length === 0 ? (
          <p className="t-body">
            Nothing is published yet. Until then, <Link className="text-link" href="/source">read the code</Link>
          </p>
        ) : (
          <ol className="post-list">
            {posts.map((post, index) => (
              <li key={post.id} {...reveal(index)}>
                <Link href={`/blog/${post.id}`} className="grid post-row">
                  <time className="t-meta post-row__date" dateTime={post.date}>
                    {formatDate(post.date)}
                  </time>
                  <span className="post-row__body">
                    <span className="post-row__title t-h3">{post.title}</span>
                    <span className="post-row__excerpt t-body">{post.excerpt}</span>
                  </span>
                  <span className="t-meta post-row__meta">
                    {post.category ?? 'Insight'} · {post.readingTimeMinutes} min
                  </span>
                  <Icon name="arrow-right" className="post-row__arrow" />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
