import fs from 'fs';
import path from 'path';
import { cache } from 'react';
import matter from 'gray-matter';
import { toIsoDate } from '@/lib/format';

const postsDirectory = path.join(process.cwd(), 'content/posts');
const POST_FILE = /\.mdx?$/;

export type PostFrontMatter = {
  title: string;
  date: string | Date;
  excerpt?: string;
  description?: string;
  category?: string;
  tags?: string[];
  featured?: boolean;
};

export type PostListItem = {
  id: string;
  title: string;
  date: string;
  excerpt: string;
  category?: string;
  tags: string[];
  featured: boolean;
  readingTimeMinutes: number;
};

export type PostData = PostListItem & {
  content: string;
};

const computeReadingTime = (content: string) => {
  const words = content.trim().split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
};

const toExcerpt = (frontMatter: PostFrontMatter, content: string) => {
  if (frontMatter.excerpt) return frontMatter.excerpt;
  if (frontMatter.description) return frontMatter.description;
  const plain = content.replace(/[#>*`\-]/g, '').split('\n').filter(Boolean).join(' ').trim();
  return plain.length > 160 ? `${plain.slice(0, 157).trimEnd()}…` : plain;
};

// Read the directory once per render pass; every page, the sitemap, and the command menu share it.
const readAllPosts = cache((): PostData[] => {
  if (!fs.existsSync(postsDirectory)) return [];

  return fs
    .readdirSync(postsDirectory)
    .filter((fileName) => POST_FILE.test(fileName))
    .map((fileName) => {
      const id = fileName.replace(POST_FILE, '');
      const { data, content } = matter(fs.readFileSync(path.join(postsDirectory, fileName), 'utf8'));
      const frontMatter = data as PostFrontMatter;

      return {
        id,
        title: frontMatter.title,
        date: toIsoDate(frontMatter.date),
        excerpt: toExcerpt(frontMatter, content),
        category: frontMatter.category,
        tags: frontMatter.tags ?? [],
        featured: frontMatter.featured ?? false,
        readingTimeMinutes: computeReadingTime(content),
        content,
      } satisfies PostData;
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
});

export function getSortedPostsData(): PostListItem[] {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return readAllPosts().map(({ content, ...post }) => post);
}

export function findPost(id: string): PostData | undefined {
  return readAllPosts().find((post) => post.id === id);
}
