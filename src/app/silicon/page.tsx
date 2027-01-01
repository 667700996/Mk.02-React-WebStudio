import type { Metadata } from 'next';
import PrinciplesSection from '@/components/Principles';
import SiliconLab from '@/components/silicon/SiliconLab';
import { canonical } from '@/lib/deployment';
import { EXAMPLES } from '@/silicon/examples';
import { readChip, type Chip } from '@/silicon/inquiry';
import '@/styles/silicon.scss';

export const metadata: Metadata = {
  title: 'Can it fail?',
  description: 'Write a chip and say what it must never do. The page builds it from gates, and either shows the shortest way to break it or proves that there is none.',
  alternates: canonical('/silicon'),
};

const parts = [
  {
    title: 'Words become gates',
    body: 'The page goes through the text as through a program, except that its values are wires. What is known already leaves no gate behind, and a gate that is there is used again. Every gate remembers the words that asked for it.',
    href: '/source/silicon-build',
    link: 'Read how it builds',
  },
  {
    title: 'Time becomes space',
    body: 'A chip that remembers is copied once for every tick, and each copy is fed by the one before. That is one large circuit without a memory, and whether it can fail is a question with yes or no for an answer.',
    href: '/source/silicon-claims',
    link: 'Read the proof',
  },
  {
    title: 'For ever takes a step',
    body: 'No number of ticks is for ever. But if the claims held for a while, and that alone rules out that they fail next, they never fail. Where that is not enough, the page watches the chip, guesses what else always holds, and proves the guesses along with the claims.',
    href: '/source/silicon-guess',
    link: 'Read the guesses',
  },
  {
    title: 'Every value has a story',
    body: 'If one input of an “and” is low, the other does not matter. So behind each value stands only a part of the chip, and it reaches back through what is remembered to what went in long ago. All the rest could have been different.',
    href: '/source/silicon-why',
    link: 'Read the reasons',
  },
] as const;

export default function SiliconPage() {
  return (
    <>
      <header className="container trace-hero">
        <h1 className="t-h2">Can it fail?</h1>
        <p className="t-body">
          Here is a chip as text, and what it says it will never do. The page builds it from gates and looks for the shortest way to break
          it, and for a proof that there is none. Change a word, and it looks again.
        </p>
      </header>
      <section className="container" aria-label="A chip on trial">
        <SiliconLab first={readChip(EXAMPLES[0].text) as Chip} />
      </section>

      <PrinciplesSection of={parts} id="silicon-how" index="01" label="How it works" aside="No simulator, no solver from elsewhere" className="trace-how" />
    </>
  );
}
