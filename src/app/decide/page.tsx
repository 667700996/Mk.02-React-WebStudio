import type { Metadata } from 'next';
import DecideLab from '@/components/decide/DecideLab';
import PrinciplesSection from '@/components/Principles';
import { canonical } from '@/lib/deployment';
import '@/styles/decide.scss';

export const metadata: Metadata = {
  title: 'Is it possible?',
  description: 'Ask whether something can be at all, and get an answer or a proof that there is none. A search that learns from its contradictions runs in your browser, and two separate programs check what it says.',
  alternates: canonical('/decide'),
};

const parts = [
  {
    title: 'Everything becomes clauses',
    body: 'A clause says that at least one of a few things is true. A party, a chessboard and a multiplier all come apart into such sentences. Hold the output of the multiplier still, and it can be run backwards: from a number to its factors.',
    href: '/source/decide-gates',
    link: 'Read the gates',
  },
  {
    title: 'A contradiction is a lesson',
    body: 'The search assumes, follows and runs into a contradiction. Then it asks which few of its assumptions were to blame and writes that down as a new clause. One such lesson can rule out billions of cases at once, and the search goes on with all that it has learned so far.',
    href: '/source/decide-solver',
    link: 'Read the search',
  },
  {
    title: 'A no has to be proven',
    body: 'Nobody can check a no by looking. So every lesson is a step of a proof. A separate program follows it from the first step to the last, then walks back from the end, keeps the steps that matter and names the reasons for each.',
    href: '/source/decide-check',
    link: 'Read the checker',
  },
  {
    title: 'The last word is short',
    body: 'A third program believes neither of the two. It takes the named reasons, one clause after the other, and only looks whether each leaves a single way out. It is small enough to be read in a few minutes. Besides it one has to trust only that the question was put into clauses rightly. Or take both files along, and ask a checker of your own.',
    href: '/source/decide-recheck',
    link: 'Read all of it',
  },
] as const;

export default function DecidePage() {
  return (
    <>
      <header className="container trace-hero">
        <h1 className="t-h2">Is it possible?</h1>
        <p className="t-body">
          Some questions have too many cases to try. This page answers them with yes and an example, or with no and a proof.
          Change the numbers, and watch the search.
        </p>
      </header>
      <section className="container" aria-label="Question and answer">
        <DecideLab />
      </section>

      <PrinciplesSection of={parts} id="decide-how" index="01" label="How it works" aside="No solver library" className="trace-how" />
    </>
  );
}
