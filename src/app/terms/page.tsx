import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';
import { canonical } from '@/lib/deployment';
import { siteConfig } from '@/lib/siteConfig';

export const metadata: Metadata = {
  title: 'Terms',
  description: `The licence of ${siteConfig.name} and its code.`,
  alternates: canonical('/terms'),
};

export default function TermsPage() {
  return (
    <LegalPage
      kicker="Terms"
      title="Terms"
      lead="The site is a personal portfolio, and its code is open source."
      sections={[
        {
          heading: 'Licence',
          body: (
            <>
              The code is published <a href={siteConfig.repository}>on GitHub</a> under the MIT licence, © 2025{' '}
              {siteConfig.author}. The Geist typefaces are under the SIL Open Font License 1.1.
            </>
          ),
        },
        {
          heading: 'No warranty',
          body: 'The site and its code are provided as they are, without warranty of any kind.',
        },
        {
          heading: 'Concepts',
          body: 'HALO, FLUX, and AXIOM are concepts. They are not products.',
        },
      ]}
    />
  );
}
