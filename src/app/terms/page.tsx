import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';
import { siteConfig } from '@/lib/siteConfig';

export const metadata: Metadata = {
  title: 'Terms',
  description: `Terms of service for ${siteConfig.name}.`,
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <LegalPage
      kicker="Terms"
      title="Terms of service"
      lead={`These terms define how you may use ${siteConfig.name} and how we deliver services.`}
      sections={[
        {
          heading: 'Use of site',
          body: 'You may use this site for informational purposes only. Do not attempt to interfere with its operation or security.',
        },
        {
          heading: 'Services',
          body: 'Project scope, timelines, and fees are defined in a separate statement of work. This site does not constitute a binding offer.',
        },
        {
          heading: 'Intellectual property',
          body: `All content and design elements are owned by ${siteConfig.name} unless stated otherwise. Unauthorized reuse is prohibited.`,
        },
        {
          heading: 'Limitation of liability',
          body: 'We provide the site as-is and make no warranties. We are not liable for any damages arising from its use.',
        },
      ]}
    />
  );
}
