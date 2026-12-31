import type { Metadata } from 'next';
import Link from 'next/link';
import EasingPlot from '@/components/colophon/EasingPlot';
import SpringPlot from '@/components/colophon/SpringPlot';
import TokenSwatches from '@/components/colophon/TokenSwatches';
import TypeSpecimen from '@/components/colophon/TypeSpecimen';
import LiveVitals from '@/components/LiveVitals';
import SectionHead from '@/components/SectionHead';
import { canonical } from '@/lib/deployment';
import pkg from '../../../package.json';
import { describeSprings } from '@/lib/motionTokens';
import { reveal } from '@/lib/reveal';

const fieldPaths = [
  {
    api: 'WebGPU',
    thread: 'worker',
    query: 'webgpu',
    simulation: 'WGSL compute shader, particles updated in place',
    when: 'The default wherever a worker can reach a WebGPU adapter',
  },
  {
    api: 'WebGL2',
    thread: 'worker',
    query: 'webgl2',
    simulation: 'Vertex shader with transform feedback, ping-pong buffers',
    when: 'No WebGPU adapter, or its compiler rejects the WGSL',
  },
  {
    api: 'WebGPU',
    thread: 'main thread',
    query: 'main',
    simulation: 'The same compute shader',
    when: 'No OffscreenCanvas transfer, the worker cannot start, or it has no GPU',
  },
  {
    api: 'WebGL2',
    thread: 'main thread',
    query: 'webgl2,main',
    simulation: 'The same transform feedback',
    when: 'Older engines, and workers that WebGL2 is kept from',
  },
  {
    api: 'No GPU',
    thread: 'worker',
    query: 'wasm',
    simulation: 'The same shaders, compiled to WebAssembly by the site itself',
    when: 'No GPU API on either thread, or a GPU that is lost for good',
  },
] as const;

export const metadata: Metadata = {
  title: 'Colophon',
  description: 'How this site is built: tokens, type, motion, grid, and the performance budget it is held to.',
  alternates: canonical('/colophon'),
};

const principles = [
  ['One signal colour', 'A neutral scale carries the hierarchy. Orange is reserved for state: live, selected, invalid.'],
  ['Server by default', 'Pages render on the server. JavaScript ships only where something must respond.'],
  ['Motion has a budget', 'Loops run only while visible, write straight to the DOM, and stop for reduced motion.'],
  ['Nothing hidden without JS', 'Reveal choreography is an enhancement; the document is complete without it.'],
] as const;

const commitments = [
  ['Keyboard', 'Every action is reachable: ⌘K / for commands, ← → between cases, arrow keys inside radio groups. The command menu turns single-key shortcuts off.'],
  ['Focus', 'A visible, high-contrast ring everywhere; dialogs trap and restore focus natively.'],
  ['Contrast', 'Text meets WCAG AA in both themes, verified with axe-core on every route.'],
  ['Motion', 'prefers-reduced-motion stops loops, transitions, and view-transition morphs. A pause control stops every loop for everyone else.'],
] as const;

export default function ColophonPage() {
  const dependencies = Object.keys(pkg.dependencies);

  return (
    <>
      <header className="container page-hero">
        <p className="t-meta page-hero__kicker">Colophon</p>
        <h1 className="t-display page-hero__title">
          How this site
          <br />
          <span className="t-mute">is built.</span>
        </h1>
        <div className="grid page-hero__body">
          <p className="t-lead page-hero__lead">
            A small system held to a strict standard. The colours, type sizes, and vitals below are read from the
            running page, not copied into it.
          </p>
          <p className="t-meta page-hero__aside kbd-hint">
            Press <kbd>G</kbd> grid · <kbd>P</kbd> performance
          </p>
        </div>
      </header>

      <section className="section container" aria-labelledby="principles-title">
        <div className="grid">
          <SectionHead index="01" label="Principles" aside="Fewer decisions, made once" />
          <h2 id="principles-title" className="visually-hidden">Principles</h2>
          <ol className="grid colophon__principles">
            {principles.map(([title, body], index) => (
              <li key={title} {...reveal(index)}>
                <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
                <h3 className="t-h3">{title}</h3>
                <p className="t-body">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section container" aria-labelledby="colour-title">
        <div className="grid">
          <SectionHead index="02" label="Colour" aside="Resolved values for the active theme" />
          <div className="colophon__intro" {...reveal()}>
            <h2 id="colour-title" className="t-h2">
              Neutral by default.
              <br />
              <span className="t-mute">Signal by exception.</span>
            </h2>
            <p className="t-body">Switch the theme in the footer and watch the values below change.</p>
          </div>
          <div className="colophon__wide" {...reveal(1)}>
            <TokenSwatches />
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="type-title">
        <div className="grid">
          <SectionHead index="03" label="Typography" aside="Geist & Geist Mono — variable" />
          <div className="colophon__intro" {...reveal()}>
            <h2 id="type-title" className="t-h2">
              Seven steps,
              <br />
              <span className="t-mute">all fluid.</span>
            </h2>
            <p className="t-body">
              Sizes are clamp() functions of the viewport. The readouts show size / line-height / tracking as
              resolved right now—resize the window.
            </p>
          </div>
          <div className="colophon__wide" {...reveal(1)}>
            <TypeSpecimen />
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="motion-title">
        <div className="grid">
          <SectionHead index="04" label="Motion" aside="Three curves, four durations" />
          <div className="colophon__intro" {...reveal()}>
            <h2 id="motion-title" className="t-h2">
              Timing is
              <br />
              <span className="t-mute">a material.</span>
            </h2>
            <p className="t-body">120 · 240 · 480 · 900 ms. Interactions answer fast; entrances take their time.</p>
          </div>
          <div className="colophon__wide" {...reveal(1)}>
            <EasingPlot />
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="springs-title">
        <div className="grid">
          <SectionHead index="05" label="Physics" aside="Solved at build time, run by the compositor" />
          <div className="colophon__intro" {...reveal()}>
            <h2 id="springs-title" className="t-h2">
              Springs,
              <br />
              <span className="t-mute">compiled to CSS.</span>
            </h2>
            <p className="t-body">
              Each spring is a damped harmonic oscillator solved in closed form, sampled every millisecond, then
              reduced by Ramer–Douglas–Peucker to the fewest <code>linear()</code> stops within 0.2% of the true
              motion. No JavaScript runs while they play. <Link className="text-link" href="/source/spring">Read the solver</Link>
            </p>
          </div>
          <div className="colophon__wide" {...reveal(1)}>
            <SpringPlot springs={describeSprings()} />
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="field-title">
        <div className="grid">
          <SectionHead index="06" label="Field" aside="Two APIs, two threads, or no GPU at all" />
          <div className="colophon__intro" {...reveal()}>
            <h2 id="field-title" className="t-h2">
              Five ways to draw,
              <br />
              <span className="t-mute">one picture.</span>
            </h2>
            <p className="t-body">
              The field behind the home page takes whichever path the device supports, and every path produces
              the same image. Each one can be forced from here, so all five run on a single machine.{' '}
              <Link className="text-link" href="/source/field-select">Read the selection logic</Link> or{' '}
              <Link className="text-link" href="/trace" prefetch={false}>watch one particle computed</Link>.
            </p>
          </div>
          <div className="colophon__wide paths" {...reveal(1)}>
            <table>
              <caption className="visually-hidden">Rendering paths of the home-page particle field</caption>
              <thead>
                <tr>
                  <th scope="col">Path</th>
                  <th scope="col">Simulation</th>
                  <th scope="col">Taken when</th>
                  <th scope="col">
                    <span className="visually-hidden">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {fieldPaths.map((path) => (
                  <tr key={path.query}>
                    <th scope="row">
                      {path.api}
                      <span className="t-meta">{path.thread}</span>
                    </th>
                    <td>{path.simulation}</td>
                    <td>{path.when}</td>
                    <td>
                      <Link className="text-link" href={`/?field=${path.query}`} prefetch={false}>
                        Run<span className="visually-hidden"> {path.api} on the {path.thread}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="t-meta paths__note">
              Where even that cannot run, the hero is plain type; under reduced motion the field is a single still. Press P on
              the home page to see which path is running.
            </p>
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="grid-title">
        <div className="grid">
          <SectionHead index="07" label="Grid" aside="4 → 12 columns · 8pt rhythm" />
          <div className="colophon__intro" {...reveal()}>
            <h2 id="grid-title" className="t-h2">
              Every edge
              <br />
              <span className="t-mute">lands on a line.</span>
            </h2>
            <p className="t-body">
              Four columns on phones, twelve from 900px, with a fluid gutter. Section heads use CSS subgrid so their
              labels share the page’s columns. Press <kbd>G</kbd> on any page to see it.
            </p>
          </div>
          <div className="colophon__wide colophon__grid-demo" aria-hidden="true" {...reveal(1)}>
            {Array.from({ length: 12 }, (_, index) => (
              <span key={index}>{index + 1}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="stack-title">
        <div className="grid">
          <SectionHead index="08" label="Engineering" aside={`${dependencies.length} runtime dependencies`} />
          <div className="colophon__intro" {...reveal()}>
            <h2 id="stack-title" className="t-h2">
              Small surface,
              <br />
              <span className="t-mute">strict budget.</span>
            </h2>
            <p className="t-body">
              No UI kit, no animation library, no client-side data fetching. The whole interaction layer—command
              menu, transitions, artworks, instruments—is written against platform APIs.
            </p>
          </div>
          <ul className="colophon__wide colophon__deps" {...reveal(1)}>
            {dependencies.map((name) => (
              <li key={name}>
                <code>{name}</code>
                <span className="t-meta">{pkg.dependencies[name as keyof typeof pkg.dependencies]}</span>
              </li>
            ))}
          </ul>
          <div className="colophon__wide colophon__vitals" {...reveal(2)}>
            <LiveVitals />
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="a11y-title">
        <div className="grid">
          <SectionHead index="09" label="Access" aside="Designed in, not audited on" />
          <h2 id="a11y-title" className="visually-hidden">Accessibility commitments</h2>
          <ol className="grid colophon__principles">
            {commitments.map(([title, body], index) => (
              <li key={title} {...reveal(index)}>
                <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
                <h3 className="t-h3">{title}</h3>
                <p className="t-body">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
