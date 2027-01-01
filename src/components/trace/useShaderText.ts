import { useEffect, useRef, useState } from 'react';
import { useLatest } from '@/components/trace/useLatest';
import type { StudioState } from '@/components/trace/useStudio';
import { followAddress, writeAddress } from '@/lib/linkedFlow';
import { compileFragment } from '@/lib/shader/fragment';
import type { Fragment } from '@/lib/shader/ir';
import { complaintOf } from '@/lib/trace/bench';
import type { Part } from '@/lib/trace/loupe';
import { SAMPLES } from '@/lib/trace/samples';
import { fromShaderHash, toShaderHash } from '@/lib/trace/shaderLink';

/** Writing pauses this long before what was written is tried, ms. */
const SETTLE = 350;

/** Compiles the text, or says in a sentence what is wrong with it. */
function compile(text: string): Fragment | string {
  try {
    return compileFragment(text);
  } catch (error) {
    const { message, line, column } = error as { message: string; line?: number; column?: number };
    return line ? `Line ${line}, column ${column}: ${message.replace(/^\d+:\d+ /, '')}.` : 'The site’s compiler could not follow it.';
  }
}

type Events = {
  /** Another shader is in force. `seen`: the part that was under the loupe, if it is worth going back to. */
  onTaken(seen: Part | null): void;
  /** Nothing is in force yet, and this will not be. */
  onStuck(): void;
};

/** The text that is written and the shader that is in force: the last text that both compilers took. The address bar keeps it. */
export function useShaderText({ studioRef, partRef }: StudioState, events: Events) {
  const tell = useLatest(events);
  const [text, setText] = useState(SAMPLES[0].source);
  /** What the visitor wrote or brought, kept while they look at a sample. */
  const [mine, setMine] = useState<string | null>(null);
  const [fragment, setFragment] = useState<Fragment | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  /** Shaders that have been in force. */
  const [turn, setTurn] = useState(0);
  /** What the hand has made of it last. Its numbers come later than the text. */
  const madeRef = useRef<Fragment | null>(null);
  const write = (next: string) => [setMine, setText].forEach((set) => set(next));

  useEffect(() => {
    const bring = (hash: string) => {
      const linked = fromShaderHash(hash);
      if (linked) [setMine, setText].forEach((set) => set(linked));
      else if (!hash) setText(SAMPLES[0].source);
    };
    bring(window.location.hash);
    return followAddress(bring);
  }, []);

  // Whatever is written is tried once the writing has settled. The last one that worked goes on until then.
  const inForce = fragment?.source;
  useEffect(() => {
    if (text === inForce || text === madeRef.current?.source) return setRefused(null);
    let overtaken = false;
    const refuse = (why: string) => {
      setRefused(why);
      // Somebody who followed a link should not have to look for the reason.
      if (inForce === undefined) tell.current.onStuck();
    };
    const timer = setTimeout(async () => {
      const next = compile(text);
      const seen = partRef.current;
      if (typeof next === 'string') return refuse(next);
      try {
        if (!(await studioRef.current?.take(next))) return;
      } catch (error) {
        return overtaken ? undefined : refuse(complaintOf(error));
      }
      madeRef.current = null;
      setRefused(null);
      setFragment(next);
      setTurn((now) => now + 1);
      tell.current.onTaken(SAMPLES.some(({ source }) => source === text) ? null : seen);
      writeAddress(text === SAMPLES[0].source ? '' : toShaderHash(text));
    }, inForce === undefined ? 0 : SETTLE);
    const studio = studioRef.current;
    return () => {
      overtaken = true;
      clearTimeout(timer);
      studio?.cancel();
    };
  }, [text, inForce, studioRef, partRef, tell]);

  return {
    text, mine, fragment, refused, turn, write,
    /** The text in force. */
    source: fragment?.source ?? text,
    /** Begins with a sample, and keeps what was written. */
    begin: setText,
    /** The hand has changed a number. */
    make(next: Fragment) {
      madeRef.current = next;
      write(next.source);
    },
    /** A text that the hand has made is in force once its numbers are there. */
    adopt(shader: Fragment) {
      if (madeRef.current === shader) setFragment(shader);
    },
  };
}

export type ShaderText = ReturnType<typeof useShaderText>;
