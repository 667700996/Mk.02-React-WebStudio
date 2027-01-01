import Link from 'next/link';
import BrandMark from '@/components/BrandMark';
import Icon from '@/components/Icon';
import LocalTime from '@/components/LocalTime';
import MotionToggle from '@/components/MotionToggle';
import ThemeSwitch from '@/components/ThemeSwitch';
import { isLab, labs } from '@/lib/labs';
import { siteConfig } from '@/lib/siteConfig';

const sitemap = [
  { label: 'Index', href: '/' },
  { label: 'Work', href: '/#work' },
  { label: 'About', href: '/about' },
  { label: 'Insights', href: '/blog' },
  { label: 'Contact', href: '/contact' },
  { label: 'Colophon', href: '/colophon' },
  { label: 'Source', href: '/source' },
  ...labs.map(({ name, href }) => ({ label: name, href })),
];

export default function Footer({ hasPosts }: { hasPosts: boolean }) {
  return (
    <footer className="footer">
      <div className="container">
        <div className="grid footer__top">
          <div className="footer__intro">
            <Link href="/" className="brand" aria-label={`${siteConfig.name} — home`}>
              <BrandMark />
              <span>{siteConfig.name}</span>
            </Link>
            <p>Designed and built by {siteConfig.author}.</p>
          </div>

          <nav className="footer__col" aria-labelledby="footer-sitemap">
            <h2 id="footer-sitemap" className="t-meta">Sitemap</h2>
            <ul>
              {sitemap.filter((item) => hasPosts || item.href !== '/blog').map((item) => (
                <li key={item.href}>
                  {/* These pages bring whole engines along. They are fetched when asked for, not in case. */}
                  <Link href={item.href} prefetch={isLab(item.href) ? false : undefined}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="footer__col" aria-labelledby="footer-elsewhere">
            <h2 id="footer-elsewhere" className="t-meta">Elsewhere</h2>
            <ul>
              {siteConfig.socials.map((social) => (
                <li key={social.label}>
                  <a href={social.href} target="_blank" rel="noreferrer">
                    {social.label}
                    <Icon name="arrow-up-right" />
                    <span className="visually-hidden">(opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="footer__col">
            <h2 className="t-meta">Contact</h2>
            <ul>
              <li><a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a></li>
              <li className="t-meta">
                <LocalTime /> KST
              </li>
            </ul>
          </div>
        </div>

        <div className="grid footer__bottom t-meta">
          <small>© {new Date().getFullYear()} {siteConfig.author}</small>
          <span>
            <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
          </span>
          <div className="footer__controls">
            <MotionToggle />
            <ThemeSwitch />
          </div>
        </div>
      </div>
    </footer>
  );
}
