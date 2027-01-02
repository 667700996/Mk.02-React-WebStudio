import Link from 'next/link';
import Field from '@/components/Field';
import FieldCaption, { TraceLink } from '@/components/FieldCaption';
import FieldLine from '@/components/FieldLine';
import Icon from '@/components/Icon';
import LabStill from '@/components/LabStill';
import LiveVitals from '@/components/LiveVitals';
import LocalTime from '@/components/LocalTime';
import MotionToggle from '@/components/MotionToggle';
import SectionHead from '@/components/SectionHead';
import { TransitionLink } from '@/components/ViewTransitions';
import ProjectArtwork from '@/components/work/ProjectArtwork';
import { lineOf } from '@/lib/flowLine';
import { deliveryContract, practice, proofs, stack } from '@/lib/homeContent';
import { labs, type LabAddress } from '@/lib/labs';
import { broken, flowing, optimised, plotted, seated, shaded, type Still } from '@/lib/labStills';
import { portfolioProjects, type PortfolioProject } from '@/lib/portfolioProjects';
import { reveal } from '@/lib/reveal';
import { siteConfig } from '@/lib/siteConfig';
import { shippedBody } from '@/lib/trace/law';

/** The line of the field's shader that all of its motion comes from, without the words around it. */
const line = lineOf(shippedBody('wgsl'));

function Hero() {
  return (
    <section className="hero container" aria-labelledby="hero-title">
      <Field />
      <dl className="grid hero__spec t-meta">
        <div>
          <dt className="visually-hidden">Author</dt>
          <dd><span className="status-dot" /> Designed and built by {siteConfig.author}</dd>
        </div>
        <div>
          <dt className="visually-hidden">Code</dt>
          <dd><a href={siteConfig.repository}>Code on GitHub</a></dd>
        </div>
        <div>
          <dt className="visually-hidden">Licence</dt>
          <dd>MIT licence</dd>
        </div>
        <div>
          <dt className="visually-hidden">Time in Korea</dt>
          <dd><LocalTime /> KST</dd>
        </div>
      </dl>

      <h1 id="hero-title" className="hero__title t-display">
        <span className="hero__line"><span>Make complexity</span></span>
        <span className="hero__line"><span>feel inevitable<span className="accent-dot">.</span></span></span>
      </h1>

      <div className="grid hero__body">
        <p className="hero__intro t-lead">
          {siteConfig.description}
        </p>
        <div className="hero__actions">
          <Link href="#labs" className="button button--solid">
            Try the labs
            <Icon name="arrow-down" />
          </Link>
          <Link href="#work" className="button">
            See the work
            <Icon name="arrow-down" />
          </Link>
        </div>
      </div>

      <div className="hero__field">
        <FieldCaption />
        <TraceLink />
        <MotionToggle />
      </div>

      <FieldLine line={line} />
    </section>
  );
}

const STILLS: Record<LabAddress, () => Still | Promise<Still>> = { '/exact': plotted, '/decide': seated, '/silicon': broken, '/compile': optimised, '/shader': shaded, '/trace': flowing };

async function Labs() {
  const stills = await Promise.all(labs.map(({ href }) => STILLS[href]()));
  return (
    <section id="labs" className="section container" aria-labelledby="labs-title">
      <div className="grid">
        <SectionHead index="02" label="Labs" aside="Each picture was computed by its lab when the site was built" />
        <h2 id="labs-title" className="labs__title t-h2" {...reveal()}>
          Ask, and see
          <br />
          <span className="t-mute">why it is so.</span>
        </h2>
        <p className="labs__intro t-body" {...reveal(1)}>
          Six engines written for this site, a compiler, a prover and a debugger among them. They run in your browser, and
          whatever they answer, they show the reasons for.
        </p>
        <ul className="labs">
          {labs.map(({ href, name, about }, i) => (
            <li key={href} {...reveal(i % 3)}>
              <Link href={href} prefetch={false} className="lab-card">
                <LabStill still={stills[i]} />
                <span className="t-h3">{name} <Icon name="arrow-right" /></span>
                <span className="t-body lab-card__about">{about}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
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
            <dt className="t-meta">Proposed system</dt>
            <dd>{project.system.slice(0, 2).join(' · ')}</dd>
          </div>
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
            One person made this site, design and code alike—which keeps the idea intact from first principle to
            final frame.
          </p>
        </div>
      </section>

      <Labs />

      <section id="work" className="section container" aria-labelledby="work-title">
        <div className="grid">
          <SectionHead index="03" label="Selected work" aside="Independent concepts · 2026" />
          <h2 id="work-title" className="work__title t-h2" {...reveal()}>
            Three systems.
            <br />
            Three kinds of complexity.
          </h2>
          <p className="work__intro t-body" {...reveal(1)}>
            Concepts for spatial UI, generative identity, and explainable intelligence, each with an interactive
            study to try.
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
          <SectionHead index="04" label="Practice" aside="One continuous line from premise to production" />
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
          <SectionHead index="05" label="Engineering standard" aside="Designed for the real device, not the perfect demo" />

          <div className="system__main">
            <div className="system__copy" {...reveal()}>
              <p className="t-meta system__kicker">Delivery contract</p>
              <h2 id="system-title" className="t-h2">
                Beauty should
                <br />
                survive production.
              </h2>
              <p className="t-body">
                This site is held to a delivery contract: resilient rendering, inclusive inputs, intentional motion,
                and a system someone else can read.
              </p>
            </div>

            <div className="contract" {...reveal(1)}>
              <div className="contract__head t-meta" aria-hidden="true">
                <span>{siteConfig.name} / Quality model</span>
                <span><span className="status-dot" /> Active</span>
              </div>
              <table>
                <caption className="visually-hidden">{siteConfig.name} quality model — active</caption>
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
                <Link href={proof.href} prefetch={false} className="proof">
                  <span className="proof__figure">
                    {proof.figure} <span className="t-meta">{proof.unit}</span>
                  </span>
                  <span className="t-h3">{proof.title}</span>
                  <span className="t-body proof__body">{proof.body}</span>
                  <span className="text-link proof__link">
                    {proof.link} <Icon name="arrow-right" />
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
          <SectionHead index="06" label="Start a conversation" aside="By email" />
          <div className="cta" {...reveal()}>
            <p className="t-lead">Have a difficult idea worth making real?</p>
            <h2 id="contact-title" className="t-display">
              Let’s build what
              <br />
              <span className="t-mute">should exist.</span>
            </h2>
            <div className="cta__actions">
              <Link href="/contact" className="button button--solid">
                {siteConfig.primaryCta.label} <Icon name="arrow-up-right" />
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
