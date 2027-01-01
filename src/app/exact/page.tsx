import type { Metadata } from 'next';
import ExactLab from '@/components/exact/ExactLab';
import PrinciplesSection from '@/components/Principles';
import { canonical } from '@/lib/deployment';
import '@/styles/exact.scss';

export const metadata: Metadata = {
  title: 'Where is it true?',
  description: 'Write a formula in x and y. The page draws it with a proof for each pixel: there is a point in it, or there is none. What cannot be proven is marked.',
  alternates: canonical('/exact'),
};

const parts = [
  {
    title: 'A number with two ends',
    body: 'A computer rounds, and nobody is told. Here each step works with the least and the most that a value can be, and rounds the one down and the other up. What is right lies between them, always.',
    href: '/source/exact-float',
    link: 'Read how it rounds',
  },
  {
    title: 'A square at one stroke',
    body: 'Put a whole square in instead of a point, and out comes everything that can happen in it. If that leaves no room for the formula, the square is empty, with all its pixels. If it leaves no room for anything else, all of it is true. In between, the square is cut in four.',
    href: '/source/exact-settle',
    link: 'Read what can be said of a pixel',
  },
  {
    title: 'A line has to cross',
    body: 'Less here and more there, and on the way no jump and no gap: then somewhere between the two it is the same. That proves a point that nobody has to find. At a pole the second half is missing, and nothing is drawn.',
    href: '/source/exact-machine',
    link: 'Read what a machine answers',
  },
  {
    title: 'A second opinion',
    body: 'Every square and every pixel leaves its evidence behind. It is gone through once more afterwards, in whole numbers of any length. Where the first proof was made with the floats of the processor, the two share the question and hardly any arithmetic. Deeper down, where floats end, the second look is the same way with more digits.',
    href: '/source/exact-check',
    link: 'Read the second look',
  },
  {
    title: 'Once around a point',
    body: 'Two curves cross in a pixel, and nobody can say exactly where. So the edge of a small square is walked along. If on the way the direction of the two differences turns once in all, they have to be zero together somewhere inside.',
    href: '/source/exact-around',
    link: 'Read how the walk is counted',
  },
  {
    title: 'All of the plane',
    body: 'A picture ends at its edge. If a formula is made of whole powers alone, algebra goes on from there: it counts the pieces of the curve however far out they lie, and gives every point at which it turns or meets itself its exact name.',
    href: '/source/curve-shape',
    link: 'Read how a curve is counted',
  },
] as const;

export default function ExactPage() {
  return (
    <>
      <header className="container trace-hero">
        <h1 className="t-h2">Where is it true?</h1>
        <p className="t-body">
          Most programs draw a formula by asking at a few points and guessing the rest. This page guesses nothing. It proves of a pixel that
          there is a point in it, or that there is none, and shows the proof. Of a curve made of powers it also tells what lies beyond the
          picture: every piece, and every point at which something happens, with its exact name.
        </p>
      </header>
      <section className="container" aria-label="A formula and its picture">
        <ExactLab />
      </section>

      <PrinciplesSection of={parts} id="exact-how" index="01" label="How it works" aside="No sampling, no rounding error" className="trace-how" />
    </>
  );
}
