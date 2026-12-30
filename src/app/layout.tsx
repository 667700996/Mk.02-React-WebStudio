import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Suspense } from 'react';
import './globals.scss';
import Analytics from '@/components/Analytics';
import CommandMenu from '@/components/CommandMenu';
import DevOverlays from '@/components/DevOverlays';
import Footer from '@/components/Footer';
import Navbar from '@/components/Navbar';
import RevealObserver from '@/components/RevealObserver';
import ScrollProgressBar from '@/components/ScrollProgressBar';
import Toaster from '@/components/Toaster';
import { ViewTransitionBoundary } from '@/components/ViewTransitions';
import { canonical, openGraph, siteUrl } from '@/lib/deployment';
import { motionTokenCss } from '@/lib/motionTokens';
import { getSortedPostsData } from '@/lib/posts';
import { siteConfig } from '@/lib/siteConfig';
import { themeInitScript } from '@/lib/themeScript';

// Geist ships with the repository (src/assets/fonts), so a build needs no network.
const sans = localFont({
  src: '../assets/fonts/geist-latin.woff2',
  weight: '100 900',
  variable: '--font-geist',
  display: 'swap',
});

const mono = localFont({
  src: '../assets/fonts/geist-mono-latin.woff2',
  weight: '100 900',
  variable: '--font-geist-mono',
  display: 'swap',
});

/** Insights stay out of the menus and the metadata until there is a post to read. */
const hasPosts = getSortedPostsData().length > 0;

const ogImage = {
  url: '/og-commonline-2026.jpg',
  width: 1731,
  height: 909,
  alt: 'Commonline — Make complexity feel inevitable.',
};

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: {
    default: `${siteConfig.name} — Portfolio of ${siteConfig.author}`,
    template: `%s — ${siteConfig.name}`,
  },
  description: siteConfig.description,
  keywords: siteConfig.keywords,
  // Title and description are omitted on purpose: Next fills them from each page's own metadata,
  // and the Twitter card in turn falls back to Open Graph (including per-route generated images).
  openGraph: openGraph({
    url: './',
    siteName: siteConfig.name,
    type: 'website',
    locale: 'en_US',
    images: [ogImage],
  }),
  twitter: {
    card: 'summary_large_image',
  },
  alternates: {
    ...canonical('/'),
    ...(siteUrl && hasPosts && { types: { 'application/rss+xml': [{ url: '/feed.xml', title: `${siteConfig.name} — Insights` }] } }),
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafaf9' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0b0c' },
  ],
  colorScheme: 'light dark',
};

const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: siteConfig.author,
  email: siteConfig.email,
  ...(siteUrl && { url: siteUrl }),
  sameAs: siteConfig.socials.map((social) => social.href),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const posts = getSortedPostsData().map(({ id, title, category }) => ({ id, title, category }));

  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* Spring easings, solved and compiled at build time. Browsers without linear() keep the cubic fallbacks. */}
        <style dangerouslySetInnerHTML={{ __html: motionTokenCss }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      </head>
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <ScrollProgressBar />
        <Navbar hasPosts={hasPosts} />
        <main id="main" className="site-main" tabIndex={-1}>
          {children}
        </main>
        <Footer hasPosts={hasPosts} />
        <CommandMenu posts={posts} />
        <Toaster />
        <DevOverlays />
        <ViewTransitionBoundary />
        <RevealObserver />
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </body>
    </html>
  );
}
