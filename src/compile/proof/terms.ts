/**
 * # Two ways to say one thing
 *
 * Before anything is searched for, both programs are written down in one language in which many things can only be said in one way. Sums
 * and products are polynomials whose numbers wrap around as in the machine, so `x * 4 + x` and `5 * x` are the same entry in the same
 * table. Conditions, masks and shifts have a fixed order as well. Two terms with the same number are equal for every input there is, and
 * nothing is left to prove.
 *
 * Each rule in here holds for all numbers of that width. One of them is less plain: dividing by a fixed number can be done by multiplying
 * with a well chosen one and throwing the lower half away. Whether the chosen one is good enough is an inequality between whole numbers,
 * and it is worked out exactly.
 */

import { operate, type Operation } from '../graph/operate.ts';

/** A place in the table. */
export type Term = number;
/** A product of terms, each as often as it stands there, and how often the product is taken. */
type Monomial = { factors: readonly Term[]; times: bigint };
/** What is never written down as such: sums and what is left of a division are polynomials. */
export type Kept = Exclude<Operation, 'add' | 'sub' | 'mod' | 'smod'>;
type Entry =
  | { kind: 'number'; width: number; value: bigint }
  | { kind: 'variable'; width: number }
  | { kind: 'sum'; width: number; parts: readonly Monomial[] }
  | { kind: 'apply'; width: number; op: Kept; args: readonly Term[] };

/** Longer sums, and products of more factors, are not multiplied out. */
const LONGEST = 24;
const HIGHEST = 6;

export type Terms = ReturnType<typeof createTerms>;

const isPower = (value: bigint) => value > 0n && !(value & (value - 1n));
const placeOf = (power: bigint) => power.toString(2).length - 1;

/** What an odd number has to be multiplied by to make one. Each round doubles the bits that are right. */
function inverseOf(odd: bigint): bigint {
  let found = odd;
  for (let bits = 3; bits < 64; bits *= 2) found = BigInt.asUintN(64, found * (2n - odd * found));
  return found;
}
/** How many additions it takes at most to multiply by it. */
const effortOf = (times: bigint, width: number) => Math.min(...[times, -times].map((each) => BigInt.asUintN(width, each).toString(2).replaceAll('0', '').length));

/**
 * What `(x * by + more) >> places` divides `x` by, if it does so for every x up to `most`, or null. With x = q · d + r, the product is q
 * times a power of two, and beside it a rest that must neither fall below zero nor reach that power. The rest is smallest and largest at
 * the ends of q and r, so a few comparisons are enough.
 */
export function dividesBy(by: bigint, more: bigint, places: bigint, most: bigint): bigint | null {
  const whole = 1n << places;
  if (by <= 0n || most * by + more >= 1n << 64n) return null;
  const fits = (d: bigint) => {
    const [over, last] = [by * d - whole, most / d];
    const least = (over < 0n ? last * over : 0n) + more;
    const fullRound = last ? (over > 0n ? (last - 1n) * over : 0n) + (d - 1n) * by + more : 0n;
    return least >= 0n && fullRound < whole && last * over + (most % d) * by + more < whole;
  };
  // If it divides by anything, then by a number close to this one. A large divisor can be off by two.
  const about = whole / by;
  return [about, about + 1n, about - 1n, about + 2n, about - 2n].find((d) => d > 1n && fits(d)) ?? null;
}

/**
 * The same for `(x * by) >> places` where x has 32 bits and a sign. Rounded down that is the quotient, and one less below zero. There the
 * product is a little too far down, and by less than one step if this holds.
 */
export function dividesSigned(by: bigint, places: bigint): bigint | null {
  const whole = 1n << places;
  if (by <= 1n || by >= 1n << 32n || places < 32n) return null;
  const d = (whole + by - 1n) / by;
  const over = by * d - whole;
  // A divisor above all numbers of 32 bits would itself be read as another number.
  return d > 1n && d < 1n << 31n && over > 0n && over <= 1n << (places - 31n) ? d : null;
}

/** What an operation makes of numbers. Those in `and`, `or` and `xor` may be any number of them. */
const workOut = (op: Operation, width: number, values: readonly bigint[], from: number): bigint =>
  (op === 'and' || op === 'or' || op === 'xor' ? values.reduce((x, y) => operate(op, width, [x, y])) : operate(op, width, values, from));

export function createTerms() {
  const entries: Entry[] = [];
  const known = new Map<string, Term>();
  const enter = (key: string, entry: () => Entry): Term => {
    let at = known.get(key);
    if (at === undefined) known.set(key, (at = entries.push(entry()) - 1));
    return at;
  };
  const number = (value: bigint, width: number): Term => enter(`${width}#${value}`, () => {
    // Cut off in silence, it would be another number, and everything that is said about it would be wrong.
    if (value < 0n || value >> BigInt(width)) throw new Error(`${value} is no number of ${width} bits.`);
    return { kind: 'number', width, value };
  });
  const variable = (width: number): Term => entries.push({ kind: 'variable', width }) - 1;
  const plain = (op: Kept, width: number, args: readonly Term[]): Term => enter(`${width}${op}(${args})`, () => ({ kind: 'apply', width, op, args }));
  const widthOf = (term: Term) => entries[term].width;
  const numberIn = (term: Term): bigint | null => {
    const entry = entries[term];
    return entry.kind === 'number' ? entry.value : null;
  };
  const applied = (term: Term, op: Kept): readonly Term[] | null => {
    const entry = entries[term];
    return entry.kind === 'apply' && entry.op === op ? entry.args : null;
  };

  // Sums

  const partsOf = (term: Term): readonly Monomial[] => {
    const entry = entries[term];
    if (entry.kind === 'sum') return entry.parts;
    if (entry.kind === 'number') return entry.value ? [{ factors: [], times: entry.value }] : [];
    return [{ factors: [term], times: 1n }];
  };
  function sum(parts: readonly Monomial[], width: number): Term {
    const byProduct = new Map<string, Monomial>();
    for (const { factors, times } of parts) {
      const key = factors.join();
      byProduct.set(key, { factors, times: BigInt.asUintN(width, (byProduct.get(key)?.times ?? 0n) + times) });
    }
    const left = [...byProduct].filter(([, { times }]) => times).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, part]) => part);
    if (!left.length) return number(0n, width);
    if (left.length === 1 && !left[0].factors.length) return number(left[0].times, width);
    if (left.length === 1 && left[0].times === 1n && left[0].factors.length === 1) return left[0].factors[0];
    return enter(`${width}+${left.map(({ factors, times }) => `${times}*${factors}`).join('+')}`, () => ({ kind: 'sum', width, parts: left }));
  }
  const scaled = (term: Term, by: bigint) => partsOf(term).map(({ factors, times }) => ({ factors, times: times * by }));
  const plus = (a: Term, b: Term, by = 1n): Term => sum([...partsOf(a), ...scaled(b, by)], widthOf(a));
  function product(a: Term, b: Term): Term {
    const [one, other] = [partsOf(a), partsOf(b)];
    const isShort = one.length * other.length <= LONGEST && Math.max(0, ...one.map(({ factors }) => factors.length)) + Math.max(0, ...other.map(({ factors }) => factors.length)) <= HIGHEST;
    if (!isShort) return plain('mul', widthOf(a), [a, b].sort((x, y) => x - y));
    return sum(one.flatMap((x) => other.map((y) => ({ factors: [...x.factors, ...y.factors].sort((p, q) => p - q), times: x.times * y.times }))), widthOf(a));
  }

  /** The largest number that a term can be, as far as that is easy to see. */
  function mostOf(term: Term): bigint {
    const entry = entries[term];
    const all = (1n << BigInt(entry.width)) - 1n;
    if (entry.kind === 'number') return entry.value;
    if (entry.kind !== 'apply') return all;
    const [a, b] = entry.args;
    if (entry.op === 'wide') return mostOf(a);
    if (entry.op === 'and') return entry.args.map(mostOf).reduce((x, y) => (x < y ? x : y));
    if (entry.op === 'shr' && numberIn(b) !== null) return mostOf(a) >> numberIn(b)!;
    if (entry.op === 'div' && numberIn(b)) return mostOf(a) / numberIn(b)!;
    return all;
  }

  // Everything else

  /** `and`, `or` and `xor` of any number of terms: in order, each once, and what is known of them in one number. */
  function gathered(op: 'and' | 'or' | 'xor', width: number, args: readonly Term[]): Term {
    const all = (1n << BigInt(width)) - 1n;
    const neutral = op === 'and' ? all : 0n;
    let fixed = neutral;
    const left = new Set<Term>();
    for (const each of args.flatMap((one) => applied(one, op) ?? [one])) {
      // Whether one side is turned round decides the same as whether the answer is.
      const inside = op === 'xor' ? applied(each, 'not') : null;
      if (inside) fixed ^= 1n;
      const arg = inside ? inside[0] : each;
      const value = numberIn(arg);
      if (value !== null) fixed = operate(op, width, [fixed, value]);
      else if (op === 'xor' && left.has(arg)) left.delete(arg);
      else left.add(arg);
    }
    if (op === 'and' && fixed === 0n) return number(0n, width);
    if (op === 'or' && fixed === all) return number(all, width);
    if (op !== 'xor') {
      for (const each of left) if (left.has(opposite(each))) return number(op === 'and' ? 0n : all, width);
    }
    // To turn every bit round is arithmetic, and is taken to the outside.
    if (op === 'xor' && fixed === all) return opposite(gathered(op, width, [...left]));
    if (fixed !== neutral) left.add(number(fixed, width));
    if (!left.size) return number(neutral, width);
    return left.size === 1 ? [...left][0] : plain(op, width, [...left].sort((a, b) => a - b));
  }
  /** With every bit turned round. */
  const opposite = (term: Term): Term => {
    if (widthOf(term) > 1) return sum([...scaled(term, -1n), { factors: [], times: -1n }], widthOf(term));
    const value = numberIn(term);
    return value !== null ? number(1n - value, 1) : applied(term, 'not')?.[0] ?? plain('not', 1, [term]);
  };

  function same(a: Term, b: Term): Term {
    if (widthOf(a) === 1) return opposite(gathered('xor', 1, [a, b]));
    const width = widthOf(a);
    const between = plus(a, b, -1n);
    const value = numberIn(between);
    if (value !== null) return number(value ? 0n : 1n, 1);
    // Times an odd number, nothing becomes zero that was not. So that a − b is zero and that b − a is are one statement, and x * 5 == 10
    // says what x is. Of all these ways the one is kept that is the least work.
    const odds = partsOf(between).filter(({ factors }) => factors.length).slice(0, 4).map(({ times }) => times / (times & -times));
    const ways = [1n, ...odds.map(inverseOf)].flatMap((by) => [by, -by]).map((by) => sum(scaled(between, by), width));
    const work = (way: Term) => partsOf(way).reduce((all, { factors, times }) => all + (factors.length ? effortOf(times, width) : 0), 0);
    return plain('eq', 1, [ways.sort((x, y) => work(x) - work(y) || Number(partsOf(x)[0].times - partsOf(y)[0].times))[0], number(0n, width)]);
  }

  function choose(condition: Term, yes: Term, no: Term): Term {
    const value = numberIn(condition);
    if (value !== null) return value ? yes : no;
    const turned = applied(condition, 'not');
    if (turned) return choose(turned[0], no, yes);
    // Within a side it is known how the decision came out.
    const a = applied(yes, 'choose')?.[0] === condition ? applied(yes, 'choose')![1] : yes;
    const b = applied(no, 'choose')?.[0] === condition ? applied(no, 'choose')![2] : no;
    if (a === b) return a;
    if (widthOf(a) > 1) return plain('choose', widthOf(a), [condition, a, b]);
    const [forYes, forNo] = [numberIn(a), numberIn(b)];
    if (forYes !== null) return forYes ? gathered('or', 1, [condition, b]) : gathered('and', 1, [opposite(condition), b]);
    if (forNo !== null) return forNo ? gathered('or', 1, [opposite(condition), a]) : gathered('and', 1, [condition, a]);
    return plain('choose', 1, [condition, a, b]);
  }

  function shiftedDown(a: Term, by: bigint, width: number): Term {
    if (!by) return a;
    const inner = applied(a, 'shr');
    if (inner && numberIn(inner[1]) !== null) {
      const places = numberIn(inner[1])! + by;
      return places < BigInt(width) ? shiftedDown(inner[0], places, width) : number(0n, width);
    }
    // A product whose lower part is thrown away may be a division.
    const parts = partsOf(a);
    const main = parts.find(({ factors }) => factors.length === 1);
    const rest = parts.filter((part) => part !== main);
    if (width === 64 && main && main.times > 1n && rest.every(({ factors }) => !factors.length)) {
      const [x] = main.factors;
      const d = dividesBy(main.times, rest[0]?.times ?? 0n, by, mostOf(x));
      if (d !== null) return divided(x, number(d, width));
    }
    return plain('shr', width, [a, number(by, width)]);
  }

  function signedDown(a: Term, by: bigint, width: number): Term {
    if (!by) return a;
    const top = BigInt(width - 1);
    // All bits are the sign: minus one or nothing.
    if (by === top) return sum(scaled(shiftedDown(a, top, width), -1n), width);
    const [main, ...rest] = partsOf(a);
    const x = main.factors.length === 1 && !rest.length ? applied(main.factors[0], 'swide') : null;
    const d = x && width === 64 && widthOf(x[0]) === 32 ? dividesSigned(main.times, by) : null;
    if (d === null) return plain('sshr', width, [a, number(by, width)]);
    return [apply('sdiv', 32, [x![0], number(d, 32)]), signedDown(x![0], 31n, 32)].map((each) => apply('swide', width, [each])).reduce((one, other) => plus(one, other));
  }

  function divided(a: Term, b: Term): Term {
    const width = widthOf(a);
    const by = numberIn(b);
    if (by === null || !by) return plain('div', width, [a, b]);
    // To divide twice is to divide by both at once.
    const [before, shifted] = [applied(a, 'div'), applied(a, 'shr')];
    const first = before ? numberIn(before[1]) : shifted && numberIn(shifted[1]) !== null ? 1n << numberIn(shifted[1])! : null;
    if (first && first * by < 1n << BigInt(width)) return divided((before ?? shifted)![0], number(first * by, width));
    if (isPower(by)) return shiftedDown(a, BigInt(placeOf(by)), width);
    // The longer number has nothing in its upper half.
    const narrow = applied(a, 'wide');
    if (narrow && by < 1n << BigInt(widthOf(narrow[0]))) return apply('wide', width, [divided(narrow[0], number(by, widthOf(narrow[0])))]);
    return plain('div', width, [a, b]);
  }

  function apply(op: Operation, width: number, args: readonly Term[]): Term {
    const values = args.map(numberIn);
    if (values.every((value) => value !== null)) return number(workOut(op, width, values as bigint[], widthOf(args[0])), width);
    const [a, b, c] = args;
    switch (op) {
      case 'and':
      case 'or':
      case 'xor': return gathered(op, width, args);
      case 'not': return opposite(a);
      case 'add': return plus(a, b);
      case 'sub': return plus(a, b, -1n);
      case 'mul': return product(a, b);
      case 'shl': return values[1] === null ? plain(op, width, args) : product(a, number(1n << (values[1] % BigInt(width)), width));
      case 'shr': return values[1] === null ? plain(op, width, args) : divided(a, number(1n << (values[1] % BigInt(width)), width));
      case 'sshr': return values[1] === null ? plain(op, width, args) : signedDown(a, values[1] % BigInt(width), width);
      case 'div': return divided(a, b);
      case 'mod':
        // What is left is what the division leaves. Below a power of two that is a mask.
        return values[1] !== null && isPower(values[1]) ? gathered('and', width, [a, number(values[1] - 1n, width)]) : plus(a, product(b, divided(a, b)), -1n);
      case 'sdiv': {
        const by = values[1];
        if (by === null || !isPower(by) || by >> BigInt(width - 1)) return plain(op, width, args);
        if (by === 1n) return a;
        // Rounded towards zero, and not down: below zero almost a whole step is added before the shift.
        const places = BigInt(placeOf(by));
        const all = apply('sshr', width, [a, number(BigInt(width - 1), width)]);
        return apply('sshr', width, [plus(a, shiftedDown(all, BigInt(width) - places, width)), number(places, width)]);
      }
      case 'smod': return plus(a, product(b, apply('sdiv', width, [a, b])), -1n);
      case 'eq': return same(a, b);
      case 'less':
        if (a === b || values[1] === 0n) return number(0n, 1);
        if (values[1] === 1n) return same(a, number(0n, widthOf(a)));
        if (values[0] === 0n) return opposite(same(b, number(0n, widthOf(a))));
        return plain(op, 1, args);
      case 'sless': return a === b ? number(0n, 1) : plain(op, 1, args);
      case 'choose': return choose(a, b, c);
      case 'wide': return applied(a, 'wide') ? apply('wide', width, applied(a, 'wide')!) : plain(op, width, args);
      case 'low': return lowest(a, width);
      default: return plain(op, width, args);
    }
  }

  /** The lower bits of a sum depend on nothing but the lower bits of what is in it. */
  function lowest(a: Term, width: number): Term {
    const entry = entries[a];
    if (entry.kind === 'sum') {
      const parts = entry.parts.map(({ factors, times }) => factors.map((each) => lowest(each, width)).reduce(product, number(BigInt.asUintN(width, times), width)));
      return parts.reduce((x, y) => plus(x, y));
    }
    if (entry.kind === 'number') return number(BigInt.asUintN(width, entry.value), width);
    if (entry.kind === 'apply') {
      const { op, args } = entry;
      if ((op === 'wide' || op === 'swide') && widthOf(args[0]) === width) return args[0];
      if (op === 'and' || op === 'or' || op === 'xor') return gathered(op, width, args.map((each) => lowest(each, width)));
      if (op === 'choose') return choose(args[0], lowest(args[1], width), lowest(args[2], width));
    }
    return plain('low', width, [a]);
  }

  /** The terms that something is directly made of. */
  const needs = (term: Term): readonly Term[] => {
    const entry = entries[term];
    return entry.kind === 'apply' ? entry.args : entry.kind === 'sum' ? entry.parts.flatMap(({ factors }) => factors) : [];
  };

  function within(term: Term): Set<Term> {
    const seen = new Set([term]);
    for (const each of seen) for (const need of needs(each)) seen.add(need);
    return seen;
  }

  return {
    number,
    variable,
    apply,
    widthOf,
    numberIn,
    entry: (term: Term): Entry => entries[term],

    /** Everything that a term is made of and the term itself, each after what it is made of. */
    partsOf: (term: Term): Term[] => [...within(term)].sort((a, b) => a - b),
    variablesOf: (term: Term): Set<Term> => new Set([...within(term)].filter((each) => entries[each].kind === 'variable')),

    /** Something that puts terms in the place of variables. */
    createSwap(by: ReadonlyMap<Term, Term>): (term: Term) => Term {
      const done = new Map<Term, Term>(by);
      const swap = (term: Term): Term => {
        let found = done.get(term);
        if (found !== undefined) return found;
        const entry = entries[term];
        if (entry.kind === 'apply') found = apply(entry.op, entry.width, entry.args.map(swap));
        else if (entry.kind === 'sum') {
          found = entry.parts.map(({ factors, times }) => factors.map(swap).reduce(product, number(times, entry.width))).reduce((x, y) => plus(x, y));
        } else found = term;
        done.set(term, found);
        return found;
      };
      return swap;
    },

    /** Something that tells what terms come to if the variables are these numbers. */
    createReading(valueOf: (variable: Term) => bigint): (term: Term) => bigint {
      const done = new Map<Term, bigint>();
      const read = (term: Term): bigint => {
        let found = done.get(term);
        if (found !== undefined) return found;
        const entry = entries[term];
        if (entry.kind === 'number') found = entry.value;
        else if (entry.kind === 'variable') found = valueOf(term);
        else if (entry.kind === 'apply') found = workOut(entry.op, entry.width, entry.args.map(read), entries[entry.args[0]].width);
        else found = BigInt.asUintN(entry.width, entry.parts.reduce((total, { factors, times }) => total + factors.reduce((x, each) => x * read(each), times), 0n));
        done.set(term, found);
        return found;
      };
      return read;
    },
  };
}
