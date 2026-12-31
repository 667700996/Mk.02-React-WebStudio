import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import SectionHead from '@/components/SectionHead';
import { canonical } from '@/lib/deployment';
import { reveal } from '@/lib/reveal';
import { siteConfig } from '@/lib/siteConfig';

export const metadata: Metadata = {
  title: 'About',
  description: `${siteConfig.name} is the work of one person, ${siteConfig.author}: interface design, motion, and frontend architecture.`,
  alternates: canonical('/about'),
};

const capabilities = [
  ['01', 'Product thinking', 'Framing ambiguous problems, modelling systems, prototyping the decisive interaction.'],
  ['02', 'Visual direction', 'Holding one identity together with disciplined type, colour, composition, and art direction.'],
  ['03', 'Motion systems', 'Turning timing, physics, and spatial behaviour into a coherent interaction language.'],
  ['04', 'Creative engineering', 'Resilient React, WebGL, and WebGPU, with performance built into the concept.'],
] as const;

const values = [
  ['Clarity', 'The interface should reveal the idea, not compete with it.'],
  ['Restraint', 'A single precise gesture beats ten decorative effects.'],
  ['Curiosity', 'The best technical decisions often begin as visual questions.'],
  ['Finish', 'Quality lives in the last five percent: easing, focus, copy, loading, edge cases.'],
] as const;

const creed = ['Taste with logic', 'Systems with soul', 'Technology with purpose'] as const;

export default function AboutPage() {
  return (
    <>
      <header className="container page-hero">
        <p className="t-meta page-hero__kicker">About</p>
        <h1 className="t-display page-hero__title">
          I design systems
          <br />
          <span className="t-mute">you can feel.</span>
        </h1>
        <div className="grid page-hero__body">
          <p className="t-lead page-hero__lead">
            {siteConfig.name} is the work of one person, {siteConfig.author}, made where interface design, motion, and
            frontend architecture become one craft.
          </p>
          <p className="t-meta page-hero__aside">
            <a href={siteConfig.socials[0].href}>{siteConfig.socials[0].href.replace('https://', '')}</a>
          </p>
        </div>
        <ul className="grid creed">
          {creed.map((line, index) => (
            <li key={line}>
              <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
              {line}
            </li>
          ))}
        </ul>
      </header>

      <section className="section container" aria-labelledby="pov-title">
        <div className="grid">
          <SectionHead index="01" label="Point of view" aside="Craft is a system" />
          <p id="pov-title" className="t-h1 about__pov" {...reveal()}>
            I believe technology should feel <span className="accent-text">inevitable</span>—not because it is
            familiar, but because every detail has been resolved with enough care that no other answer feels
            possible.
          </p>
        </div>
      </section>

      <section className="section container" aria-labelledby="capability-title">
        <div className="grid">
          <SectionHead index="02" label="Practice" aside="Full-stack creativity" />
          <div className="about__sticky" {...reveal()}>
            <h2 id="capability-title" className="t-h2">
              From first question
              <br />
              <span className="t-mute">to final frame.</span>
            </h2>
            <p className="t-body">One continuous line of thinking across strategy, design, motion, and code.</p>
          </div>
          <ol className="about__capabilities">
            {capabilities.map(([number, title, description], index) => (
              <li key={number} {...reveal(index)}>
                <span className="t-meta">{number}</span>
                <h3 className="t-h3">{title}</h3>
                <p className="t-body">{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section container" aria-labelledby="values-title">
        <div className="grid">
          <SectionHead index="03" label="Operating principles" aside="How the work gets better" />
          <h2 id="values-title" className="t-h2 about__values-title" {...reveal()}>
            The standard is
            <br />
            <span className="t-mute">the experience.</span>
          </h2>
          <ol className="grid about__values">
            {values.map(([title, body], index) => (
              <li key={title} {...reveal(index)}>
                <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
                <h3 className="t-h3">{title}</h3>
                <p className="t-body">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section container" aria-labelledby="contact-title">
        <div className="grid">
          <SectionHead index="04" label="Contact" aside="By email" />
          <div className="cta" {...reveal()}>
            <h2 id="contact-title" className="t-h1">
              Questions, corrections,
              <br />
              <span className="t-mute">better ideas.</span>
            </h2>
            <p className="t-lead about__now-copy">
              The code of this site is public, and a message about it goes straight to the person who wrote it.
            </p>
            <div className="cta__actions">
              <Link href="/contact" className="button button--solid">
                {siteConfig.primaryCta.label} <Icon name="arrow-up-right" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
