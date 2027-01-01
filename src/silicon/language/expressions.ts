/**
 * # From expressions to gates
 *
 * Works out what an expression comes to. Where everything in it is known, that is a number, and otherwise a row of wires with new gates
 * behind them. An addition is the one that the solver's own questions are built from.
 */

import { add, constantWord, equalWords, less, multiply, type Word } from '../../decide/sat/words.ts';
import { many } from '../../ground/plural.ts';
import { HIGH, LOW, type Wire } from '../logic/circuit.ts';
import { find, inner, known, widthOf, type Scope } from './names.ts';
import { CircuitError, type Chip, type Expression, type Span } from './syntax.ts';
import { alike, bitsOf, calculate, complete, fits, flag, joined, log2, number, oneBit, part, spelled, wide, WIDEST, wiresOf, type Bits, type Value } from './values.ts';
import type { Workshop } from './workshop.ts';

/** Puts a chip into the one that is being built, and gives back its outputs. */
export type PutIn = (it: Chip, sizes: bigint[], inputs: Word[], written: string, scope: Scope, asked: Span) => Map<string, Word>;

/** Reads the expressions of one chip, which stands at `path` among the others. */
export function createReader({ logic, chips, top, within, before, first }: Workshop, path: string, label: (name: string, scope: Scope) => string, putIn: PutIn) {
  /** One bit that says whether this is the place that is meant. */
  function isPlace(place: Value, i: number, many: number, span: Span): Wire {
    if (place.kind === 'number') return part(place.value, place.value, many, span)[0] === i ? HIGH : LOW;
    const bits = wiresOf(place, span);
    return i < 2 ** bits.length ? equalWords(logic, bits, constantWord(i, bits.length)) : LOW;
  }

  /** One of several rows, by its number: halves of halves, with one question for each bit of the number. Where there is no row it is all zeros. */
  function pick(rows: readonly Word[], place: Value, span: Span): Word {
    if (place.kind === 'number') return rows[part(place.value, place.value, rows.length, span)[0]];
    const nothing = rows[0].map(() => LOW);
    let left = rows;
    for (const bit of wiresOf(place, span)) {
      left = Array.from({ length: (left.length + 1) >> 1 }, (_, i) => left[2 * i].map((low, k) => logic.choose(bit, (left[2 * i + 1] ?? nothing)[k], low)));
    }
    // A number too short to reach every row only finds the first ones.
    return left[0];
  }

  /** `width`: how many bits are wanted, if that is known. A choice between plain numbers needs it. */
  function evaluate(expression: Expression, scope: Scope, width?: number): Value {
    return within(expression, path, () => valueOf(expression, scope, width));
  }

  function valueOf(expression: Expression, scope: Scope, width?: number): Value {
    switch (expression.kind) {
      case 'number': return number(expression.value);
      case 'name': {
        const found = find(expression.name, scope, expression);
        if ('value' in found) return found.value;
        const { holder } = found;
        if (holder.kind === 'memory') throw new CircuitError(`Which place of ${expression.name}? Say ${expression.name}[…].`, expression);
        return wide(holder.kind === 'reg' ? holder.bits : complete(holder.bits, expression.name, expression));
      }
      case 'not': {
        const value = evaluate(expression.of, scope);
        if (expression.asked) return value.kind === 'number' ? number(value.value ? 0n : 1n) : flag(oneBit(value, expression.of) ^ 1);
        if (value.kind === 'number') throw new CircuitError('It is not known how wide this number is, so its bits cannot be turned round.', expression);
        return wide(wiresOf(value, expression.of).map((bit) => bit ^ 1));
      }
      case 'minus': {
        const value = evaluate(expression.of, scope);
        if (value.kind === 'number') return number(-value.value);
        const bits = wiresOf(value, expression.of);
        return wide(add(logic, bits.map((bit) => bit ^ 1), [], HIGH).slice(0, bits.length));
      }
      case 'binary': return binary(expression, scope);
      case 'part': return partOf(expression, scope);
      case 'join': {
        const parts = expression.parts.map((one) => wiresOf(evaluate(one, scope), one)).reverse();
        return joined(parts.reduce((sum, { length }) => sum + length, 0), () => parts.flat(), expression);
      }
      case 'if': {
        const condition = evaluate(expression.condition, scope);
        if (condition.kind === 'number') return evaluate(condition.value ? expression.yes : expression.no, scope, width);
        const bit = oneBit(condition, expression.condition);
        const [yes, no] = alike(evaluate(expression.yes, scope, width), evaluate(expression.no, scope, width), expression, width);
        return wide(yes.map((one, i) => logic.choose(bit, one, no[i])));
      }
      case 'match': return match(expression, scope, width);
      case 'call': return call(expression, scope);
      case 'output': {
        const value = evaluate(expression.of, scope);
        if (value.kind !== 'outputs') throw new CircuitError(`Only a chip with several outputs has one called ${expression.name}.`, expression);
        const bits = value.named.get(expression.name);
        if (!bits) throw new CircuitError(`${value.of} has no output ${expression.name}. It has ${[...value.named.keys()].join(', ')}.`, expression);
        return wide(bits);
      }
    }
  }

  function partOf({ of, high, low, ...span }: Extract<Expression, { kind: 'part' }>, scope: Scope): Value {
    const holder = of.kind === 'name' ? find(of.name, scope, of) : null;
    const place = evaluate(high, scope);
    if (holder && 'holder' in holder && holder.holder.kind === 'memory') {
      if (low) throw new CircuitError('A memory is read one place at a time.', span);
      return wide(pick(holder.holder.cells.map(({ bits }) => bits), place, high));
    }
    // Of a wire that is being given its value bit by bit, those that have one can be read.
    const bits: Bits = holder && 'holder' in holder && holder.holder.kind === 'wire' ? holder.holder.bits : [...wiresOf(evaluate(of, scope), of)];
    if (place.kind !== 'number') {
      if (low) throw new CircuitError('Where a row of bits begins and ends has to be known while the chip is built.', high);
      return wide(pick(complete(bits, spelled(of), of).map((bit) => [bit]), place, high));
    }
    const [from, width] = part(low ? known(low, scope) : place.value, place.value, bits.length, span);
    return wide(bits.slice(from, from + width).map((bit, i) => {
      if (bit === undefined) throw new CircuitError(`${spelled(of)}[${from + i}] is read before it is given a value.`, span);
      return bit;
    }));
  }

  function binary({ operator, left, right, ...span }: Extract<Expression, { kind: 'binary' }>, scope: Scope): Value {
    const [a, b] = [evaluate(left, scope), evaluate(right, scope)];
    if (a.kind === 'number' && b.kind === 'number') return calculate(operator, a.value, b.value, span);
    if (operator === 'and') return flag(logic.and(oneBit(a, left), oneBit(b, right)));
    if (operator === 'or') return flag(logic.or(oneBit(a, left), oneBit(b, right)));
    if (operator === 'implies') return flag(logic.or(oneBit(a, left) ^ 1, oneBit(b, right)));
    if (operator === '<<' || operator === '>>' || operator === '>>>') return shift(operator, wiresOf(a, left), b, right);
    if (operator === '/' || operator === '%') throw new CircuitError('There is no gate that divides. Numbers known while the chip is built can be divided, and wires by a chip that does it step by step.', span);
    const [x, y] = alike(a, b, span);
    switch (operator) {
      case '&': return wide(x.map((bit, i) => logic.and(bit, y[i])));
      case '|': return wide(x.map((bit, i) => logic.or(bit, y[i])));
      case '^': return wide(x.map((bit, i) => logic.xor(bit, y[i])));
      case '+': return wide(add(logic, x, y).slice(0, x.length));
      case '-': return wide(add(logic, x, y.map((bit) => bit ^ 1), HIGH).slice(0, x.length));
      case '*': return wide(multiply(logic, x, y).slice(0, x.length));
      case '==': return flag(equalWords(logic, x, y));
      case '!=': return flag(equalWords(logic, x, y) ^ 1);
      case '<': return flag(less(logic, x, y));
      case '>': return flag(less(logic, y, x));
      case '<=': return flag(less(logic, y, x) ^ 1);
      case '>=': return flag(less(logic, x, y) ^ 1);
    }
  }

  /** By a number that is known this is only another order of wires. By another one it takes a row of choices for each of its bits. */
  function shift(operator: '<<' | '>>' | '>>>', bits: Word, by: Value, span: Span): Value {
    const fill = operator === '>>>' ? bits[bits.length - 1] : LOW;
    const moved = (from: Word, places: number) => from.map((_, i) => from[operator === '<<' ? i - places : i + places] ?? (operator === '<<' ? LOW : fill));
    if (by.kind === 'number') {
      if (by.value < 0n) throw new CircuitError('Bits cannot be moved by less than nothing.', span);
      return wide(moved(bits, Number(by.value < BigInt(bits.length) ? by.value : bits.length)));
    }
    let row = bits;
    wiresOf(by, span).forEach((bit, i) => {
      const far = moved(row, i < 12 ? 2 ** i : WIDEST);
      row = row.map((one, k) => logic.choose(bit, far[k], one));
    });
    return wide(row);
  }

  function match({ on, cases, otherwise, ...span }: Extract<Expression, { kind: 'match' }>, scope: Scope, wanted?: number): Value {
    const value = evaluate(on, scope);
    const patterns = cases.map(({ patterns }) => patterns.map((one) => known(one, scope)));
    if (value.kind === 'number') {
      const found = cases[patterns.findIndex((some) => some.includes(value.value))]?.value ?? otherwise;
      if (!found) throw new CircuitError(`Nothing is said for ${value.value}.`, span);
      return evaluate(found, scope, wanted);
    }
    const bits = wiresOf(value, on);
    const written = cases.flatMap((some) => some.patterns);
    // −1 and 3 are the same two bits.
    const all = patterns.flat().map((one, i) => {
      fits(one, bits.length, written[i]);
      return BigInt.asUintN(bits.length, one);
    });
    all.forEach((one, i) => {
      if (all.indexOf(one) !== i) throw new CircuitError(`${one} was dealt with before.`, written[i]);
    });
    const every = bits.length < 16 && all.length === 2 ** bits.length;
    if (!otherwise && !every) throw new CircuitError(`Not every value of ${many(bits.length, 'bit')} is dealt with. “_” stands for all others.`, span);
    if (otherwise && every) throw new CircuitError('Every value is dealt with already, so nothing is left for “_”.', otherwise);
    const values = [...cases.map((one) => one.value), ...(otherwise ? [otherwise] : [])].map((one) => evaluate(one, scope, wanted));
    const width = values.find((one) => one.kind === 'wires')?.bits.length ?? wanted;
    if (width === undefined) throw new CircuitError('It is not known how wide these numbers are. Say wide(…, …) for one of them.', span);
    const rows = values.map((one, i) => bitsOf(one, width, cases[i]?.value ?? otherwise!));
    // The last case needs no question: it is what is left.
    return wide(rows.slice(0, -1).reduceRight<Word>((rest, row, i) => {
      const here = logic.or(...patterns[i].map((one) => equalWords(logic, bits, constantWord(one, bits.length))));
      return row.map((bit, k) => logic.choose(here, bit, rest[k]));
    }, rows[rows.length - 1]));
  }

  function call({ name, sizes, inputs, ...span }: Extract<Expression, { kind: 'call' }>, scope: Scope): Value {
    const it = chips.get(name);
    if (!it) return builtIn(name, sizes, inputs, scope, span);
    if (sizes.length > it.sizes.length) throw new CircuitError(`${name} has ${many(it.sizes.length, 'size')} to choose.`, span);
    if (inputs.length !== it.inputs.length) throw new CircuitError(`${name} takes ${it.inputs.map((port) => port.name).join(', ') || 'nothing'}.`, span);
    const chosen = sizes.map((size) => known(size, scope));
    // Numbers take the width of the input they go to, which can depend on the sizes.
    const own = inner(top);
    it.sizes.forEach((size, i) => {
      const value = chosen[i] ?? (size.usual ? known(size.usual, own) : null);
      if (value !== null) own.names.set(size.name, { value: number(value) });
    });
    const words = inputs.map((input, i) => {
      const value = evaluate(input, scope);
      return value.kind === 'number' ? bitsOf(value, widthOf(it.inputs[i].width, own), input) : wiresOf(value, input);
    });
    const written = chosen.length ? `${name}<${chosen.join(', ')}>` : name;
    const named = putIn(it, chosen, words, written, scope, span);
    return named.size === 1 ? wide([...named.values()][0]) : { kind: 'outputs', of: name, named };
  }

  function builtIn(name: string, sizes: Expression[], inputs: Expression[], scope: Scope, span: Span): Value {
    const takes = (...what: string[]) => {
      if (inputs.length !== what.length || sizes.length) throw new CircuitError(`Write ${name}(${what.join(', ')}).`, span);
      return inputs.map((input) => evaluate(input, scope));
    };
    const bits = (values: Value[], i: number) => wiresOf(values[i], inputs[i]);
    switch (name) {
      case 'wide':
      case 'signed': {
        const [value] = takes('value', 'width');
        const width = widthOf(inputs[1], scope);
        if (value.kind === 'number') return wide(bitsOf(value, width, inputs[0]));
        const from = wiresOf(value, inputs[0]);
        if (from.length > width) throw new CircuitError(`This has ${many(from.length, 'bit')} already. Take a part of it, as in x[${width - 1}:0].`, span);
        return wide(Array.from({ length: width }, (_, i) => from[i] ?? (name === 'signed' ? from[from.length - 1] : LOW)));
      }
      case 'repeat': {
        const row = bits(takes('times', 'value'), 1);
        const times = widthOf(inputs[0], scope);
        return joined(times * row.length, () => Array.from({ length: times }, () => row).flat(), span);
      }
      case 'any': return flag(logic.or(...bits(takes('value'), 0)));
      case 'all': return flag(logic.and(...bits(takes('value'), 0)));
      case 'odd': {
        // Halves of halves, as a chain would be as slow as it is long.
        let row = [...bits(takes('value'), 0)];
        while (row.length > 1) row = Array.from({ length: (row.length + 1) >> 1 }, (_, i) => logic.xor(row[2 * i], row[2 * i + 1] ?? LOW));
        return flag(row[0]);
      }
      case 'less_signed': {
        const values = takes('a', 'b');
        const [a, b] = alike(values[0], values[1], span);
        // With the highest bit turned round, signed numbers stand in the order of unsigned ones.
        const turned = (word: Word) => word.with(-1, word[word.length - 1] ^ 1);
        return flag(less(logic, turned(a), turned(b)));
      }
      case 'log2': {
        takes('number');
        return number(log2(known(inputs[0], scope)));
      }
      case 'width': return number(BigInt(bits(takes('value'), 0).length));
      case 'before': {
        const now = bits(takes('value'), 0);
        return wide(before(now, label(`before ${spelled(inputs[0])}`, scope)));
      }
      case 'first': {
        takes();
        return flag(first());
      }
      default: throw new CircuitError(`There is no chip called ${name}.`, span);
    }
  }

  return { evaluate, isPlace };
}
