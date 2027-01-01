import { useCallback, useEffect, useMemo, useState } from 'react';
import { afterTick, type Asked } from '@/components/silicon/chipState';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { Chip } from '@/silicon/inquiry';
import { createRun } from '@/silicon/logic/run';
import type { Film } from '@/silicon/logic/simulate';

/** The most ticks that there is room for. */
export const MOST = 64;
type Setup = { of: Chip; film: Film; /** The claim that the film breaks. */ claim: number | null };

/** The run that is looked at, the tick that stands in front, and the value whose reasons are shown. Halted, it stands still until that is over. */
export function useBench(chip: Chip, isHalted: boolean) {
  const still = useReducedMotion();
  const [setup, setSetup] = useState<Setup>(() => ({ of: chip, film: chip.film, claim: null }));
  const [tick, setTick] = useState(0);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [playing, setPlaying] = useState(false);
  if (setup.of !== chip) {
    setSetup({ of: chip, film: chip.film, claim: null });
    setTick(0);
    setAsked(null);
    setPlaying(!still);
  }
  const { circuit } = setup.of;
  const { film, claim } = setup;
  const run = useMemo(() => createRun(circuit, film), [circuit, film]);
  const last = film.length - 1;
  const at = Math.min(tick, last);
  const grounds = useMemo(() => (asked && asked.tick <= last ? run.why(asked.tick, asked.wires) : null), [run, asked, last]);
  /** The nodes that had a part in what was asked for, tick by tick. */
  const story = useMemo(() => {
    if (!grounds) return null;
    const byTick = film.map(() => new Set<number>());
    for (const { node, tick: when } of grounds.story) byTick[when].add(node);
    return byTick;
  }, [grounds, film]);

  /** At the end of a film stands the failure, and with it all that led there. */
  const failure = useCallback((of: Chip, broken: number, when: number): Asked => {
    const { wire, site } = of.circuit.claims[broken];
    const { at, end } = of.circuit.sites[site];
    return { name: of.text.slice(at, end).replace(/;$/, ''), tick: when, wires: [wire], claim: true };
  }, []);

  useEffect(() => {
    if (!playing || isHalted) return;
    const { next, wait } = afterTick(at, last);
    const timer = setTimeout(() => {
      if (at < last) return setTick(next);
      setPlaying(false);
      if (claim !== null) setAsked(failure(setup.of, claim, last));
    }, wait);
    return () => clearTimeout(timer);
  }, [playing, isHalted, at, last, claim, setup, failure]);

  return {
    run, asked, grounds, story, playing, tick: at,
    claim,
    /** Shows how a claim fails, from the first tick on, or at once where nothing may move. */
    show: useCallback((broken: number, film: Film) => {
      setSetup({ of: chip, film, claim: broken });
      setTick(still ? film.length - 1 : 0);
      setAsked(still ? failure(chip, broken, film.length - 1) : null);
      setPlaying(!still);
    }, [chip, still, failure]),
    ask(next: Asked | null) {
      setPlaying(false);
      setAsked(next);
      if (next) setTick(next.tick);
    },
    go(when: number) {
      setPlaying(false);
      setTick(when);
    },
    play(on: boolean) {
      if (on && at === last) setTick(0);
      if (on) setAsked(null);
      setPlaying(on);
    },
    /** Runs again with other numbers. It is no longer the film of a claim then. */
    change: (film: Film) => setSetup({ of: setup.of, film, claim: null }),
    film,
  };
}
