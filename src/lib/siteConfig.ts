export type NavLink = {
  label: string;
  href: string;
};

export type SiteConfig = {
  name: string;
  tagline: string;
  description: string;
  author: string;
  email: string;
  repository: string;
  keywords: string[];
  navLinks: NavLink[];
  primaryCta: NavLink;
  socials: NavLink[];
};

export const siteConfig: SiteConfig = {
  name: 'Commonline',
  tagline: 'Make complexity feel inevitable.',
  description:
    'Commonline is the portfolio of Hwan: three interface concepts, and a GPU particle field that can be traced line by line.',
  author: 'Hwan',
  email: 'hwan@onnuripg.com',
  repository: 'https://github.com/667700996/Mk.02-React-WebStudio',
  keywords: [
    'design engineering',
    'next.js',
    'interactive portfolio',
    'webgpu',
    'shader debugger',
    'frontend architecture',
    'interaction design',
  ],
  navLinks: [
    { label: 'Work', href: '/#work' },
    { label: 'Practice', href: '/#practice' },
    { label: 'System', href: '/#system' },
    { label: 'Source', href: '/source' },
    { label: 'Insights', href: '/blog' },
    { label: 'About', href: '/about' },
  ],
  primaryCta: { label: 'Get in touch', href: '/contact' },
  socials: [{ label: 'GitHub', href: 'https://github.com/667700996' }],
};
