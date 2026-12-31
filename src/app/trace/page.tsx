import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import SectionHead from '@/components/SectionHead';
import Accord from '@/components/trace/Accord';
import TraceLab from '@/components/trace/TraceLab';
import { canonical } from '@/lib/deployment';
import { updateVertex } from '@/lib/field/shaders';
import { simulate } from '@/lib/field/wgsl';
import { reveal } from '@/lib/reveal';
import { RECORDED, spell, STEPS } from '@/lib/trace/accord';

export const metadata: Metadata = {
  title: 'Trace',
  description: 'A debugger for the shaders behind the home page: follow one particle through the code that moves it, value by value, ask one pixel how it came by its colour, or see which limits no number can ever pass.',
  alternates: canonical('/trace'),
};

const parts = [
  {
    title: 'Two languages, one tree',
    body: 'The field is written twice, in WGSL and in GLSL. Two small compilers read the very strings the GPU is given and reduce both to one typed tree.',
    href: '/source/shader-expressions',
    link: 'Read the parser',
  },
  {
    title: 'An interpreter that remembers',
    body: 'One particle at a time, it keeps every value and what each was computed from. Asking why a number is what it is means walking that record backwards.',
    href: '/source/shader-interpret',
    link: 'Read the interpreter',
  },
  {
    title: 'A compiler to WebAssembly',
    body: 'As many particles as the processor keeps up with, every frame, and one of them to the end of its life. Four at a time, each in its own lane, much as a GPU does it.',
    href: '/source/shader-wasm',
    link: 'Read the generator',
  },
  {
    title: 'The GPU as judge',
    body: 'Twice a second its memory is read back and laid over the CPU’s: those are the figures above. Every ten seconds the CPU starts again from the GPU’s numbers. A forecast counts only while the pointer keeps still.',
    href: '/source/trace-session',
    link: 'Read the comparison',
  },
  {
    title: 'A stop that is foretold',
    body: 'Name a condition in the shader’s own words. A second twin runs ahead of the field, up to ten seconds, until it comes true for a particle. The page says when, where and for which one, and the field then stops there by itself.',
    href: '/source/trace-watch',
    link: 'Read the lookout',
  },
  {
    title: 'A pixel is a history',
    body: 'Each frame dims the last and lays its particles on top. For one pixel the last 96 frames are drawn again on the CPU, by the shaders that drew them, down to the rounding of a byte. The GPU’s own pixels lie beside them.',
    href: '/source/trace-picture',
    link: 'Read the redrawing',
  },
  {
    title: 'Any line, as a landscape',
    body: 'Choose a number and the compiler cuts the shader off right there, writes the rest out as a new one, and lets the GPU run it for every pixel. The first map is of the potential: the particles run along its contours.',
    href: '/source/shader-probe',
    link: 'Read the cut',
  },
  {
    title: 'The skeleton of the flow',
    body: 'The compiler differentiates the simulation by itself. Run for every pixel, eight seconds ahead, the derivative shows the lines along which neighbours are torn apart. Drop a ring on one: how far it will be pulled out is foretold, and then it happens.',
    href: '/source/trace-folds',
    link: 'Read the folds',
  },
  {
    title: 'Any flow you can write',
    body: 'One function makes the whole field, and you may write another. The compiler checks it, writes it in the other language and proves the two alike. The GPU takes it over between two frames, and everything above goes on with it: the trace, the map and the folds. It travels in a link.',
    href: '/source/trace-law',
    link: 'Read the law',
  },
  {
    title: 'What can never happen',
    body: 'Run once with numbers, a shader says what happened. Run once with everything it could be given, it says what is possible: for each line the lowest and the highest value there can be. So it is certain, for years on end, that no particle gets lost, and a flow of yours that would lose some is found out.',
    href: '/source/shader-ranges',
    link: 'Read the limits',
  },
  {
    title: 'A proof you can try to break',
    body: 'Two shaders must agree on every particle there could be, so both are run on names instead of numbers and end in one and the same expression. Change one, and either the proof still holds or your browser finds a particle that moves differently.',
    href: '/source/trace-faults',
    link: 'Break the shader',
  },
] as const;

export default function TracePage() {
  return (
    <>
      <header className="container trace-hero">
        <h1 className="t-h2">Trace a particle.</h1>
        <p className="t-body">
          The GPU moves these particles and shows no working. Here is the working: the same shader, run again on the
          CPU, with every number it computes for one of them, and that particle’s future as the orange line. Ask about a
          pixel, map a number over the whole canvas, or see what it can never be.{' '}
          <Link href="/shader" prefetch={false}>Have a shader of your own?</Link>
        </p>
      </header>
      <section className="container" aria-label="Shader debugger">
        <TraceLab sources={{ wgsl: simulate, glsl: updateVertex }} />
      </section>

      <section className="section container" id="accord" aria-labelledby="trace-accord">
        <div className="grid">
          <SectionHead index="01" label="In accord" aside="The same bits on every device" />
          <div className="trace-accord">
            <h2 id="trace-accord" className="t-h2">To the last bit.</h2>
            <p className="t-body">
              Every GPU may round in its own way, and its compiler may put one sum in another’s place, so the
              field on one kind of GPU is never quite the field on another. This page’s compiler can take that freedom
              away. It writes the shader once more, in whole numbers only, and about those there is nothing to decide.
              Every device must then arrive at the same particles, so the checksum of all of them after {STEPS} steps can be
              printed in advance. Here this processor sets the standard, and your GPU is held against it.
            </p>
            <Link href="/source/shader-exact" className="text-link">
              Read how it is done <Icon name="arrow-right" />
            </Link>
          </div>
          <Accord recorded={spell(RECORDED)} steps={STEPS} />
        </div>
      </section>

      <section className="section container" aria-labelledby="trace-how">
        <div className="grid">
          <SectionHead index="02" label="How it works" aside="No shader tool, no library" />
          <h2 id="trace-how" className="visually-hidden">How it works</h2>
          <ol className="grid colophon__principles trace-how">
            {parts.map(({ title, body, href, link }, index) => (
              <li key={href} {...reveal(index % 3)}>
                <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
                <h3 className="t-h3">{title}</h3>
                <p className="t-body">{body}</p>
                <Link href={href} className="text-link">
                  {link} <Icon name="arrow-right" />
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
