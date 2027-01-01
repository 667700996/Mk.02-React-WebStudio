import Link from 'next/link';
import Icon from '@/components/Icon';
import SectionHead from '@/components/SectionHead';
import { reveal } from '@/lib/reveal';

type Principle = { title: string; body: string; /** Where to read on, and what the link says. */ href?: string; link?: string };

/** Short statements in a row, each with its number. */
export function Principles({ of, className, step = 3 }: { of: readonly Principle[]; className: string; /** How many come into sight one after the other. */ step?: number }) {
  return (
    <ol className={`grid ${className}`}>
      {of.map(({ title, body, href, link }, index) => (
        <li key={title} {...reveal(index % step)}>
          <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
          <h3 className="t-h3">{title}</h3>
          <p className="t-body">{body}</p>
          {href && (
            <Link href={href} className="text-link">
              {link} <Icon name="arrow-right" />
            </Link>
          )}
        </li>
      ))}
    </ol>
  );
}

/** A section of nothing but such statements. */
export default function PrinciplesSection({ of, id, index, label, title = label, aside, className = '' }: {
  of: readonly Principle[];
  id: string;
  index: string;
  label: string;
  title?: string;
  aside: string;
  className?: string;
}) {
  return (
    <section className="section container" aria-labelledby={id}>
      <div className="grid">
        <SectionHead index={index} label={label} aside={aside} />
        <h2 id={id} className="visually-hidden">{title}</h2>
        <Principles of={of} className={`colophon__principles ${className}`.trim()} />
      </div>
    </section>
  );
}
