'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import BrandMark from '@/components/BrandMark';
import Icon from '@/components/Icon';
import { openCommandMenu } from '@/components/CommandMenu';
import { isLab, labs } from '@/lib/labs';
import { useSingleKeysOff } from '@/lib/shortcuts';
import { siteConfig } from '@/lib/siteConfig';

const sectionIds = siteConfig.navLinks
  .filter((link) => link.href.startsWith('/#'))
  .map((link) => link.href.slice(2));

/** Tracks which home section currently owns the middle of the viewport. */
function useActiveSection(enabled: boolean) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setActive(null);
      return;
    }

    const sections = sectionIds
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => Boolean(element));

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id);
          else setActive((current) => (current === entry.target.id ? null : current));
        });
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [enabled]);

  return active;
}

export default function Navbar({ hasPosts }: { hasPosts: boolean }) {
  const navLinks = siteConfig.navLinks.filter((link) => hasPosts || link.href !== '/blog');
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const activeSection = useActiveSection(pathname === '/');
  const keysOff = useSingleKeysOff();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const closeOnDesktop = window.matchMedia('(min-width: 900px)');
    const onBreakpoint = () => closeOnDesktop.matches && setOpen(false);

    document.documentElement.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    closeOnDesktop.addEventListener('change', onBreakpoint);

    return () => {
      document.documentElement.style.overflow = '';
      window.removeEventListener('keydown', closeOnEscape);
      closeOnDesktop.removeEventListener('change', onBreakpoint);
    };
  }, [open]);

  const currentFor = (href: string) => {
    if (href === '/#labs' && isLab(pathname)) return 'true';
    if (href.startsWith('/#')) return activeSection === href.slice(2) ? 'location' : undefined;
    return pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined;
  };

  return (
    <>
      <header className="nav" data-scrolled={scrolled || open}>
        <div className="container grid nav__inner">
          <Link href="/" className="brand nav__brand" aria-label={`${siteConfig.name} — home`}>
            <BrandMark />
            <span>{siteConfig.name}</span>
          </Link>

          <nav className="nav__links" aria-label="Primary">
            {navLinks.map((link) => (
              <Link key={link.href} href={link.href} className="nav-link" aria-current={currentFor(link.href)}>
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="nav__actions">
            <button
              type="button"
              className="kbd-trigger"
              onClick={openCommandMenu}
              aria-keyshortcuts={keysOff ? 'Meta+K Control+K' : 'Meta+K Control+K /'}
              aria-haspopup="dialog"
            >
              <Icon name="search" />
              <span className="kbd-trigger__label">Search</span>
              <kbd aria-hidden="true">⌘K</kbd>
            </button>
            <Link href={siteConfig.primaryCta.href} className="button button--solid nav-cta nav__cta">
              {siteConfig.primaryCta.label}
            </Link>
            <button
              type="button"
              className="menu-toggle nav__menu"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((value) => !value)}
            >
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>

      <div id="mobile-menu" className="mobile-menu" data-open={open} inert={!open}>
        <nav aria-label="Mobile">
          <ul className="mobile-menu__links">
            {[{ label: 'Index', href: '/' }, ...navLinks, { label: 'Contact', href: '/contact' }].map(
              (link, index) => (
                <li key={link.href} style={{ '--i': index } as React.CSSProperties}>
                  <Link href={link.href} onClick={() => setOpen(false)} aria-current={currentFor(link.href)}>
                    <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
                    {link.label}
                  </Link>
                  {link.href === '/#labs' && (
                    <ul className="mobile-menu__labs">
                      {labs.map(({ href, name }) => (
                        <li key={href}>
                          <Link href={href} prefetch={false} onClick={() => setOpen(false)} aria-current={currentFor(href)}>{name}</Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ),
            )}
          </ul>
        </nav>
        <p className="t-meta">
          {siteConfig.email}
          <br />
          Designed and built by {siteConfig.author}
        </p>
      </div>
    </>
  );
}
