import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import SectionHead from '@/components/SectionHead';
import TraceLab from '@/components/trace/TraceLab';
import { updateVertex } from '@/lib/field/shaders';
import { simulate } from '@/lib/field/wgsl';
import { reveal } from '@/lib/reveal';

export const metadata: Metadata = {
  title: 'Trace',
  description: 'A debugger for the shader behind the home page: follow one particle through the code that moves it, value by value, and see where it goes next.',
  alternates: { canonical: '/trace' },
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
] as const;

export default function TracePage() {
  return (
    <>
      <header className="container trace-hero">
        <h1 className="t-h2">Trace a particle.</h1>
        <p className="t-body">
          The GPU moves these particles and shows no working. Here is the working: the same shader, run again on the
          CPU, with every number it computes for one of them. The orange line is that particle’s future, worked out
          in advance: watch it arrive at the ring.
        </p>
      </header>
      <section className="container" aria-label="Shader debugger">
        <TraceLab sources={{ wgsl: simulate, glsl: updateVertex }} />
      </section>

      <section className="section container" aria-labelledby="trace-how">
        <div className="grid">
          <SectionHead index="01" label="How it works" aside="No shader tool, no library" />
          <h2 id="trace-how" className="visually-hidden">How it works</h2>
          <ol className="grid colophon__principles">
            {parts.map(({ title, body, href, link }, index) => (
              <li key={href} {...reveal(index)}>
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
