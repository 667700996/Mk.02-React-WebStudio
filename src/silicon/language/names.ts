/**
 * # Names and what is known
 *
 * A name belongs to the block in which it is given, and is seen in all blocks inside. Sizes, bounds of loops and places of bits have to
 * be known while the chip is built: they are worked out here, and no gate comes of them.
 */

import type { Word } from '../../decide/sat/words.ts';
import { TextError, type Span } from '../../ground/text/reading.ts';
import type { Register, Wire } from '../logic/circuit.ts';
import { type Expression } from './syntax.ts';
import { calculate, log2, WIDEST, type Bits, type Value } from './values.ts';

export type Holder =
  | { kind: 'wire'; bits: Bits }
  | { kind: 'reg'; bits: Word; next: Wire[]; register: Register }
  | { kind: 'memory'; cells: { bits: Word; next: Wire[] }[] };
/** What a name stands for, in the block that is being read or in one around it. */
export type Scope = { names: Map<string, { value: Value } | { holder: Holder }>; outer: Scope | null; /** Which round of a loop this is, for names that come up in each. */ round?: bigint };

export const inner = (outer: Scope | null): Scope => ({ names: new Map(), outer });
export const roundsOf = ({ round, outer }: Scope): string => `${outer ? roundsOf(outer) : ''}${round === undefined ? '' : `[${round}]`}`;

export function find(name: string, scope: Scope, span: Span) {
  for (let at: Scope | null = scope; at; at = at.outer) {
    const found = at.names.get(name);
    if (found) return found;
  }
  throw new TextError(`Nothing is called ${name} here.`, span);
}

export function declare(scope: Scope, { name, ...span }: { name: string } & Span, what: { value: Value } | { holder: Holder }) {
  if (scope.names.has(name)) throw new TextError(`There is something called ${name} already.`, span);
  scope.names.set(name, what);
}

export function known(expression: Expression, scope: Scope): bigint {
  const value = constant(expression, scope);
  if (value === null) throw new TextError('This has to be known while the chip is built, and it depends on a wire.', expression);
  return value;
}

/** The value of what is made of numbers alone, or null. Builds nothing. */
function constant(expression: Expression, scope: Scope): bigint | null {
  switch (expression.kind) {
    case 'number': return expression.value;
    case 'name': {
      const found = find(expression.name, scope, expression);
      return 'value' in found && found.value.kind === 'number' ? found.value.value : null;
    }
    case 'minus': {
      const value = constant(expression.of, scope);
      return value === null ? null : -value;
    }
    case 'binary': {
      const [a, b] = [constant(expression.left, scope), constant(expression.right, scope)];
      const value = a === null || b === null ? null : calculate(expression.operator, a, b, expression);
      return value?.kind === 'number' ? value.value : null;
    }
    case 'if': {
      const condition = constant(expression.condition, scope);
      return condition === null ? null : constant(condition ? expression.yes : expression.no, scope);
    }
    case 'call': return expression.name === 'log2' && expression.inputs.length === 1 ? log2(known(expression.inputs[0], scope)) : null;
    default: return null;
  }
}

export function widthOf(expression: Expression, scope: Scope): number {
  const width = known(expression, scope);
  if (width < 1n || width > BigInt(WIDEST)) throw new TextError(`There cannot be ${width} of these. It has to be from 1 to ${WIDEST}.`, expression);
  return Number(width);
}
