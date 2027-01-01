/**
 * # Terms as text
 *
 * The way back from a graph to what people write, so that a proof can name what it speaks of. Brackets stand only where the text would
 * otherwise be read in another way, and what is printed is read as the same term again.
 */

import { decimal, minus, superscript, ZERO, type Fraction } from '../numbers/fraction.ts';
import { isNumber, type Term, type Terms } from './terms.ts';

/** How tightly a text holds together, from a sum to a single word. */
const [SUM, PRODUCT, POWER, WORD] = [1, 2, 3, 4];
type Said = readonly [text: string, hold: number];

/** A fraction as a decimal number if it comes to an end, or as a fraction. */
export function numberText(value: Fraction): string {
  let places = 0;
  while (places < 12 && 10n ** BigInt(places) % value.under) places += 1;
  return 10n ** BigInt(places) % value.under ? `${value.over}/${value.under}` : decimal(value, places);
}

/** With a list of what some terms were called, those are named so. */
export function print(term: Term, called: Terms['called'] = new Map()): string {
  const known = new Map<Term, Said>();
  const inner = (of: Term, least: number) => {
    const [text, hold] = said(of);
    return hold < least ? `(${text})` : text;
  };
  function said(of: Term): Said {
    let found = known.get(of);
    if (!found) known.set(of, (found = say(of)));
    return found;
  }
  function say(term: Term): Said {
    const { step, a, b, value } = term;
    const [name, ...of] = called.get(term) ?? [''];
    if (name) return [`${name}(${of.map((one) => inner(one, SUM)).join(', ')})`, WORD];
    switch (step) {
      case 'number': {
        if (value!.over < 0n) return [`−${numberText(minus(ZERO, value!))}`, SUM];
        const text = numberText(value!);
        return [text, text.includes('/') ? PRODUCT : WORD];
      }
      case 'x': case 'y': return [step, WORD];
      case 'pi': return ['π', WORD];
      case 'add': {
        // What is less than zero is better taken away.
        const [first, second] = isNumber(a!) ? [b!, a] : [a!, b!];
        if (isNumber(second) && second.value.over < 0n) return [`${inner(first, SUM)} − ${numberText(minus(ZERO, second.value))}`, SUM];
        return [`${inner(first, SUM)} + ${inner(second, PRODUCT)}`, SUM];
      }
      case 'subtract': return [`${isNumber(a!, ZERO) ? '−' : `${inner(a!, SUM)} − `}${inner(b!, PRODUCT)}`, SUM];
      case 'multiply': {
        // A number stands before what it is so many times of, wherever the graph has it.
        const [one, other] = isNumber(b!) ? [b!, a!] : [a!, b!];
        const [first, second] = [inner(one, PRODUCT), inner(other, POWER)];
        return [isNumber(one) && !first.includes('/') && !/^\d/.test(second) ? `${first}${second}` : `${first}·${second}`, PRODUCT];
      }
      case 'divide': return [`${inner(a!, PRODUCT)}/${inner(b!, POWER)}`, PRODUCT];
      case 'power': {
        const n = value!.over;
        return [inner(a!, WORD) + (superscript(n)), POWER];
      }
      case 'root': {
        const n = value!.over;
        if (n === 2n || n === 3n) return [`${n === 2n ? 'sqrt' : 'cbrt'}(${inner(a!, SUM)})`, WORD];
        return [`${inner(a!, WORD)}^(1/${n})`, POWER];
      }
      case 'abs': return [`|${inner(a!, SUM)}|`, WORD];
      default: return [`${step === 'log' ? 'ln' : step}(${inner(a!, SUM)}${b ? `, ${inner(b, SUM)}` : ''})`, WORD];
    }
  }
  return said(term)[0];
}
