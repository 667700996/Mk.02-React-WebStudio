import type { Chip } from '@/silicon/inquiry';
import type { Wire } from '@/silicon/logic/circuit';
import type { Row } from '@/silicon/logic/run';

/** A value that somebody wants the reasons of. */
export type Asked = { name: string; tick: number; wires: readonly Wire[]; /** It is a claim that is asked about, and the name is what it says. */ claim?: boolean };

/** The row in which a value stands, or the one that a gate is a bit of, or -1. Two outputs can be the same wires, so the name counts first. */
export function rowOf(rows: readonly Row[], { name, wires, claim }: Asked): number {
  const same = rows.map(({ bits }) => bits.length === wires.length && bits.every((bit, i) => bit === wires[i]));
  const named = rows.findIndex((row, i) => same[i] && row.name === name);
  if (named >= 0 || claim) return named;
  const alike = same.indexOf(true);
  return alike >= 0 || wires.length > 1 ? alike : rows.findIndex(({ bits }) => bits.some((bit) => bit >> 1 === wires[0] >> 1));
}

/** Short numbers as people write them, and long ones by their bits. */
export const spell = (value: bigint, width: number) => (width > 12 ? `0x${value.toString(16).padStart(Math.ceil(width / 4), '0')}` : String(value));

/** What each node is called: by the name of a wire if it has one, and otherwise by the words that asked for it. */
export function namesOf({ text, circuit: { nodes, wires, registers, inputs, sites } }: Chip): string[] {
  const names = Array.from({ length: nodes.count }, (_, node) => {
    const site = sites[nodes.site[node]];
    const words = site ? text.slice(site.at, site.end).replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ') : '';
    return `“${words.length > 40 ? `${words.slice(0, 38)}…` : words}”`;
  });
  for (const { name, bits } of [...wires, ...registers, ...inputs]) {
    bits.forEach((bit, i) => {
      if (bit > 1 && !(bit & 1)) names[bit >> 1] = bits.length > 1 ? `${name}[${i}]` : name;
    });
  }
  return names;
}

/** Milliseconds for a tick that an eye can follow. The last few are shown like that, for there it happens. */
const PACE = 420;
const SLOWLY = 8;
/** A long way there is run through in so many steps, and no step is shorter than a screen can show. */
const STEPS = 120;
const QUICK = 32;

/** Which tick comes after one while it plays, and how long that one stands. However long a film is, its end is not far. */
export function afterTick(tick: number, last: number): { next: number; wait: number } {
  const ahead = last - SLOWLY - tick;
  if (ahead <= 0) return { next: tick + 1, wait: PACE };
  const stride = Math.ceil((last - SLOWLY) / STEPS);
  return { next: tick + Math.min(stride, ahead), wait: Math.max(QUICK, Math.min(PACE, (STEPS * QUICK) / (last - SLOWLY))) };
}
