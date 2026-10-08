import Link from 'next/link';
import Icon from '@/components/Icon';

export default function NotFound() {
  return (
    <section className="container page-hero not-found">
      <p className="t-meta page-hero__kicker">Error 404</p>
      <h1 className="t-display page-hero__title">
        Out of orbit<span className="accent-dot">.</span>
      </h1>
      <div className="grid page-hero__body">
        <p className="t-lead page-hero__lead">
          This page doesn’t exist—or it moved. Head back to the index, or press <kbd>/</kbd> to search.
        </p>
      </div>
      <div className="cta__actions not-found__actions">
        <Link href="/" className="button button--solid">
          <Icon name="arrow-left" /> Back to index
        </Link>
        <Link href="/#work" className="text-link">
          Selected work
        </Link>
      </div>
    </section>
  );
}
