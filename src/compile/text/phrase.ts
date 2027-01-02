/**
 * # A value in words
 *
 * Writes what a graph works out as an expression of the language. A value that is used once stands where it is used, and all others have
 * a name. An operation takes its numbers with a sign or without, and in the text that depends on their type. So where the type says
 * something else than the operation, it is converted, which changes nothing but the reading.
 */

import { nodeAt, widthAt, type Graph, type Op } from '../graph/graph.ts';
import { readAs } from '../graph/operate.ts';
import { LEVELS } from '../language/parse.ts';
import type { Operator, Type } from '../language/syntax.ts';

export type Phrase = { text: string; type: Type; /** How tightly it binds. */ level: number; /** Of a comparison. */ operator?: Operator; sides?: [string, string] };

const levelOf = (operator: Operator) => LEVELS.findIndex((level) => level.includes(operator));
const [UNARY, WHOLE, LOOSE] = [LEVELS.length, LEVELS.length + 1, -1];
const COMPARING = levelOf('==');
const BITWISE = ['&', '|', '^', '<<', '>>'];

const OPERATORS: Partial<Record<Op, Operator>> = {
  add: '+', sub: '-', mul: '*', div: '/', sdiv: '/', mod: '%', smod: '%', and: '&', or: '|', xor: '^', shl: '<<', shr: '>>', sshr: '>>', eq: '==', less: '<', sless: '<',
};
/** The same for a yes or no. */
const LOGIC: Partial<Record<Op, Operator>> = { and: 'and', or: 'or', xor: '!=', eq: '==' };
const COUNTS: Partial<Record<Op, string>> = { above: 'clz', below: 'ctz', ones: 'popcount' };
const SIGNED: readonly Op[] = ['sshr', 'sdiv', 'smod', 'sless', 'swide'];
const UNSIGNED: readonly Op[] = ['shr', 'div', 'mod', 'less', 'wide'];
/** What a comparison says with its sides swapped, and when it is not so. */
const SWAPPED: Partial<Record<Operator, Operator>> = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '==': '==', '!=': '!=' };
const OPPOSITE: Partial<Record<Operator, Operator>> = { '<': '>=', '>': '<=', '<=': '>', '>=': '<', '==': '!=', '!=': '==' };

const held = ({ text, level }: Phrase, least: number) => (level < least ? `(${text})` : text);

/** `nameOf` is null for a value that has no name and stands where it is used. */
export function createPhrases(graph: Graph, nameOf: (id: number) => string | null) {
  /** Whether the text itself says of which type this is. A bare number could be of any. */
  const saysType = (id: number): boolean => {
    const { op, type, inputs } = nodeAt(graph, id);
    if (op === 'number') return type === 'bool';
    if (nameOf(id) !== null || type === 'bool' || op === 'wide' || op === 'swide' || op === 'low') return true;
    return (op === 'choose' ? inputs.slice(1) : inputs).some(saysType);
  };

  const turned = (phrase: Phrase, to: Type): Phrase => (phrase.type === to ? phrase : { text: `${to}(${phrase.text})`, type: to, level: WHOLE });

  /** As it is read by this operation. */
  const typeFor = (op: Op, type: Type): Type => {
    if (type === 'bool') return type;
    if (SIGNED.includes(op)) return `i${type.slice(1)}` as Type;
    return UNSIGNED.includes(op) ? `u${type.slice(1)}` as Type : type;
  };

  function numberIn(value: bigint, type: Type, near: Op): Phrase {
    if (type === 'bool') return { text: value ? 'true' : 'false', type, level: WHOLE };
    const number = readAs(value, type);
    const isMask = number > 9n && (near === 'and' || near === 'or' || near === 'xor');
    const text = isMask || ((near === 'mul' || near === 'add') && number >= 1n << 24n) ? `0x${number.toString(16)}` : String(number);
    return { text, type, level: number < 0n ? UNARY : WHOLE };
  }

  /**
   * The value as one of type `to`. `isBare` says that something else there tells of which type a number is. `near` is the operation that
   * it goes into.
   */
  function phrase(id: number, to: Type, isBare: boolean, near: Op = 'merge'): Phrase {
    const { op, type, value, inputs } = nodeAt(graph, id);
    if (op === 'number') {
      const number = numberIn(value, to, near);
      return isBare || type === 'bool' ? number : { ...number, text: `${to}(${number.text})`, level: WHOLE };
    }
    const name = nameOf(id);
    if (name !== null) return turned({ text: name, type, level: WHOLE }, to);
    if (op === 'choose') return choice(inputs, to, isBare || saysType(id));
    return turned(worked(op, type, inputs), to);
  }

  function choice([on, yes, no]: readonly number[], to: Type, isBare: boolean): Phrase {
    const [first, second] = [yes, no].map((side, i) => phrase(side, to, isBare || i > 0));
    return { text: `if ${truth(on).text} { ${first.text} } else { ${second.text} }`, type: to, level: LOOSE };
  }

  const truth = (id: number) => phrase(id, 'bool', true);

  function worked(op: Op, type: Type, inputs: readonly number[]): Phrase {
    if (op === 'not') return opposite(inputs[0]);
    // The first that says its type speaks for both.
    const own = nodeAt(graph, inputs.find(saysType) ?? inputs[0]);
    const taken = typeFor(op, own.type);
    const isOpen = !inputs.some(saysType);
    const [a, b] = inputs.map((id, i) => phrase(id, taken, !isOpen || i > 0, op));
    if (op === 'wide' || op === 'swide' || op === 'low') return { text: `${type}(${a.text})`, type, level: WHOLE };
    if (COUNTS[op]) return { text: `${COUNTS[op]}(${a.text})`, type: taken, level: WHOLE };
    const [first, second] = inputs.map((id) => nodeAt(graph, id));
    if (op === 'sub' && first.op === 'number' && !first.value && second.op !== 'number') return { text: `-${held(b, UNARY)}`, type: taken, level: UNARY };
    const width = BigInt(widthAt(graph, inputs[1]));
    if (op === 'xor' && taken !== 'bool' && second.op === 'number' && second.value === (1n << width) - 1n) return { text: `~${held(a, UNARY)}`, type: taken, level: UNARY };
    if (op === 'add' && second.op === 'number' && second.value > 1n << (width - 1n)) {
      return joined('-', a, { text: String((1n << width) - second.value), type: taken, level: WHOLE });
    }
    const operator = (taken === 'bool' ? LOGIC : OPERATORS)[op]!;
    // A number that is compared with stands on the right.
    if (levelOf(operator) === COMPARING && first.op === 'number') return joined(SWAPPED[operator]!, b, a);
    return joined(operator, a, b);
  }

  function opposite(id: number): Phrase {
    const { op, inputs, type } = nodeAt(graph, id);
    const inside = nameOf(id) === null && op !== 'number' && op !== 'choose' ? worked(op, type, inputs) : truth(id);
    const text = inside.sides ? inside.sides.join(` ${OPPOSITE[inside.operator!]} `) : `not ${held(inside, UNARY)}`;
    return { text, type: 'bool', level: COMPARING };
  }

  function joined(operator: Operator, a: Phrase, b: Phrase): Phrase {
    const own = levelOf(operator);
    const isBitwise = BITWISE.includes(operator);
    // What binds tighter than it looks is put in brackets, even where the language would not need them.
    const alike = isBitwise ? (operator === '<<' || operator === '>>' ? UNARY : own) : own;
    const left = own === COMPARING ? levelOf('+') : isBitwise && !a.text.includes(` ${operator} `) ? UNARY : alike;
    const sides: [string, string] = [held(a, left), held(b, isBitwise ? UNARY : own === COMPARING ? levelOf('+') : own + 1)];
    return { text: sides.join(` ${operator} `), type: own <= COMPARING ? 'bool' : a.type, level: own, ...(own === COMPARING && { operator, sides }) };
  }

  return { phrase, truth, opposite, saysType };
}
export type Phrases = ReturnType<typeof createPhrases>;
