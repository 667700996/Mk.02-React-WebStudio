/**
 * # One line that can be held
 *
 * On the first page the field shows the line of code it runs on, and its numbers can be pulled. This is what is known about that line
 * before the compiler has been fetched: where its numbers are, what each of them does, and how a flow is written that differs from the
 * site's own in nothing else.
 */

/** What a number does, in words that go on from “…is”, and how far it can be pulled. */
export type Hold = { means: string; least: number; most: number; step: number };

/** In the order in which they stand in the line. */
export const HOLDS: readonly Hold[] = [
  { means: 'how finely the large eddies are grained', least: 0.05, most: 3, step: 0.01 },
  { means: 'how fast the large eddies change', least: 0, most: 1, step: 0.01 },
  { means: 'how strong the small eddies are', least: 0, most: 2, step: 0.01 },
  { means: 'how finely the small eddies are grained', least: 0.1, most: 9, step: 0.1 },
  { means: 'where the small eddies are taken from', least: 0, most: 40, step: 0.5 },
  { means: 'how fast the small eddies change', least: 0, most: 1, step: 0.01 },
];

const NUMBER = /\b\d+\.\d+\b/;

/** What stands around the line in the shader. */
const [BEFORE, AFTER] = ['return ', ';'];
/** The one line of a flow, or an empty one if it is written in another way. */
export const lineOf = (flow: string): string => {
  const text = flow.trim();
  return text.startsWith(BEFORE) && text.indexOf(AFTER) === text.length - 1 ? text.slice(BEFORE.length, -AFTER.length) : '';
};

/** The line without its numbers, one part more than there are numbers. */
export const partsOf = (line: string): string[] => line.split(NUMBER);
export const numbersOf = (line: string): number[] => (line.match(new RegExp(NUMBER, 'g')) ?? []).map(Number);

/** A number as both languages of a GPU want it, with its point. Its digits are as many as those of its step, so that the line keeps its length. */
export const spelt = (value: number, { step }: Hold): string => value.toFixed(step < 0.1 ? 2 : 1);

/** The flow with these numbers in the line. */
export const flowWith = (line: string, numbers: readonly number[]): string => BEFORE + partsOf(line).map((part, i) => part + (i < numbers.length ? spelt(numbers[i], HOLDS[i]) : '')).join('') + AFTER;

/** The value nearest to this one that the number can be pulled to. */
export function within({ least, most, step }: Hold, value: number): number {
  const nearest = Math.round(value / step) * step;
  return Number(Math.min(most, Math.max(least, nearest)).toFixed(3));
}

/** The numbers of a flow that is this line with other numbers in it, or null if it is another flow. */
export function numbersIn(line: string, flow: string): number[] | null {
  const other = lineOf(flow);
  const [own, its] = [partsOf(line), partsOf(other)];
  if (own.length !== its.length || own.some((part, i) => part !== its[i])) return null;
  const numbers = numbersOf(other);
  return numbers.every((value, i) => value >= HOLDS[i].least && value <= HOLDS[i].most) ? numbers : null;
}
