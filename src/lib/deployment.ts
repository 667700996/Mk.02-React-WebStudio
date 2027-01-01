import type { Metadata } from 'next';

const { SITE_URL } = process.env;

/**
 * Where the site is deployed: `SITE_URL`, read at build time, without a trailing slash. Empty until it
 * is set, and then whatever needs a full address is left out, since Next would write localhost there.
 */
export const siteUrl = SITE_URL ? new URL(SITE_URL).href.replace(/\/+$/, '') : '';

export const canonical = (path: string): Metadata['alternates'] => (siteUrl ? { canonical: path } : undefined);

/** A page's Open Graph data. Without an address it names no page and no picture, not even a generated card. */
export const openGraph = (data: NonNullable<Metadata['openGraph']>): Metadata['openGraph'] =>
  siteUrl ? data : { ...data, url: undefined, images: [] };

/** The picture of every page that has none of its own. */
export const ogImage = {
  url: '/og-commonline-2026.jpg',
  width: 1731,
  height: 909,
  alt: 'Commonline — Make complexity feel inevitable.',
};
