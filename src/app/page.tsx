import Link from 'next/link';
import Field from '@/components/Field';
import FieldCaption from '@/components/FieldCaption';
import Icon from '@/components/Icon';
import LiveVitals from '@/components/LiveVitals';
import LocalTime from '@/components/LocalTime';
import MotionToggle from '@/components/MotionToggle';
import SectionHead from '@/components/SectionHead';
import { TransitionLink } from '@/components/ViewTransitions';
import ProjectArtwork from '@/components/work/ProjectArtwork';
import { deliveryContract, practice, practiceAreas, proofs, stack } from '@/lib/homeContent';
import { portfolioProjects, type PortfolioProject } from '@/lib/portfolioProjects';
import { reveal } from '@/lib/reveal';
import { siteConfig } from '@/lib/siteConfig';

function Hero() {
  return (
    <section className="hero container" aria-labelledby="hero-title">
      <Field />
      <dl className="grid hero__spec t-meta">
        <div>
          <dt className="visually-hidden">Status</dt>
          <dd><span className="status-dot" /> Available for select collaborations</dd>
        </div>
        <div>
          <dt className="visually-hidden">Location</dt>
          <dd>{siteConfig.location.city} · Worldwide</dd>
        </div>
        <div>
          <dt className="visually-hidden">Coordinates</dt>
          <dd>{siteConfig.location.latitude}, {siteConfig.location.longitude}</dd>
        </div>
        <div>
          <dt className="visually-hidden">Local time</dt>
          <dd>Local <LocalTime /></dd>
        </div>
      </dl>

      <h1 id="hero-title" className="hero__title t-display">
        <span className="hero__line"><span>Make complexity</span></span>
        <span className="hero__line"><span>feel inevitable<span className="accent-dot">.</span></span></span>
      </h1>

      <div className="grid hero__body">
        <p className="hero__intro t-lead">
          Commonline is an independent design engineering practice creating digital products, interfaces, and
          visual systems where clarity and character are inseparable.
        </p>
        <div className="hero__actions">
          <Link href="#work" className="button button--solid">
            Explore selected work
            <Icon name="arrow-down" />
          </Link>
          <Link href="/about" className="button">
            Inside the practice
            <Icon name="arrow-up-right" />
          </Link>
        </div>
      </div>

      <div className="hero__field">
        <FieldCaption />
        <Link href="/trace" prefetch={false} className="hero__trace">Trace a particle</Link>
        <MotionToggle />
      </div>

      <ol className="grid hero__rail" aria-label="Areas of practice">
        {practiceAreas.map((area, index) => (
          <li key={area}>
            <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
            {area}
          </li>
        ))}
      </ol>
    </section>
  );
}

function ProjectRow({ project }: { project: PortfolioProject }) {
  const href = `/work/${project.slug}`;

  return (
    <article className="grid project" aria-labelledby={`project-${project.slug}`}>
      <TransitionLink href={href} className="project__visual" tabIndex={-1} aria-hidden="true" {...reveal()}>
        <div className="vt-art" style={{ '--vt-art': `art-${project.slug}` } as React.CSSProperties}>
          <ProjectArtwork slug={project.slug} />
        </div>
        <span className="project__view">
          View case <Icon name="arrow-up-right" />
        </span>
      </TransitionLink>

      <div className="project__content" {...reveal(1)}>
        <div className="project__meta t-meta">
          <span>{project.index} / {String(portfolioProjects.length).padStart(2, '0')}</span>
          <span>{project.type}</span>
          <span>{project.year}</span>
        </div>

        <h3 id={`project-${project.slug}`} className="project__title">
          <TransitionLink href={href} className="vt-title" style={{ viewTransitionName: `title-${project.slug}` }}>
            {project.title}
          </TransitionLink>
        </h3>
        <p className="project__summary t-lead">{project.description}</p>

        <dl className="project__facts">
          <div>
            <dt className="t-meta">Context</dt>
            <dd>{project.context}</dd>
          </div>
          <div>
            <dt className="t-meta">Contribution</dt>
            <dd>{project.role}</dd>
          </div>
          <div>
            <dt className="t-meta">System proof</dt>
            <dd>{project.system.slice(0, 2).join(' · ')}</dd>
          </div>
        </dl>

        <dl className="project__metrics">
          {project.metrics.slice(0, 2).map((metric) => (
            <div key={metric.label}>
              <dt className="t-meta">{metric.label}</dt>
              <dd>{metric.value}</dd>
            </div>
          ))}
        </dl>

        <TransitionLink href={href} className="text-link">
          Read the system story <Icon name="arrow-right" />
        </TransitionLink>
      </div>
    </article>
  );
}

export default function Home() {
  return (
    <>
      <Hero />

      <section className="section container" aria-labelledby="statement-title">
        <div className="grid">
          <SectionHead index="01" label="Point of view" aside="Clarity is the highest form of craft" />
          <h2 id="statement-title" className="statement__title t-h1" {...reveal()}>
            The best interface doesn’t ask for attention. <span className="t-mute">It turns intention into momentum.</span>
          </h2>
          <p className="statement__aside t-lead" {...reveal(1)}>
            I work across product thinking, interaction design, and frontend architecture—keeping the idea intact
            from first principle to final frame.
          </p>
        </div>
      </section>

      <section id="work" className="section container" aria-labelledby="work-title">
        <div className="grid">
          <SectionHead index="02" label="Selected work" aside="Independent R&D · 2026" />
          <h2 id="work-title" className="work__title t-h2" {...reveal()}>
            Three systems.
            <br />
            Three kinds of complexity.
          </h2>
          <p className="work__intro t-body" {...reveal(1)}>
            Concept work used as a proving ground for spatial UI, generative identity, explainable intelligence, and
            the engineering beneath each.
          </p>
        </div>

        <div className="work__list">
          {portfolioProjects.map((project) => (
            <ProjectRow key={project.slug} project={project} />
          ))}
        </div>
      </section>

      <section id="practice" className="section container" aria-labelledby="practice-title">
        <div className="grid">
          <SectionHead index="03" label="Practice" aside="One continuous line from premise to production" />
          <h2 id="practice-title" className="practice__title t-h2" {...reveal()}>
            Craft is not a layer.
            <br />
            <span className="t-mute">It is the architecture.</span>
          </h2>
          <p className="practice__intro t-body" {...reveal(1)}>
            The work stays coherent because strategy, interface, motion, and code are resolved as one system—not
            passed between isolated disciplines.
          </p>
        </div>

        <ol className="grid practice__steps">
          {practice.map((step, index) => (
            <li key={step.number} className="practice__step" {...reveal(index)}>
              <span className="t-meta">{step.number}</span>
              <h3 className="t-h3">{step.title}</h3>
              <p className="t-body">{step.body}</p>
              <p className="t-meta">{step.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="system" className="section container" aria-labelledby="system-title">
        <div className="grid">
          <SectionHead index="04" label="Engineering standard" aside="Designed for the real device, not the perfect demo" />

          <div className="system__main">
            <div className="system__copy" {...reveal()}>
              <p className="t-meta system__kicker">Delivery contract</p>
              <h2 id="system-title" className="t-h2">
                Beauty should
                <br />
                survive production.
              </h2>
              <p className="t-body">
                Every experience is designed against a delivery contract: resilient rendering, inclusive inputs,
                intentional motion, and a system another team can understand.
              </p>
            </div>

            <div className="contract" {...reveal(1)}>
              <div className="contract__head t-meta" aria-hidden="true">
                <span>{siteConfig.shortName} / Quality model</span>
                <span><span className="status-dot" /> Active</span>
              </div>
              <table>
                <caption className="visually-hidden">{siteConfig.shortName} quality model — active</caption>
                <colgroup>
                  <col className="contract__col-index" />
                  <col className="contract__col-label" />
                  <col />
                  <col />
                </colgroup>
                <thead className="visually-hidden">
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Dimension</th>
                    <th scope="col">Standard</th>
                    <th scope="col">In practice</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryContract.map((row, index) => (
                    <tr key={row.label}>
                      <td className="t-meta">{String(index + 1).padStart(2, '0')}</td>
                      <th scope="row">{row.label}</th>
                      <td>{row.value}</td>
                      <td className="t-meta">{row.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="contract__foot t-meta">
                <span>Graceful degradation</span>
                <span>Reduced motion</span>
                <span>Semantic core</span>
              </p>
            </div>
          </div>

          <div className="system__vitals" {...reveal(2)}>
            <LiveVitals />
          </div>

          <ol className="proofs" aria-label="Proof in code">
            {proofs.map((proof, index) => (
              <li key={proof.href} {...reveal(index)}>
                <Link href={proof.href} className="proof">
                  <span className="proof__figure">
                    {proof.figure} <span className="t-meta">{proof.unit}</span>
                  </span>
                  <span className="t-h3">{proof.title}</span>
                  <span className="t-body proof__body">{proof.body}</span>
                  <span className="text-link proof__link">
                    Read the source <Icon name="arrow-right" />
                  </span>
                </Link>
              </li>
            ))}
          </ol>

          <ul className="capabilities" aria-label="Capabilities" {...reveal(2)}>
            {stack.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section container" aria-labelledby="contact-title">
        <div className="grid">
          <SectionHead index="05" label="Start a conversation" aside="New collaborations · Q4 2026" />
          <div className="cta" {...reveal()}>
            <p className="t-lead">Have a difficult idea worth making real?</p>
            <h2 id="contact-title" className="t-display">
              Let’s build what
              <br />
              <span className="t-mute">should exist.</span>
            </h2>
            <div className="cta__actions">
              <Link href="/contact" className="button button--solid">
                Begin a project <Icon name="arrow-up-right" />
              </Link>
              <a href={`mailto:${siteConfig.email}`} className="text-link">
                {siteConfig.email}
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
