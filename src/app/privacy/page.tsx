import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';
import { canonical } from '@/lib/deployment';
import { siteConfig } from '@/lib/siteConfig';

export const metadata: Metadata = {
  title: 'Privacy',
  description: `What ${siteConfig.name} keeps about a visit.`,
  alternates: canonical('/privacy'),
};

export default function PrivacyPage() {
  const delivers = Boolean(process.env.CONTACT_WEBHOOK_URL);

  return (
    <LegalPage
      kicker="Privacy"
      title="Privacy"
      lead="What this site keeps about your visit, checked against its code."
      sections={[
        {
          heading: 'In your browser',
          body: (
            <>
              Three choices, each saved only once you make it: the theme (<code>theme</code>), paused motion (
              <code>motion</code>), and single-key shortcuts turned off (<code>single-key-shortcuts</code>). They stay
              in this browser’s local storage, and going back to the default removes them.
            </>
          ),
        },
        {
          heading: 'On the page',
          body: 'The performance figures you can open here are measured in your browser and stay there. The site sets no cookies and loads no analytics service.',
        },
        {
          heading: 'When you write',
          body: delivers
            ? `The contact form sends your name, email address, company, reason, and message to the service that delivers them to ${siteConfig.author}. The site itself neither stores nor logs them.`
            : 'The contact form drafts the message in your own email app. The site receives none of it.',
        },
      ]}
    />
  );
}
