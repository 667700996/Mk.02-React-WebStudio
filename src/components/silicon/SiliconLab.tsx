'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import CodeField from '@/components/code/CodeField';
import Because from '@/components/silicon/Because';
import { namesOf } from '@/components/silicon/chipState';
import ClaimList, { type ClaimLine } from '@/components/silicon/ClaimList';
import Gates, { type GatesHandle } from '@/components/silicon/Gates';
import Tried from '@/components/silicon/Tried';
import { MOST, useBench } from '@/components/silicon/useBench';
import { useInquiry } from '@/components/silicon/useInquiry';
import Waves from '@/components/silicon/Waves';
import Choices from '@/components/trace/Choices';
import CopyLink from '@/components/trace/CopyLink';
import { followAddress, writeAddress } from '@/lib/linkedFlow';
import { answerTo } from '@/silicon/answer';
import { EXAMPLES } from '@/silicon/examples';
import { NO_CHIP, type Chip } from '@/silicon/inquiry';
import { tokensOf } from '@/silicon/language/syntax';
import type { Wire } from '@/silicon/logic/circuit';
import { rowsOf } from '@/silicon/logic/run';

const ADDRESS = '#chip=';
const OWN = 'Your own';
/** Characters. A longer text is no chip that anyone wrote for this page. */
const LONGEST = 20_000;

/** The text that an address carries, or null if it cannot be read. */
function textIn(hash: string): string | null {
  try {
    const text = decodeURIComponent(hash.slice(ADDRESS.length));
    return text.length > LONGEST ? null : text;
  } catch {
    return null; // Cut off in the middle of a letter.
  }
}

/** The gates that were asked for by the smallest part of the text around this place. */
function gatesAt(caret: number, { circuit: { nodes, sites } }: Chip): Set<number> {
  const used = new Set(nodes.site);
  const around = sites.filter(({ at, end }, site) => used.has(site) && at <= caret && caret <= end).sort((a, b) => a.end - a.at - (b.end - b.at));
  if (!around.length) return new Set();
  const [words] = around;
  const isInside = (site: number) => site >= 0 && sites[site].at >= words.at && sites[site].end <= words.end;
  return new Set([...nodes.site.keys()].filter((node) => isInside(nodes.site[node])));
}

/** A chip as text, at work, and on trial. The `first` one was built along with the page. */
export default function SiliconLab({ first }: { first: Chip }) {
  const id = useId();
  const gatesRef = useRef<GatesHandle>(null);
  const [text, setText] = useState(first.text);
  const [lost, setLost] = useState(false);
  const [opened, setOpened] = useState(0);
  const { inquiry, forget } = useInquiry(text, opened, first);
  const { chip, refusal, drawing, verdicts } = inquiry;
  const { circuit } = chip;
  /** What is wrong with the text as it stands. While somebody goes on writing, nobody knows. */
  const wrong = refusal?.text === text ? refusal : null;
  const bench = useBench(chip, wrong !== null);
  const { run, tick, asked, grounds, story, show } = bench;

  const rows = useMemo(() => rowsOf(circuit), [circuit]);
  const names = useMemo(() => namesOf(chip), [chip]);
  const lines = useMemo(() => {
    const byPlace = new Map<number, ClaimLine & { claims: number[] }>();
    chip.circuit.claims.forEach(({ mode, site }, claim) => {
      const { at, end } = chip.circuit.sites[site];
      const words = chip.text.slice(at, end).replace(/\s+/g, ' ').replace(/;$/, '');
      byPlace.set(at, byPlace.get(at) ?? { words, claims: [], assumed: mode === 'assume' });
      byPlace.get(at)!.claims.push(claim);
    });
    return [...byPlace.values()];
  }, [chip]);
  /** The words that had a part in what was asked for, wherever they stand. */
  const lit = useMemo(() => {
    const sites = new Set(grounds?.story.map(({ node }) => circuit.nodes.site[node]));
    return text === chip.text ? circuit.sites.filter((_, site) => sites.has(site)) : [];
  }, [grounds, circuit, text, chip]);

  // The first failure that is found is shown without asking.
  const [claim, verdict] = [...verdicts].find(([, { kind }]) => kind === 'broken') ?? [];
  useEffect(() => {
    if (claim !== undefined && verdict?.kind === 'broken') show(claim, verdict.film);
  }, [claim, verdict, show]);

  useEffect(() => {
    const open = (hash: string) => {
      const linked = hash.startsWith(ADDRESS) ? textIn(hash) : first.text;
      setLost(linked === null);
      setOpened((before) => before + 1);
      if (linked !== null && linked !== first.text) forget();
      setText(linked ?? first.text);
    };
    open(window.location.hash);
    return followAddress(open);
  }, [first, forget]);

  /** What the visitor wrote or chose is in the address as soon as it is a chip. */
  const ownRef = useRef(false);
  useEffect(() => {
    if (ownRef.current && chip !== NO_CHIP) writeAddress(chip === first || chip.text === first.text ? '' : ADDRESS + encodeURIComponent(chip.text));
  }, [chip, first]);
  const write = (next: string) => {
    ownRef.current = true;
    setText(next);
    setLost(false);
  };
  const put = (wires: readonly Wire[], value: bigint, at: number) => bench.change(bench.film.map((numbers, when) => (when !== at ? numbers : numbers.map((number, i) => (
    wires.reduce((sum, wire, k) => {
      const place = BigInt(circuit.inputs[i].bits.indexOf(wire));
      return place < 0n ? sum : BigInt.asUintN(circuit.inputs[i].bits.length, (sum & ~(1n << place)) | (((value >> BigInt(k)) & 1n) << place));
    }, number)
  )))));

  const example = EXAMPLES.find((one) => one.text === text);
  const { answer, words } = answerTo(inquiry);
  const isGiven = (wires: readonly Wire[]) => wires.every((wire) => circuit.inputs.some(({ bits }) => bits.includes(wire)));
  return (
    <div className="silicon">
      <div className="silicon__intro">
        <Choices
          label="Chips to begin with"
          options={[...EXAMPLES.map(({ name }) => [name, name] as const), ...(example ? [] : [[OWN, OWN] as const])]}
          value={example?.name ?? OWN}
          onChoose={(name) => write(EXAMPLES.find((one) => one.name === name)?.text ?? text)}
        />
        <p className="t-body silicon__about" id={`${id}-about`}>{lost ? 'The link could not be read as a chip, so this is another one.' : example?.about ?? 'What your chip claims is looked into again after every change.'}</p>
      </div>

      <div className="silicon__text">
        <CodeField
          label="The chip"
          text={text}
          tokensOf={tokensOf}
          lit={lit}
          wrong={wrong}
          describedBy={`${id}-about ${id}-wrong`}
          onChange={write}
          longest={LONGEST}
          onCaret={(caret) => text === chip.text && gatesRef.current?.point(gatesAt(caret, chip))}
        />
        <p className="silicon__wrong t-meta" id={`${id}-wrong`} role="status">
          {wrong && `Line ${text.slice(0, wrong.at).split('\n').length}: ${wrong.complaint}`}
        </p>
      </div>

      <div className="silicon__stage" data-stale={wrong ? true : undefined}>
        <Gates
          ref={gatesRef}
          drawing={drawing}
          names={names}
          says={`${circuit.nodes.count - 1} gates, inputs and bits that are remembered, at tick ${tick + 1} of ${run.history.length}.`}
          run={run}
          tick={tick}
          story={story}
          playing={bench.playing && tick < run.history.length - 1}
          onAsk={(node, when) => bench.ask({ name: names[node], tick: when, wires: [2 * node] })}
          onForget={() => bench.ask(null)}
        />
      </div>

      <div className="silicon__verdict" data-stale={text === chip.text ? undefined : wrong ? 'below' : 'all'}>
        <p className="t-h2" role="status">{answer}</p>
        <ClaimList lines={lines} inquiry={inquiry} shown={bench.claim} onShow={(claim) => {
          const verdict = verdicts.get(claim);
          if (verdict?.kind === 'broken') show(claim, verdict.film);
        }} />
        <p className="t-body">{words}</p>
        <Tried inquiry={inquiry} ticks={run.history.length} />
      </div>

      <div className="silicon__bench" data-stale={wrong ? true : undefined} hidden={chip === NO_CHIP}>
        <div className="silicon__controls">
          <button type="button" className="button" onClick={() => bench.play(!bench.playing)}>
            <Icon name={bench.playing ? 'pause' : 'play'} /> {bench.playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="button" disabled={run.history.length >= MOST} onClick={() => {
            bench.change([...bench.film, circuit.inputs.map(() => 0n)]);
            bench.go(run.history.length);
          }}>One more tick</button>
          <CopyLink key={chip.text} to={`/silicon${ADDRESS}${encodeURIComponent(chip.text)}`} behind={text !== chip.text} />
        </div>
        <Waves rows={rows} run={run} tick={tick} asked={asked} story={story} onTick={bench.go} onAsk={bench.ask} />
        <div className="silicon__because" role="status">
          {run.kept < run.history.length && <p className="t-body"><strong>{run.kept ? `From tick ${run.kept + 1} on this counts for nothing.` : 'This counts for nothing.'}</strong> What goes in does not keep to what is assumed, and the claims are only about chips where it does.</p>}
          {asked && grounds
            ? <Because asked={asked} run={run} grounds={grounds} given={isGiven(asked.wires)} bound={circuit.claims.some(({ mode }) => mode === 'assume')} onSet={(value) => put(asked.wires, value, asked.tick)} />
            : <p className="t-body">Choose any number or gate, and see what made it so. What goes in can be changed.</p>}
        </div>
      </div>
    </div>
  );
}
