import type { Metadata } from 'next';
import { canonical } from '@/lib/deployment';
import { siteConfig } from '@/lib/siteConfig';

export const metadata: Metadata = {
  title: 'Contact',
  description: `Write to ${siteConfig.author} by email.`,
  alternates: canonical('/contact'),
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
