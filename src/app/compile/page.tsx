import type { Metadata } from 'next';
import PrinciplesSection from '@/components/Principles';
import CompileLab from '@/components/compile/CompileLab';
import { EXAMPLES } from '@/compile/examples';
import { lookInto } from '@/compile/inquiry';
import { canonical } from '@/lib/deployment';
import '@/styles/compile.scss';

export const metadata: Metadata = {
  title: 'Is it still the same?',
  description: 'Write a function and watch an optimiser take work out of it, step by step. Each step is proven for every input there is, loops included. Bring a rule of your own, and the page finds the number for which it is wrong.',
  alternates: canonical('/compile'),
};

const parts = [
  {
    title: 'A function becomes a graph',
    body: 'Each value is made once and has a name of its own, and each block knows where its values come from. In this form most of what an optimiser does is a small change. The listing on the page is written from the graph, so it shows what is there and not what was meant.',
    href: '/source/compile-build',
    link: 'Read how it is built',
  },
  {
    title: 'No step is believed',
    body: 'Before and after go to somebody who knows nothing about the step. Both are run side by side, and whatever agrees every time is written down. Then it is proven that all of this stays so from one round to the next. So a proof takes as long for a billion rounds as for three.',
    href: '/source/compile-same',
    link: 'Read the proof',
  },
  {
    title: 'A rule is a small program',
    body: 'What stands on the left of a rule and what stands on the right are two functions, so the same question is asked of them. A rule can be true with a sign and false without, or only for numbers that are small. The page looks at each type on its own.',
    href: '/source/compile-judge',
    link: 'Read the judge',
  },
  {
    title: 'A division in disguise',
    body: 'A processor takes much longer to divide than to multiply. For each number that is known there is another to multiply by, so that the upper bits are the answer. Whether it does for all four billion inputs is settled by looking at a few of them.',
    href: '/source/compile-divide',
    link: 'Read the trick',
  },
];

/** `/compile`: an optimiser at work, and a proof that it has changed nothing. */
export default function CompilePage() {
  return (
    <>
      <header className="container trace-hero">
        <h1 className="t-h2">Is it still the same?</h1>
        <p className="t-body">
          Here is a function, and what an optimiser makes of it. In the end there is less to do, and nothing may have changed. So each step is
          proven, for every input that there is. Write another function, or a rule of your own.
        </p>
      </header>
      <section className="container" aria-label="An optimiser at work">
        <CompileLab first={lookInto(EXAMPLES[0].text)} />
      </section>

      <PrinciplesSection of={parts} id="compile-how" index="01" label="How it works" aside="No compiler, no solver from elsewhere" className="trace-how" />
    </>
  );
}
