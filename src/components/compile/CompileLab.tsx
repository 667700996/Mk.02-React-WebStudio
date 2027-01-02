'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import CodeField from '@/components/code/CodeField';
import Listing from '@/components/compile/Listing';
import Numbers from '@/components/compile/Numbers';
import Rail from '@/components/compile/Rail';
import RuleField from '@/components/compile/RuleField';
import StepCard from '@/components/compile/StepCard';
import { useInquiry } from '@/components/compile/useInquiry';
import Choices from '@/components/trace/Choices';
import CopyLink from '@/components/trace/CopyLink';
import { answerTo, outcomeOf } from '@/compile/answer';
import { EXAMPLES, RULES } from '@/compile/examples';
import { nodeAt } from '@/compile/graph/graph';
import { bitsOf } from '@/compile/graph/operate';
import { run } from '@/compile/graph/run';
import type { Inquiry } from '@/compile/inquiry';
import { tokensOf } from '@/compile/language/syntax';
import { laidOver } from '@/compile/text/living';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { followAddress, writeAddress } from '@/lib/linkedFlow';

const [ADDRESS, WITH] = ['#fn=', '&rule='];
const OWN = 'Your own';
/** Characters. A longer text is no function that anyone wrote for this page. */
const LONGEST = 20_000;
/** Operations for one run. It happens while somebody writes, so it has to be over at once. */
const PATIENCE = 150_000;
/** Milliseconds for each step when all are shown one after the other. */
const PACE = 2400;
/** Numbers to begin with for a function that somebody wrote. */
const SOME = [12n, 7n, 5n, 3n, 2n, 1n];
const NOTHING_LIT: readonly never[] = [];

type Source = { text: string; rule: string; used: boolean };
/** An example may bring a rule along that is used on it. Otherwise the one that is there stays to be looked at. */
const sourceOf = ({ text, rule }: (typeof EXAMPLES)[number], before = RULES[0]): Source => ({ text, rule: rule ?? before, used: rule !== undefined });
const addressOf = ({ text, rule, used }: Source) => ADDRESS + encodeURIComponent(text) + (used && rule ? WITH + encodeURIComponent(rule) : '');

/** What an address carries, or null if it cannot be read. */
function sourceIn(hash: string): Source | null {
  try {
    const [text, rule] = hash.slice(ADDRESS.length).split(WITH).map(decodeURIComponent);
    return hash.length > 3 * LONGEST ? null : { text, rule: rule ?? RULES[0], used: rule !== undefined };
  } catch {
    return null; // Cut off in the middle of a letter.
  }
}

/** A function, what an optimiser makes of it step by step, and a proof for each of them. The `first` one was looked into along with the page. */
export default function CompileLab({ first }: { first: Inquiry }) {
  const id = useId();
  const [source, setSource] = useState(() => sourceOf(EXAMPLES[0]));
  const [lost, setLost] = useState(false);
  const { text, rule, used } = source;
  const inquiry = useInquiry(text, rule, used, first);
  const { refusal, steps, trial, done, seconds } = inquiry;
  // The page is built with a function, and there is never less than the last one that could be read.
  const program = inquiry.program ?? first.program!;
  const { graph } = program.stage;
  const wrong = refusal?.text === text ? refusal : null;
  const isStale = program.text !== text;

  /** Which step is looked at. Null stays with the newest. */
  const [chosen, setChosen] = useState<number | null>(0);
  const at = Math.min(chosen ?? steps.length, steps.length);
  const [playing, setPlaying] = useState(false);
  const still = useReducedMotion();
  const play = (from: number) => {
    setChosen(from);
    setPlaying(true);
  };
  // Whoever comes here sees all steps go by once. Without motion it is the last one that they see.
  const hasBegunRef = useRef(false);
  useEffect(() => {
    if (still) setChosen(null);
    setPlaying(!still && !hasBegunRef.current);
    hasBegunRef.current = true;
  }, [still]);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (at < steps.length) setChosen(at + 1);
      if (at + 1 >= steps.length && done) setPlaying(false);
    }, PACE);
    return () => clearTimeout(timer);
  }, [playing, at, steps.length, done]);

  const example = EXAMPLES.find((one) => one.text === program.text);
  const signature = graph.inputs.map((id) => `${nodeAt(graph, id).name} ${nodeAt(graph, id).type}`).join();
  const [typed, setTyped] = useState<{ signature: string; values: bigint[] } | null>(null);
  const difference = steps.map(({ verdict }) => verdict).find((verdict) => verdict?.kind === 'different');
  /** What it is run with: what somebody has written, or what shows the difference, or what comes along with the example. */
  const values = useMemo(
    () => (typed?.signature === signature ? typed.values : difference?.inputs ?? graph.inputs.map((id, i) => bitsOf(example?.inputs[i] ?? SOME[i % SOME.length], nodeAt(graph, id).type))),
    [typed, signature, difference, graph, example],
  );
  const runs = useMemo(() => [graph, ...steps.map(({ stage }) => stage.graph)].map((each) => run(each, values, { patience: PATIENCE })), [graph, steps, values]);
  const counts = useMemo(() => {
    const found = new Map<number, number>();
    run(at ? steps[at - 1].stage.graph : graph, values, { patience: PATIENCE, visit: (block) => void found.set(block, (found.get(block) ?? 0) + 1) });
    return found;
  }, [at, steps, graph, values]);
  const pages = useMemo(() => {
    const lines = [program.stage.lines, ...steps.map(({ stage }) => stage.lines)];
    return lines.map((each, step) => laidOver(step ? lines[step - 1] : null, each));
  }, [program, steps]);
  /** Room for the longest of them, so that nothing below it jumps from step to step. */
  const room = Math.max(...pages.map((rows) => rows.reduce((sum, { was }) => sum + (was === null ? 1 : 2), 0)));

  const change = (next: Source) => {
    setSource(next);
    setLost(false);
    setChosen(null);
    setPlaying(false);
    setTyped(null);
  };
  useEffect(() => {
    const open = (hash: string) => {
      const linked = hash.startsWith(ADDRESS) ? sourceIn(hash) : sourceOf(EXAMPLES[0]);
      setLost(linked === null);
      setSource(linked ?? sourceOf(EXAMPLES[0]));
      setTyped(null);
    };
    if (window.location.hash.startsWith(ADDRESS)) open(window.location.hash);
    return followAddress(open);
  }, []);
  /** What the visitor writes or chooses is in the address at once. */
  const write = (next: Source) => {
    change(next);
    writeAddress(next.text === EXAMPLES[0].text && !next.used ? '' : addressOf(next));
  };

  const { answer, words } = answerTo(inquiry);
  const [before, after] = [runs[0], runs[at]].map((each) => outcomeOf(each, graph.result));
  return (
    <div className="compile">
      <div className="compile__intro">
        <Choices
          label="Functions to begin with"
          options={[...EXAMPLES.map(({ name }) => [name, name] as const), ...(EXAMPLES.some((one) => one.text === text) ? [] : [[OWN, OWN] as const])]}
          value={EXAMPLES.find((one) => one.text === text)?.name ?? OWN}
          onChoose={(name) => {
            const next = EXAMPLES.find((one) => one.name === name);
            if (next) write(sourceOf(next, rule));
          }}
        />
        <p className="t-body compile__about" id={`${id}-about`}>
          {lost ? 'The link could not be read as a function, so this is another one.' : EXAMPLES.find((one) => one.text === text)?.about ?? 'Your function is looked into again after every change.'}
        </p>
      </div>

      <div className="compile__text">
        <CodeField
          label="The function"
          text={text}
          tokensOf={tokensOf}
          lit={NOTHING_LIT}
          wrong={wrong}
          describedBy={`${id}-about ${id}-wrong`}
          onChange={(next) => write({ ...source, text: next })}
          longest={LONGEST}
        />
        <p className="compile__wrong t-meta" id={`${id}-wrong`} role="status">
          {wrong && `Line ${text.slice(0, wrong.at).split('\n').length}: ${wrong.complaint}`}
        </p>
        <Numbers key={signature} graph={graph} values={values} onChange={(next) => setTyped({ signature, values: next })} />
        <p className="compile__gives" role="status">
          {before === after ? <>gives <strong>{before}</strong></> : <>gave <strong>{before}</strong>, and now gives <strong data-other>{after}</strong></>}
        </p>
      </div>

      <div className="compile__result">
        <div className="compile__verdict" data-stale={isStale || undefined}>
          <p className="t-h2" role="status">{answer}</p>
          <div className="compile__controls">
            <button type="button" className="button" disabled={!steps.length} onClick={() => (playing ? setPlaying(false) : play(at === steps.length ? 0 : at))}>
              <Icon name={playing ? 'pause' : 'play'} /> {playing ? 'Pause' : 'Play'}
            </button>
            <CopyLink key={addressOf(source)} to={`/compile${addressOf({ ...source, text: program.text })}`} behind={isStale} />
          </div>
          <p className="t-body">{words}{done && <span className="compile__time"> {inquiry.program === first.program ? 'Worked out when this page was built.' : `Worked out in ${seconds < 0.1 ? 'less than 0.1' : seconds.toFixed(1)} s.`}</span>}</p>
        </div>

        <div className="compile__steps" data-stale={isStale || undefined}>
          <Rail steps={steps} runs={runs} result={graph.result} chosen={at} onChoose={(step) => {
            setChosen(step);
            setPlaying(false);
          }} />
          <Listing rows={pages[at]} room={room} counts={counts} label={at ? `The function after step ${at}` : 'The function as it was understood'} />
          <StepCard step={at ? steps[at - 1] : null} number={at} />
          <p className="t-meta compile__rough">The bars are the work left with these numbers, by a rough count: 12 for a division, 3 for a multiplication, 2 for a decision, 1 for most other things.</p>
        </div>

      </div>

      <div className="compile__rule">
        <RuleField
          rule={rule}
          used={used}
          trial={trial}
          idle={used && done && !isStale && rule.trim() !== '' && !steps.some(({ kind }) => kind === 'own')}
          onWrite={(next) => write({ ...source, rule: next })}
          onUse={(next) => write({ ...source, used: next })}
        />
      </div>
    </div>
  );
}
