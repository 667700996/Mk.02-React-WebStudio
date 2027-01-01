/**
 * # What is the same by algebra
 *
 * That `sin(x)² + cos(x)² = 1` holds everywhere is nothing that bounds can show. However narrow they are, the left side stays a little
 * below one and a little above it. So a term is brought into a form in which equal things look equal, and if a number is all that
 * remains, that number is its value.
 *
 * The form is one sum over another. Each summand is a number times powers of what cannot be taken further apart, such as x, π or |x|.
 * Sine and cosine are sums of powers of e with imaginary exponents, and with that every rule about angles is the one rule that exponents
 * add up. The numbers are complex fractions, so nothing is rounded.
 *
 * A form that comes out as a number proves something, and any other says nothing at all. Whatever would grow too long is given up.
 */

import { rootBelow } from '../numbers/fixed.ts';
import { fraction, isWithin, minus, ONE, over, plus, times, ZERO, type Fraction } from '../numbers/fraction.ts';
import type { Term } from './terms.ts';

/** A number with its real and its imaginary part. */
type Complex = readonly [Fraction, Fraction];
/** What is not taken further apart, by name, and its exponents. */
type Powers = ReadonlyMap<string, Complex>;
type Summand = { powers: Powers; factor: Complex };
type Sum = ReadonlyMap<string, Summand>;
type Ratio = { up: Sum; under: Sum };

const [NONE, UNIT, TURN]: Complex[] = [[ZERO, ZERO], [ONE, ZERO], [ZERO, ONE]];
const HALF = fraction(1n, 2n);
/** Summands that a product may have before it is given up. */
const LONGEST = 2000;
const HIGHEST = 60;
/** Products of two summands that are made for one term. */
const MOST = 60_000;
class TooLong extends Error {}

const isNone = ([re, im]: Complex) => !re.over && !im.over;
const added = (a: Complex, b: Complex): Complex => [plus(a[0], b[0]), plus(a[1], b[1])];
const multiplied = (a: Complex, b: Complex): Complex => [minus(times(a[0], b[0]), times(a[1], b[1])), plus(times(a[0], b[1]), times(a[1], b[0]))];
const scaled = (a: Complex, by: Fraction): Complex => [times(a[0], by), times(a[1], by)];
const divided = (a: Complex, b: Complex): Complex => scaled(multiplied(a, [b[0], minus(ZERO, b[1])]), over(ONE, plus(times(b[0], b[0]), times(b[1], b[1]))));
const floorOf = ({ over: up, under }: Fraction) => up / under - (up < 0n && up % under ? 1n : 0n);
const isWhole = ([re, im]: Complex) => re.under === 1n && !im.over;

const spell = ([re, im]: Complex) => `${re.over}/${re.under},${im.over}/${im.under}`;
const nameOf = (powers: Powers) => [...powers].map(([name, exponent]) => `${name}^${spell(exponent)}`).sort().join('·');
const nameOfSum = (sum: Sum) => [...sum].map(([name, { factor }]) => `${spell(factor)} ${name}`).sort().join(' + ');
const isUnit = (sum: Sum) => sum.size === 1 && sum.has('');

const single = (powers: Powers, factor: Complex = UNIT): Sum => (isNone(factor) ? new Map() : new Map([[nameOf(powers), { powers, factor }]]));
const constant = (value: Fraction): Sum => single(new Map(), [value, ZERO]);
const [nothing, unit] = [constant(ZERO), constant(ONE)];
/** The summand whose name comes first. It decides about signs, and any other would do as well. */
const leading = (sum: Sum) => sum.get([...sum.keys()].reduce((a, b) => (a < b ? a : b)))!;

/** Adds so many times another sum to one that is still being made. */
function gather(sum: Map<string, Summand>, other: Sum, by: Complex = UNIT) {
  for (const [name, { powers, factor }] of other) {
    const total = added(sum.get(name)?.factor ?? NONE, multiplied(factor, by));
    if (isNone(total)) sum.delete(name);
    else sum.set(name, { powers, factor: total });
  }
  return sum;
}
const joined = (a: Sum, b: Sum, by?: Complex): Sum => gather(new Map(a), b, by);
const grown = (sum: Sum, by: Complex) => joined(nothing, sum, by);

/** Primes that make up a whole number. What is left after the small ones stays in one piece. */
function factorsOf(n: bigint): bigint[] {
  const factors: bigint[] = [];
  for (let by = 2n; by < 1000n && n > 1n; by++) for (; n % by === 0n; n /= by) factors.push(by);
  return n > 1n ? [...factors, n] : factors;
}

/** The number that a term is wherever it has a value, or null if algebra does not show one. */
export function constantOf(term: Term): Fraction | null {
  let made = 0;
  /** What a power of a name comes to: the square of a square root is what stands under it. */
  const known = new Map<string, { power: bigint; is: Sum }>();
  const insides = new Map<string, Sum>();
  /** Names of which a logarithm is taken. Where the whole has a value, those are above zero. */
  const positive = new Set<string>();
  /** The same for sums that begin with a factor of one, and whether they are above zero or below it. */
  const signs = new Map<string, Fraction>();
  let forms = new Map<Term, Ratio>();

  /** Powers in the shortest form. Every half turn around π is a change of sign, and every quarter one a factor of i. */
  function reduced(powers: Map<string, Complex>, factor: Complex): Sum {
    const around = powers.get('e(pi^1/1,0/1)');
    if (around) {
      const quarters = floorOf(times(around[1], fraction(2n)));
      for (let i = 0n; i < ((quarters % 4n) + 4n) % 4n; i++) factor = multiplied(factor, TURN);
      powers.set('e(pi^1/1,0/1)', [around[0], minus(around[1], fraction(quarters, 2n))]);
    }
    let rest: Sum = unit;
    for (const [name, exponent] of powers) {
      const rule = known.get(name);
      if (rule && isWhole(exponent) && exponent[0].over >= rule.power) {
        rest = product(rest, raised(rule.is, exponent[0].over / rule.power));
        powers.set(name, [fraction(exponent[0].over % rule.power), ZERO]);
      }
    }
    for (const [name, exponent] of powers) if (isNone(exponent)) powers.delete(name);
    const short = single(powers, factor);
    return rest === unit ? short : product(short, rest);
  }
  function product(a: Sum, b: Sum): Sum {
    if (isUnit(a)) return grown(b, a.get('')!.factor);
    if (isUnit(b)) return grown(a, b.get('')!.factor);
    if (a.size * b.size > LONGEST || (made += a.size * b.size) > MOST) throw new TooLong();
    const sum = new Map<string, Summand>();
    for (const one of a.values()) {
      for (const other of b.values()) {
        const powers = new Map(one.powers);
        for (const [name, exponent] of other.powers) powers.set(name, added(powers.get(name) ?? NONE, exponent));
        gather(sum, reduced(powers, multiplied(one.factor, other.factor)));
      }
    }
    return sum;
  }
  function raised(sum: Sum, n: bigint): Sum {
    if (n > HIGHEST && sum.size > 1) throw new TooLong();
    if (sum.size === 1 && !leading(sum).factor.every((part) => isWithin(part, n))) throw new TooLong();
    if (n < 2n) return n ? sum : unit;
    const half = raised(sum, n / 2n);
    return n % 2n ? product(product(half, half), sum) : product(half, half);
  }

  const whole = (up: Sum): Ratio => ({ up, under: unit });
  const times2 = (a: Ratio, b: Ratio): Ratio => ({ up: product(a.up, b.up), under: product(a.under, b.under) });
  const plus2 = (a: Ratio, b: Ratio, by: Complex = UNIT): Ratio =>
    nameOfSum(a.under) === nameOfSum(b.under) ? { up: joined(a.up, b.up, by), under: a.under } : { up: joined(product(a.up, b.under), product(b.up, a.under), by), under: product(a.under, b.under) };
  function inverse({ up, under }: Ratio): Ratio {
    // Below a line where nothing but zero stands, the term has a value nowhere.
    if (!up.size) throw new TooLong();
    return { up: under, under: up };
  }
  /** With one as the first factor below the line, and as many of the powers as can be above it. */
  function tidy({ up, under }: Ratio): Ratio {
    const { factor, powers } = leading(under);
    const by = divided(UNIT, factor);
    if (under.size > 1 || [...powers.keys()].some((name) => !name.startsWith('e('))) return { up: grown(up, by), under: grown(under, by) };
    return whole(product(up, single(new Map([...powers].map(([name, exponent]) => [name, scaled(exponent, fraction(-1n))])), by)));
  }
  /** One name for something that is not taken further apart. */
  function named(kind: string, { up, under }: Ratio): string {
    const name = `${kind}(${nameOfSum(up)}${isUnit(under) ? '' : ` / ${nameOfSum(under)}`})`;
    if (isUnit(under)) insides.set(name, up);
    return name;
  }
  const alone = (name: string, exponent: Complex = UNIT) => single(new Map([[name, exponent]]));

  /** e to the power of so many times a form. */
  function exponential(form: Ratio, by: Complex): Ratio {
    if (!form.up.size) return whole(unit);
    if (!isUnit(form.under)) {
      const { factor } = leading(form.up);
      return whole(alone(named('e', { up: grown(form.up, divided(UNIT, factor)), under: form.under }), multiplied(factor, by)));
    }
    let [up, under]: Sum[] = [unit, unit];
    for (const [name, { powers, factor }] of form.up) {
      const exponent = multiplied(factor, by);
      const [only] = powers.keys();
      const logarithm = powers.size === 1 && name === `${only}^${spell(UNIT)}` && isWhole(exponent) ? insides.get(only) : undefined;
      if (logarithm && only.startsWith('log(')) {
        const n = exponent[0].over;
        const base = n % 2n ? absolute(logarithm) : logarithm;
        if (n > 0n) up = product(up, raised(base, n));
        else under = product(under, raised(base, -n));
      } else {
        insides.set(`e(${name})`, single(powers));
        up = product(up, reduced(new Map([[`e(${name})`, exponent]]), UNIT));
      }
    }
    return { up, under };
  }
  /** Factors that are multiplied go through a bar, a root or a logarithm one by one. All of them are real, and those of e above zero. */
  const isPlain = (sum: Sum) => sum.size === 1 && [...leading(sum).powers].every(([name, exponent]) => isWhole(exponent) || (name.startsWith('e(') && !exponent[1].over));
  function absolute(sum: Sum): Sum {
    if (!sum.size) return sum;
    const { factor, powers } = leading(sum);
    const size = constant(factor[0].over < 0n ? minus(ZERO, factor[0]) : factor[0]);
    if (factor[1].over) throw new TooLong();
    const bar = (of: Sum): Sum => {
      const name = `abs(${nameOfSum(of)})`;
      known.set(name, { power: 2n, is: product(of, of) });
      insides.set(name, of);
      return alone(name);
    };
    if (!isPlain(sum)) {
      const even = grown(sum, divided(UNIT, factor));
      const sign = signs.get(nameOfSum(even));
      return product(size, sign ? grown(even, [sign, ZERO]) : bar(even));
    }
    return [...powers].reduce((all, [name, exponent]) => {
      if (name.startsWith('e(')) return product(all, alone(name, exponent));
      const isEven = exponent[0].over % 2n === 0n || positive.has(name) || name.startsWith('abs(');
      return product(all, raised(isEven ? alone(name) : bar(alone(name)), exponent[0].over));
    }, size);
  }
  /** The root of a single product of powers, if it has one that is such a product too. */
  function rooted(sum: Sum, n: bigint): Sum | null {
    if (!isPlain(sum)) return null;
    const { factor: [{ over: up, under }], powers } = leading(sum);
    const parts = [up < 0n ? -up : up, under].map((part) => [part, rootBelow(part, Number(n))] as const);
    if ((up < 0n && n % 2n === 0n) || parts.some(([part, root]) => root ** n !== part) || [...powers].some(([name, [exponent]]) => !name.startsWith('e(') && exponent.over % n)) return null;
    const root = single(new Map([...powers].map(([name, [exponent]]) => [name, [times(exponent, fraction(1n, n)), ZERO]])), [fraction(up < 0n ? -parts[0][1] : parts[0][1], parts[1][1]), ZERO]);
    return n % 2n ? root : absolute(root);
  }
  /** The logarithm of how far something is from zero, which is that of the thing itself wherever it has one. */
  function logarithm(sum: Sum): Sum {
    if (!sum.size) throw new TooLong();
    const { factor, powers } = leading(sum);
    if (factor[1].over) throw new TooLong();
    const size = factor[0].over < 0n ? minus(ZERO, factor[0]) : factor[0];
    const ofNumber = new Map<string, Summand>();
    for (const [part, sign] of [[size.over, 1n], [size.under, -1n]]) for (const factor of factorsOf(part)) gather(ofNumber, alone(named('log', whole(constant(fraction(factor))))), [fraction(sign), ZERO]);
    if (!isPlain(sum)) return joined(ofNumber, alone(named('log', whole(grown(sum, divided(UNIT, factor))))));
    return [...powers].reduce((all, [name, exponent]) => {
      if (name.startsWith('e(')) {
        // With something below its line, an exponent is no single sum.
        if (!insides.has(name)) throw new TooLong();
        return joined(all, insides.get(name)!, exponent);
      }
      return joined(all, alone(named('log', whole(name.startsWith('abs(') ? insides.get(name)! : alone(name)))), exponent);
    }, ofNumber as Sum);
  }

  function form(of: Term): Ratio {
    let found = forms.get(of);
    if (!found) forms.set(of, (found = tidy(formed(of))));
    return found;
  }
  function formed({ step, a: first, b: second, value }: Term): Ratio {
    const a = first ? form(first) : whole(nothing);
    const b = () => form(second!);
    switch (step) {
      case 'number': return whole(constant(value!));
      case 'x': case 'y': case 'pi': return whole(alone(step));
      case 'add': return plus2(a, b());
      case 'subtract': return plus2(a, b(), [fraction(-1n), ZERO]);
      case 'multiply': return times2(a, b());
      case 'divide': return times2(a, inverse(b()));
      case 'power': {
        const n = value!.over;
        const { up, under } = n < 0n ? inverse(a) : a;
        return { up: raised(up, n < 0n ? -n : n), under: raised(under, n < 0n ? -n : n) };
      }
      case 'root': {
        const plain = isUnit(a.under) && rooted(a.up, value!.over);
        if (plain) return whole(plain);
        const name = named(`root${value!.over}`, a);
        if (isUnit(a.under)) known.set(name, { power: value!.over, is: a.up });
        return whole(alone(name));
      }
      case 'exp': return exponential(a, UNIT);
      case 'sin': case 'cos': {
        const [there, back] = [exponential(a, TURN), exponential(a, [ZERO, fraction(-1n)])];
        return times2(plus2(there, back, [fraction(step === 'sin' ? -1n : 1n), ZERO]), whole(single(new Map(), step === 'sin' ? [ZERO, minus(ZERO, HALF)] : [HALF, ZERO])));
      }
      case 'log': return whole(joined(logarithm(a.up), logarithm(a.under), [fraction(-1n), ZERO]));
      case 'abs': return { up: absolute(a.up), under: absolute(a.under) };
      // Half the sum, and half the difference for or against it.
      case 'min': case 'max': {
        const apart = plus2(a, b(), [fraction(-1n), ZERO]);
        const both = plus2(plus2(a, b()), { up: absolute(apart.up), under: absolute(apart.under) }, [fraction(step === 'min' ? -1n : 1n), ZERO]);
        return times2(both, whole(constant(HALF)));
      }
      case 'floor': {
        const steps = isUnit(a.under) ? constant(fraction(floorOf(a.up.get('')?.factor[0] ?? ZERO))) : nothing;
        const rest = joined(a.up, steps, [fraction(-1n), ZERO]);
        return whole(rest.size ? joined(alone(named('floor', { up: rest, under: a.under })), steps) : steps);
      }
      // An arc and a sign change theirs together with what they are taken of.
      default: {
        const isBelow = !!a.up.size && leading(a.up).factor[0].over < 0n;
        const sign: Complex = [fraction(isBelow ? -1n : 1n), ZERO];
        return whole(a.up.size ? grown(alone(named(step, { up: grown(a.up, sign), under: a.under })), sign) : nothing);
      }
    }
  }

  try {
    const seen = new Set<Term>();
    const visit = (of: Term | null) => {
      if (!of || seen.has(of)) return;
      seen.add(of);
      visit(of.a);
      visit(of.b);
      if (of.step !== 'log') return;
      const { up, under } = form(of.a!);
      if (up.size > 1 && isUnit(under) && !leading(up).factor[1].over) {
        const { factor } = leading(up);
        signs.set(nameOfSum(grown(up, divided(UNIT, factor))), fraction(factor[0].over < 0n ? -1n : 1n));
      }
      const [only, ...others] = up.size === 1 && isUnit(under) ? leading(up).powers : [];
      if (only && !others.length && leading(up).factor[0].over > 0n && isWhole(only[1]) && only[1][0].over % 2n) positive.add(only[0]);
    };
    visit(term);
    // What was formed before all of these were known may be told more plainly now.
    forms = new Map();
    const { up, under } = form(term);
    if (!up.size) return ZERO;
    const [[name, { factor }]] = up;
    const below = under.get(name);
    if (!below) return null;
    const ratio = divided(factor, below.factor);
    return !ratio[1].over && !joined(up, under, scaled(ratio, fraction(-1n))).size ? ratio[0] : null;
  } catch (error) {
    if (error instanceof TooLong) return null;
    throw error;
  }
}
