import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';
import { siteConfig } from '@/lib/siteConfig';

export const metadata: Metadata = {
  title: 'Privacy',
  description: `Privacy policy for ${siteConfig.name}.`,
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      kicker="Privacy"
      title="Privacy policy"
      lead={`We respect your data and keep collection to the minimum required to operate ${siteConfig.name}.`}
      sections={[
        {
          heading: 'Information we collect',
          body: 'We collect information you submit through forms, such as your name, email, and project details. We also collect basic analytics to understand traffic and improve performance.',
        },
        {
          heading: 'How we use information',
          body: 'We use your information to respond to inquiries, deliver services, and improve the experience. We do not sell personal data.',
        },
        {
          heading: 'Data retention',
          body: 'We retain inquiry data for as long as necessary to support the engagement. You may request deletion at any time.',
        },
        {
          heading: 'Third-party services',
          body: 'We may use third-party tools for analytics and infrastructure. These providers are contractually required to protect your data.',
        },
      ]}
    />
  );
}
