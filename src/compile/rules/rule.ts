/**
 * # A rule of the optimiser
 *
 * What the optimiser knows about arithmetic is written down in the language it compiles: what to look for, an arrow, and what to put
 * there instead. A name stands for any value. A name in capitals stands for a number that is known while compiling, so it can be worked
 * with at once, and a condition can be put on it.
 *
 * A rule says nothing about types. What it means for each of them is worked out here, as a pair of little programs.
 */

import { TextError } from '../../ground/text/reading.ts';
import { buildExpression } from '../graph/build.ts';
import type { Graph } from '../graph/graph.ts';
import { parseRule } from '../language/parse.ts';
import { COMPARISONS, NUMBERS, type Expression, type NumberType, type Rule } from '../language/syntax.ts';

export type Name = { name: string; /** It is a yes or no. */ isTruth: boolean };
export type Reading = { text: string; rule: Rule; names: Name[] };

/** Whether this can only be a yes or no. */
const isAsked = (expression: Expression): boolean =>
  expression.kind === 'truth' || expression.kind === 'not' || (expression.kind === 'binary' && (['and', 'or', ...COMPARISONS] as string[]).includes(expression.operator))
  || (expression.kind === 'if' && (isAsked(expression.yes) || isAsked(expression.no)));

/** The names of a rule in the order in which they stand there. What is asked or joined by `and` is a yes or no, and all others are numbers. */
function namesIn(expressions: readonly Expression[]): Name[] {
  const found = new Map<string, Name>();
  const visit = (expression: Expression, isTruth: boolean): void => {
    switch (expression.kind) {
      case 'name': return void found.set(expression.name, { name: expression.name, isTruth: isTruth || (found.get(expression.name)?.isTruth ?? false) });
      case 'not': return visit(expression.of, true);
      case 'minus':
      case 'flip': return visit(expression.of, false);
      case 'binary': return [expression.left, expression.right].forEach((each) => visit(each, expression.operator === 'and' || expression.operator === 'or'));
      case 'if':
        visit(expression.condition, true);
        return [expression.yes, expression.no].forEach((each) => visit(each, isTruth || isAsked(expression)));
      case 'call': return expression.inputs.forEach((each) => visit(each, false));
    }
  };
  expressions.forEach((each) => visit(each, isAsked(each)));
  return [...found.values()];
}

/** Names in capitals stand for numbers that are known. */
export const isFixed = (name: string) => name === name.toUpperCase();

export function readRule(text: string): Reading {
  const rule = parseRule(text);
  const names = namesIn([rule.from]);
  for (const { name } of namesIn(rule.when ? [rule.to, rule.when] : [rule.to])) {
    if (!names.some((each) => each.name === name)) throw new TextError(`${name} does not stand on the left side, so nobody knows what it is.`, rule.to);
  }
  const loose = rule.when && namesIn([rule.when]).find(({ name }) => !isFixed(name));
  if (loose) throw new TextError(`Only a number that is known can be asked about, and that is a name in capitals. ${loose.name} can be anything.`, rule.when!);
  if (rule.from.kind === 'name' || rule.from.kind === 'number' || rule.from.kind === 'truth') throw new TextError('This would fit everything. Say what is to be looked for.', rule.from);
  const reading = { text, rule, names };
  const faults = NUMBERS.map((type) => faultFor(reading, type));
  if (faults.every((fault) => fault !== null)) throw faults[0];
  return reading;
}

/** Why a rule makes no sense for a type, or null if it does. It may name a number that the type does not have. */
export function faultFor(reading: Reading, type: NumberType): TextError | null {
  try {
    formOf(reading, type);
    return null;
  } catch (error) {
    if (error instanceof TextError) return error;
    throw error;
  }
}

export const inputsOf = (names: readonly Name[], type: NumberType) => names.map(({ name, isTruth }) => ({ name, type: isTruth ? 'bool' as const : type }));

/** A rule for one type: three graphs over the same names. */
export type Form = { from: Graph; to: Graph; when: Graph | null; fixed: boolean[] };
export function formOf({ rule, names }: Reading, type: NumberType): Form {
  const inputs = inputsOf(names, type);
  const from = buildExpression(rule.from, inputs, null, type);
  return { from, to: buildExpression(rule.to, inputs, from.result, type), when: rule.when && buildExpression(rule.when, inputs, 'bool', type), fixed: names.map(({ name }) => isFixed(name)) };
}
