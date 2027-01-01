/**
 * # From a formula to a condition
 *
 * Reads what people write on paper: `y = x² − 1`, `2xy < 3`, `0 < |x| < 1`, and several of them joined by `and` or `or`. Letters side by
 * side are multiplied. A name such as `sin` wants its brackets, because nobody can say how far `sin 2x` was meant to reach.
 *
 * Every comparison becomes a question about one term: is the left side less the right side below, at or above zero? Where a term has no
 * value, no comparison with it is true. If algebra shows that this difference is a number, whatever x and y are, that number is asked
 * about.
 */

import { fraction, readDecimal, readSuperscript, type Fraction } from '../numbers/fraction.ts';
import { constantOf } from './algebra.ts';
import { squareIn } from './squares.ts';
import { createTerms, isNumber, type Step, type Term, type Terms } from './terms.ts';

/** What is wrong with a formula, and from where to where. */
export class FormulaError extends Error {
  at: number;
  end: number;
  constructor(message: string, at: number, end: number) {
    super(message);
    [this.at, this.end] = [at, end];
  }
}

/** Which signs a term may have for a comparison to hold, as bits. */
export const BELOW = 1;
export const AT = 2;
export const ABOVE = 4;

export type Condition =
  | { kind: 'term'; term: Term; /** The signs that are wanted. */ signs: number; /** What the left side is more than the right, if algebra tells. */ apart?: Fraction }
  | { kind: 'and' | 'or'; parts: Condition[] };

type Token = { text: string; kind: 'number' | 'name' | 'sign' | 'end'; at: number; end: number };

const SIGNS: Record<string, number> = { '=': AT, '<': BELOW, '>': ABOVE, '≤': BELOW | AT, '≥': AT | ABOVE, '≠': BELOW | ABOVE };
const SAME: Record<string, string> = { '<=': '≤', '>=': '≥', '!=': '≠', '==': '=', '−': '-', '·': '*', '×': '*', '÷': '/', '**': '^', '&': 'and', '&&': 'and' };
/** A longer exponent would only fill the memory. */
const HIGHEST = 1000;
const DEEPEST = 200;

const FUNCTIONS: Record<string, (terms: Terms, a: Term, b: Term) => Term> = {
  ...Object.fromEntries((['exp', 'sin', 'cos', 'atan', 'abs', 'floor', 'sign'] as Step[]).map((step) => [step, (terms: Terms, a: Term) => terms.apply(step, a)])),
  ln: (terms, a) => terms.apply('log', a),
  log: (terms, a) => logarithm(terms, a, 10n),
  log10: (terms, a) => logarithm(terms, a, 10n),
  log2: (terms, a) => logarithm(terms, a, 2n),
  sqrt: (terms, a) => terms.root(a, 2),
  cbrt: (terms, a) => terms.root(a, 3),
  tan: (terms, a) => terms.divide(terms.apply('sin', a), terms.apply('cos', a)),
  // By half the angle, which has a value at both ends as well.
  asin: (terms, a) => terms.multiply(terms.number(fraction(2n)), terms.apply('atan', terms.divide(a, terms.add(terms.one, terms.root(terms.subtract(terms.one, terms.power(a, 2)), 2))))),
  acos: (terms, a) => terms.subtract(terms.multiply(terms.number(fraction(1n, 2n)), terms.pi), FUNCTIONS.asin(terms, a, a)),
  sinh: (terms, a) => half(terms, terms.subtract(terms.apply('exp', a), terms.apply('exp', minus(terms, a)))),
  cosh: (terms, a) => half(terms, terms.add(terms.apply('exp', a), terms.apply('exp', minus(terms, a)))),
  // With one power of e alone, its ends are as close as those of what it is taken of.
  tanh: (terms, a) => terms.subtract(terms.one, terms.divide(terms.number(fraction(2n)), terms.add(terms.one, terms.apply('exp', terms.multiply(terms.number(fraction(2n)), a))))),
  ceil: (terms, a) => minus(terms, terms.apply('floor', minus(terms, a))),
  mod: (terms, a, b) => terms.subtract(a, terms.multiply(b, terms.apply('floor', terms.divide(a, b)))),
  min: (terms, a, b) => terms.apply('min', a, b),
  max: (terms, a, b) => terms.apply('max', a, b),
};
const ALIASES: Record<string, string> = { arcsin: 'asin', arccos: 'acos', arctan: 'atan', sgn: 'sign' };
/** sin⁻¹ is no power of the sine but what undoes it. */
const UNDONE: Record<string, string> = { sin: 'asin', cos: 'acos', tan: 'atan' };
const TWO = new Set(['mod', 'min', 'max']);
const NAMED = new Set(['exp', 'sin', 'cos', 'atan', 'abs', 'floor', 'sign', 'ln', 'sqrt', 'cbrt', 'min', 'max']);
const logarithm = (terms: Terms, a: Term, base: bigint) => terms.divide(terms.apply('log', a), terms.apply('log', terms.number(fraction(base))));
const half = (terms: Terms, a: Term) => terms.multiply(terms.number(fraction(1n, 2n)), a);
const minus = (terms: Terms, a: Term) => terms.subtract(terms.zero, a);

const LETTERS = ['x', 'y', 'r', 'e', 'pi', 'π'];
/** The longest first, so that `exp` is not e times x times p. */
const NAMES = [...Object.keys(FUNCTIONS), ...Object.keys(ALIASES), ...LETTERS, 'and', 'or'].sort((a, b) => b.length - a.length);

function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  const put = (kind: Token['kind'], length: number, as = text.slice(at, at + length)) => {
    tokens.push({ text: as, kind, at, end: at + length });
    at += length;
  };
  while (at < text.length) {
    const rest = text.slice(at);
    const space = /^\s+/.exec(rest);
    const digits = /^(\d+\.?\d*|\.\d+)/.exec(rest);
    const name = NAMES.find((one) => rest.toLowerCase().startsWith(one));
    const high = /^⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/.exec(rest);
    const sign = /^(<=|>=|!=|==|\*\*|&&|[-+*/^()|,=<>≤≥≠−·×÷√&])/.exec(rest);
    const twofold = /^[\d.]*\de[+-]?\d/i.exec(rest);
    if (twofold) {
      const [front, back] = twofold[0].toLowerCase().split('e');
      throw new FormulaError(`“${twofold[0]}” can be read in two ways. Write ${front}·10^${back.replace('+', '')}, or ${front}·e${/^[+-]/.test(back) ? ` ${back[0]} ${back.slice(1)}` : `·${back}`}.`, at, at + twofold[0].length);
    }
    const twoPoints = /^(\d*\.\d*){2,}/.exec(rest);
    if (twoPoints) throw new FormulaError(`“${twoPoints[0]}” has more than one point.`, at, at + twoPoints[0].length);
    // “xor” is not “x or”, whatever the letters say.
    const before = tokens.at(-1);
    if ((name === 'and' || name === 'or') && before?.kind === 'name' && before.end === at) {
      throw new FormulaError(`“${text.slice(before.at, at)}${name}” means nothing here. If it was to be “${name}”, put a space before it.`, before.at, at + name.length);
    }
    if (space) at += space[0].length;
    else if (digits) put('number', digits[0].length);
    else if (name) put('name', name.length, ALIASES[name] ?? name);
    else if (high) {
      const isBelow = high[0].startsWith('⁻');
      for (const text of isBelow ? ['^', '-'] : ['^']) tokens.push({ text, kind: 'sign', at, end: at });
      put('number', high[0].length, [...high[0].slice(isBelow ? 1 : 0)].map(readSuperscript).join(''));
    } else if (sign) {
      const same = SAME[sign[0]] ?? sign[0];
      put(same === 'and' ? 'name' : 'sign', sign[0].length, same);
    } else {
      const strange = [...rest][0];
      throw new FormulaError(`“${strange}” means nothing here. There are x, y, r, e, π, and functions such as sin(x).`, at, at + strange.length);
    }
  }
  return [...tokens, { text: '', kind: 'end', at: text.length, end: text.length }];
}

/** Reads a formula and takes apart what can be. Or reads it as it is written, and leaves it so. */
export function parse(text: string, isPlain = false): { condition: Condition; terms: Terms; /** What a reader should know of how it is read. */ remarks: string[] } {
  const tokens = tokensOf(text);
  const terms = createTerms(isPlain);
  const remarks = new Set<string>();
  let next = 0;
  let depth = 0;
  /** How many bars are open: inside them another one closes. */
  let bars = 0;
  const peek = () => tokens[next];
  const is = (...signs: string[]) => peek().kind !== 'number' && signs.includes(peek().text);
  const take = (sign: string) => is(sign) && !!++next;
  const fail = (message: string, token = peek()): never => {
    throw new FormulaError(message, token.at, token.end);
  };
  const want = (sign: string) => {
    if (!take(sign)) fail(peek().kind === 'end' ? `A “${sign}” is missing at the end.` : `Here a “${sign}” should stand, not “${peek().text}”.`);
  };
  function deeper<T>(read: () => T): T {
    if (++depth > DEEPEST) fail('This is nested too deep.');
    const value = read();
    depth -= 1;
    return value;
  }

  const numberIn = (term: Term): Fraction | null => (isNumber(term) ? term.value : null);
  function raise(base: Term, exponent: Term, token: Token): Term {
    const n = numberIn(exponent);
    if (!n) {
      const fixed = numberIn(base);
      if (fixed && fixed.over <= 0n) fail('What is raised has to be above zero, if the exponent is no fixed number.', token);
      if (!fixed && base !== terms.apply('exp', terms.one)) remarks.add('Where the exponent is no fixed number, only what is above zero can be raised.');
      return terms.apply('exp', terms.multiply(exponent, terms.apply('log', base)));
    }
    if (n.under > BigInt(HIGHEST) || n.over > BigInt(HIGHEST) || -n.over > BigInt(HIGHEST)) fail(`An exponent goes up to ${HIGHEST} here.`, token);
    return terms.power(terms.root(base, Number(n.under)), Number(n.over));
  }

  function call(name: string, token = tokens[next - 1]): Term {
    // sin²(x) is the square of the sine.
    const isRaised = take('^');
    if (isRaised && take('-')) {
      const isOne = peek().text === '1' && !!++next;
      if (isOne && name in UNDONE) return call(UNDONE[name], token);
      fail(`Write a negative power behind the bracket: ${name}(x)^-2. Only sin⁻¹, cos⁻¹ and tan⁻¹ have a meaning of their own.`, token);
    }
    const raisedTo = isRaised ? [tokens[next], atom()] as const : null;
    // The bars of |x| are brackets enough.
    const isBar = is('|') && !bars && !TWO.has(name);
    if (!isBar && !take('(')) fail(`What ${name} is taken of has to stand in brackets: ${name}(x).`, token);
    const [a, b] = deeper(() => {
      const first = isBar ? atom() : sum();
      if (!TWO.has(name)) return [first, first];
      want(',');
      return [first, sum()];
    });
    if (!isBar) want(')');
    const value = FUNCTIONS[name](terms, a, b);
    // A root or a logarithm to the base e has a sign or a name of its own in print.
    if (value.a && !NAMED.has(name)) terms.called.set(value, TWO.has(name) ? [name, a, b] : [name, a]);
    return raisedTo ? raise(value, raisedTo[1], raisedTo[0]) : value;
  }

  function atom(): Term {
    const token = peek();
    if (token.kind === 'end') fail('Something is missing at the end.');
    next += 1;
    if (token.kind === 'number') return terms.number(readDecimal(token.text));
    switch (token.text) {
      case 'x': return terms.x;
      case 'y': return terms.y;
      case 'e': return terms.apply('exp', terms.one);
      case 'pi': case 'π': return terms.pi;
      case 'r': return terms.root(terms.add(terms.power(terms.x, 2), terms.power(terms.y, 2)), 2);
      case '√': return terms.root(deeper(atom), 2);
      case '(': {
        const outer = bars;
        bars = 0;
        const inner = deeper(sum);
        want(')');
        bars = outer;
        return inner;
      }
      case '|': {
        bars += 1;
        const inner = deeper(sum);
        want('|');
        bars -= 1;
        return terms.apply('abs', inner);
      }
    }
    if (token.text in FUNCTIONS) return call(token.text);
    return fail(`Before “${token.text}” something is missing.`, token);
  }
  function powered(): Term {
    const base = atom();
    const token = peek();
    return take('^') ? raise(base, deeper(signed), token) : base;
  }
  function signed(): Term {
    if (take('-')) return minus(terms, deeper(signed));
    return take('+') ? deeper(signed) : powered();
  }
  /** Whether what comes next is multiplied without a sign: `2x`, `x(y + 1)`. */
  const follows = () => peek().kind === 'number' || is('(', '√') || (is('|') && !bars) || (peek().kind === 'name' && !is('and', 'or'));
  function product(): Term {
    let left = signed();
    for (;;) {
      if (take('*')) left = terms.multiply(left, signed());
      else if (take('/')) left = terms.divide(left, signed());
      else if (follows()) left = terms.multiply(left, powered());
      else return left;
    }
  }
  function sum(): Term {
    let left = product();
    for (;;) {
      if (take('+')) left = terms.add(left, product());
      else if (take('-')) left = terms.subtract(left, product());
      else return left;
    }
  }

  function comparison(): Condition {
    // A bracket may hold a condition or a number. What follows it tells, so the first is tried and taken back.
    let first: FormulaError | null = null;
    if (is('(')) {
      const before = [next, depth, bars];
      next += 1;
      try {
        const inner = deeper(either);
        want(')');
        if (peek().kind === 'end' || is('and', 'or', ')')) return inner;
      } catch (error) {
        if (!(error instanceof FormulaError)) throw error;
        first = error;
      }
      [next, depth, bars] = before;
    }
    let left: Term;
    try {
      left = sum();
      if (!(peek().text in SIGNS)) fail(peek().kind === 'end' ? 'What should it be compared with? Write, for example, “= 0” behind it.' : `Here a “=” or “<” should stand, not “${peek().text}”.`);
    } catch (error) {
      // Of two ways to misread it, the one that got further says more.
      throw first && error instanceof FormulaError && first.at > error.at ? first : error;
    }
    const parts: Condition[] = [];
    while (peek().text in SIGNS) {
      const signs = SIGNS[peek().text];
      next += 1;
      const right = sum();
      parts.push(compared(terms.subtract(left, right), signs));
      left = right;
    }
    return parts.length === 1 ? parts[0] : { kind: 'and', parts };
  }
  const joined = (kind: 'and' | 'or', read: () => Condition) => (): Condition => {
    const parts = [read()];
    while (take(kind)) parts.push(read());
    return parts.length === 1 ? parts[0] : { kind, parts };
  };
  const both = joined('and', comparison);
  const either = joined('or', both);

  if (peek().kind === 'end') fail('Write an equation in x and y, such as x² + y² = 1.');
  const condition = either();
  if (peek().kind !== 'end') fail(`Nothing was left open that this “${peek().text}” could close.`);
  return { condition, terms, remarks: [...remarks] };

  function compared(term: Term, signs: number): Condition {
    if (isPlain) return { kind: 'term', term, signs };
    const apart = constantOf(term);
    if (!apart) return about(term, signs);
    const known = terms.number(apart);
    // Where a side has no value there is none to compare, and that has to stay as it is.
    return { kind: 'term', term: term.total ? known : terms.add(known, terms.multiply(terms.zero, term)), signs, apart };
  }

  /**
   * A term that only touches zero never changes its sign, and then no sign gives the place away. So what can be seen to be a square, a
   * multiple or a product is taken apart: it is zero where one of its factors is. A quotient is zero where only what stands above the
   * line is, and a power of e nowhere: none of no conditions holds.
   */
  function about(term: Term, signs: number): Condition {
    const { step, a, b, value } = term;
    if (signs === AT && a) {
      if (step === 'subtract' && isNumber(b!) && !b.value.over) return about(a, signs);
      if (step === 'subtract' && isNumber(a) && !a.value.over) return about(b!, signs);
      if (step === 'abs' || (step === 'power' && value!.over > 0n) || step === 'root') return about(a, signs);
      if (step === 'multiply' && isNumber(a) && a.value.over) return about(b!, signs);
      // The sign of something is zero where that is.
      if (step === 'sign') return about(a, signs);
      if (step === 'exp') return { kind: 'or', parts: [] };
      if (step === 'divide') {
        const above = without(a, factorsOf(b!));
        return above ? { kind: 'and', parts: [about(above, signs), { kind: 'term', term: b!, signs: BELOW | ABOVE }] } : { kind: 'or', parts: [] };
      }
      if (step === 'multiply' && term.total) return { kind: 'or', parts: [about(a, signs), about(b!, signs)] };
    }
    const square = squareIn(term, terms);
    // Zero where its root is, and the same sign on both sides of it.
    if (square) return about(square.root, (signs & AT) | (signs & (square.isAbove ? ABOVE : BELOW) ? BELOW | ABOVE : 0));
    return { kind: 'term', term, signs };
  }
}

/** What is zero only together with a term: itself, and what it is a product or a power of. */
function factorsOf(term: Term, found = new Set<Term>()): Set<Term> {
  found.add(term);
  if (term.step === 'multiply') for (const part of [term.a!, term.b!]) factorsOf(part, found);
  if (term.step === 'power' && term.value!.over > 0n) factorsOf(term.a!, found);
  return found;
}
/** A term without those of its factors that are known not to be zero, or null if none is left. */
function without(term: Term, known: ReadonlySet<Term>): Term | null {
  if (known.has(term)) return null;
  if (term.step === 'power' && term.value!.over > 0n) return without(term.a!, known) && term;
  if (term.step !== 'multiply') return term;
  const [one, other] = [without(term.a!, known), without(term.b!, known)];
  return one && other ? term : one ?? other;
}

/** The terms that a condition asks about, each once. */
export function termsOf(condition: Condition): Term[] {
  return condition.kind === 'term' ? [condition.term] : [...new Set(condition.parts.flatMap(termsOf))];
}
