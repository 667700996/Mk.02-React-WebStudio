/**
 * # Terms made of wires
 *
 * What the normal forms leave open is a question about bits. Each term becomes a row of wires with the gates behind it that work it out,
 * and the search is asked whether two rows can ever differ. A term that stands in many places is built once.
 */

import type { Literal } from '../../decide/sat/formula.ts';
import { NO, YES, type Gates } from '../../decide/sat/gates.ts';
import { add, constantWord, divide, equalWords, freeWord, less, multiply, type Word } from '../../decide/sat/words.ts';
import type { Kept, Term, Terms } from './terms.ts';

const flipped = (word: Word): Word => word.map((l) => l ^ 1);
const highest = (word: Word): Literal => word[word.length - 1];

export type Wiring = ReturnType<typeof createWiring>;

export function createWiring(gates: Gates, terms: Terms) {
  const words = new Map<Term, Word>();
  const products = new Map<string, Word>();
  const choose = (on: Literal, a: Word, b: Word): Word => a.map((l, i) => gates.choose(on, l, b[i]));
  const negated = (word: Word): Word => add(gates, flipped(word), [], YES).slice(0, word.length);
  const sized = (word: Word, width: number, fill: Literal = NO): Word => Array.from({ length: width }, (_, i) => word[i] ?? fill);
  /** With the sign turned round if it is set. */
  const absolute = (word: Word): Word => choose(highest(word), negated(word), word);

  function productOf(factors: readonly Term[], width: number): Word {
    if (factors.length === 1) return wordOf(factors[0]);
    const key = factors.join();
    let found = products.get(key);
    if (!found) products.set(key, (found = multiply(gates, productOf(factors.slice(0, -1), width), wordOf(factors[factors.length - 1]), width)));
    return found;
  }
  /** Adds and takes away as few shifted rows as will do: 15 times something is 16 times less once. */
  function sumOf(parts: readonly { factors: readonly Term[]; times: bigint }[], width: number): Word {
    let total: Word = constantWord(0, width);
    const put = (word: Word, places: number, minus: boolean) => {
      const moved = sized([...new Array<Literal>(places).fill(NO), ...word], width);
      total = add(gates, total, minus ? flipped(moved) : moved, minus ? YES : NO).slice(0, width);
    };
    for (const { factors, times } of parts) {
      if (!factors.length) {
        put(constantWord(times, width), 0, false);
        continue;
      }
      const word = productOf(factors, width);
      let left = BigInt.asIntN(width, times);
      for (let places = 0; left && places < width; places++, left >>= 1n) {
        if (!(left & 1n)) continue;
        const minus = (left & 3n) === 3n;
        put(word, places, minus);
        left += minus ? 1n : -1n;
      }
    }
    return total;
  }
  function shifted(word: Word, by: Word, op: 'shl' | 'shr' | 'sshr'): Word {
    const fill = op === 'sshr' ? highest(word) : NO;
    return by.slice(0, Math.log2(word.length)).reduce<Word>((now, l, i) => {
      const places = 1 << i;
      return choose(l, now.map((_, k) => now[op === 'shl' ? k - places : k + places] ?? fill), now);
    }, word);
  }
  /** How many zeros stand before the first one in the order of this row. */
  function zerosBefore(word: Word): Word {
    const width = Math.log2(word.length) + 1;
    return word.reduceRight<Word>((later, l, i) => choose(l, constantWord(i, width), later), constantWord(word.length, width));
  }
  const counted = (word: Word): Word => (word.length === 1 ? word : add(gates, counted(word.slice(0, word.length / 2)), counted(word.slice(word.length / 2))));

  /** Division with a sign goes by the sizes, and the sign is put on afterwards. By zero it gives minus one, whatever the signs are. */
  function signedQuotient(a: Word, b: Word): Word {
    const { quotient } = divide(gates, absolute(a), absolute(b));
    const isZero = equalWords(gates, b, []);
    const isNegative = gates.and(gates.xor(highest(a), highest(b)), isZero ^ 1);
    return choose(isNegative, negated(quotient), quotient);
  }

  function build(op: Exclude<Kept, 'eq'>, width: number, args: readonly Term[]): Word {
    const inputs = args.map(wordOf);
    const [a, b, c] = inputs;
    const bitwise = (join: (...inputs: Literal[]) => Literal) => a.map((_, i) => join(...inputs.map((word) => word[i])));
    switch (op) {
      case 'and': return bitwise(gates.and);
      case 'or': return bitwise(gates.or);
      case 'xor': return bitwise((...bits) => bits.reduce(gates.xor));
      case 'not': return flipped(a);
      case 'mul': return multiply(gates, a, b, width);
      case 'shl':
      case 'shr':
      case 'sshr': return shifted(a, b, op);
      case 'div': return divide(gates, a, b).quotient;
      case 'sdiv': return signedQuotient(a, b);
      case 'less': return [less(gates, a, b)];
      // With the highest bit turned round, numbers with a sign are in the order of those without.
      case 'sless': return [less(gates, a.with(-1, highest(a) ^ 1), b.with(-1, highest(b) ^ 1))];
      case 'choose': return choose(a[0], b, c);
      case 'above': return sized(zerosBefore([...a].reverse()), width);
      case 'below': return sized(zerosBefore(a), width);
      case 'ones': return sized(counted(a), width);
      case 'wide':
      case 'low': return sized(a, width);
      case 'swide': return sized(a, width, highest(a));
    }
  }

  function wordOf(term: Term): Word {
    let found = words.get(term);
    if (found) return found;
    const entry = terms.entry(term);
    if (entry.kind === 'number') found = constantWord(entry.value, entry.width);
    else if (entry.kind === 'variable') found = freeWord(gates, entry.width);
    else if (entry.kind === 'sum') found = sumOf(entry.parts, entry.width);
    else if (entry.op === 'eq') found = [isZero(entry.args[0])];
    else found = build(entry.op, entry.width, entry.args);
    words.set(term, found);
    return found;
  }

  /** A difference is zero if what is added is as much as what is taken away, and nobody needs to work out the difference for that. */
  function isZero(term: Term): Literal {
    const entry = terms.entry(term);
    if (entry.kind !== 'sum') return equalWords(gates, wordOf(term), []);
    const isTaken = ({ times }: { times: bigint }) => BigInt.asIntN(entry.width, times) < 0n;
    const taken = entry.parts.filter(isTaken).map(({ factors, times }) => ({ factors, times: -times }));
    return equalWords(gates, sumOf(entry.parts.filter((part) => !isTaken(part)), entry.width), sumOf(taken, entry.width));
  }

  return {
    wordOf,
    /** Of a yes or no. */
    literalOf: (term: Term): Literal => wordOf(term)[0],
    /** What a variable is in an answer. Those that nobody has asked about can be anything. */
    numberFrom: (term: Term, holds: (l: Literal) => boolean): bigint => (words.get(term) ?? []).reduce((sum, l, i) => sum | (holds(l) ? 1n << BigInt(i) : 0n), 0n),
  };
}
