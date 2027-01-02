/**
 * # From chips to gates
 *
 * Goes through a chip as through a program and does what it says, except that values are wires. What is known already, like a width or
 * the counter of a loop, is worked out and leaves no gate behind. A chip that is put into another is gone through again in its place,
 * with its own sizes. So a circuit for any width, or one that calls itself with half the width, needs nothing beyond what a program
 * needs.
 *
 * A wire can only be read after it has been given a value. Hence no gate ever waits for itself.
 */

import type { Word } from '../../decide/sat/words.ts';
import { many } from '../../ground/plural.ts';
import { orTooDeep, TextError, type Span } from '../../ground/text/reading.ts';
import { HIGH, trimmed, type Circuit, type Named, type Wire } from '../logic/circuit.ts';
import { createReader } from './expressions.ts';
import { declare, find, inner, known, roundsOf, widthOf, type Holder, type Scope } from './names.ts';
import { parse } from './parse.ts';
import { type Chip, type Expression, type Program, type Statement, type Target } from './syntax.ts';
import { bitsOf, complete, fits, number, oneBit, part, wide, WIDEST, type Bits } from './values.ts';
import { openWorkshop, type Workshop } from './workshop.ts';

const DEEPEST = 64;

/** The circuit of a text. Of several chips it is the last one, as those before it are its parts. */
export function compile(text: string): Circuit {
  const program = parse(text);
  const last = program.chips.at(-1);
  if (!last) throw new TextError('There is no chip here. One begins with “chip”, a name and what goes in: chip it(a, b) -> (c) { c = a and b; }', { at: 0, end: 0 });
  const workshop = openWorkshop(program);
  return orTooDeep(() => build(program, last, workshop), workshop.place);
}

function build(program: Program, it: Chip, workshop: Workshop): Circuit {
  const { logic, top, within, remember, wires, registers, claims, sites } = workshop;
  /** Wires that get their value bit by bit. In the end some may still have none. */
  const open: { name: string; bits: Bits }[] = [];

  /** Puts a chip to its place and gives back its outputs. */
  function chip(it: Chip, sizes: bigint[], inputs: Word[], path: string, depth: number, asked: Span): Map<string, Word> {
    if (depth > DEEPEST) throw new TextError(`${it.name} puts itself into itself without an end.`, asked);
    const label = (name: string, scope: Scope) => `${path && `${path}.`}${name}${roundsOf(scope)}`;
    const { evaluate, isPlace } = createReader(workshop, path, label, (part, sizes, inputs, written, scope, span) =>
      chip(part, sizes, inputs, workshop.placeOf(label(written, scope)), depth + 1, span));
    const scope = inner(top);
    it.sizes.forEach((size, i) => {
      const value = sizes[i] ?? (size.usual ? known(size.usual, scope) : null);
      if (value === null) throw new TextError(`${it.name} needs to know its ${size.name}.`, asked);
      declare(scope, size, { value: number(value) });
    });
    it.inputs.forEach((port, i) => {
      const width = widthOf(port.width, scope);
      if (inputs[i].length !== width) throw new TextError(`${port.name} of ${it.name} takes ${many(width, 'bit')}, and this has ${inputs[i].length}.`, asked);
      declare(scope, port, { value: wide(inputs[i]) });
      wires.push({ name: label(port.name, scope), bits: inputs[i] });
    });
    for (const port of it.outputs) declare(scope, port, { holder: { kind: 'wire', bits: new Array(widthOf(port.width, scope)).fill(undefined) } });
    run(it.body, scope, HIGH);
    return new Map(it.outputs.map((port) => {
      const holder = (scope.names.get(port.name) as { holder: Extract<Holder, { kind: 'wire' }> }).holder;
      const bits = complete(holder.bits, port.name, port);
      wires.push({ name: label(port.name, scope), bits });
      return [port.name, bits];
    }));

    function run(body: Statement[], scope: Scope, condition: Wire) {
      for (const statement of body) within(statement, path, () => execute(statement, scope, condition));
    }

    function execute(statement: Statement, scope: Scope, condition: Wire) {
      switch (statement.kind) {
        case 'let': {
          const value = evaluate(statement.value, scope);
          if (value.kind === 'wires') wires.push({ name: label(statement.name, scope), bits: value.bits });
          return declare(scope, statement, { value });
        }
        case 'wire': {
          const bits: Bits = new Array(widthOf(statement.width, scope)).fill(undefined);
          open.push({ name: label(statement.name, scope), bits });
          return declare(scope, statement, { holder: { kind: 'wire', bits } });
        }
        case 'reg': {
          const width = widthOf(statement.width, scope);
          const start = statement.start ? known(statement.start, scope) : 0n;
          fits(start, width, statement.start ?? statement);
          const register = remember(label(statement.name, scope), width, BigInt.asUintN(width, start));
          return declare(scope, statement, { holder: { kind: 'reg', bits: register.bits, next: [...register.bits], register } });
        }
        case 'memory': {
          const [cells, width] = [widthOf(statement.cells, scope), widthOf(statement.width, scope)];
          const made = Array.from({ length: cells }, (_, i) => remember(`${label(statement.name, scope)}[${i}]`, width, 0n));
          const holder: Holder = { kind: 'memory', cells: made.map((register) => {
            const next = [...register.bits];
            register.next = next;
            return { bits: register.bits, next };
          }) };
          return declare(scope, statement, { holder });
        }
        case 'give': return statement.later ? later(statement.target, statement.value, scope, condition) : now(statement.target, statement.value, scope, condition);
        case 'when': {
          const value = evaluate(statement.condition, scope);
          if (value.kind === 'number') return run(value.value ? statement.yes : statement.no, inner(scope), condition);
          const bit = oneBit(value, statement.condition);
          run(statement.yes, inner(scope), logic.and(condition, bit));
          return run(statement.no, inner(scope), logic.and(condition, bit ^ 1));
        }
        case 'for': {
          const [from, to] = [known(statement.from, scope), known(statement.to, scope)];
          if (to - from > BigInt(WIDEST)) throw new TextError(`This goes round ${to - from} times, and ${WIDEST} is the most there can be.`, statement.to);
          for (let i = from; i < to; i++) {
            workshop.count(statement);
            const round: Scope = { ...inner(scope), round: i };
            declare(round, statement, { value: number(i) });
            run(statement.body, round, condition);
          }
          return;
        }
        case 'claim': {
          const bit = oneBit(evaluate(statement.value, scope), statement.value);
          const wire = logic.or(condition ^ 1, statement.mode === 'never' ? bit ^ 1 : bit);
          claims.push({ mode: statement.mode === 'assume' ? 'assume' : 'always', wire, site: workshop.site() });
        }
      }
    }

    /** `=`: every bit is given its value once and for all. */
    function now(target: Target, value: Expression, scope: Scope, condition: Wire) {
      if (condition !== HIGH) throw new TextError('“=” holds always, so it cannot stand under a condition. Use “if” as a value, or “<-” for a register.', target);
      const holder = holderOf(target, scope);
      if (holder.kind !== 'wire') throw new TextError(`${target.name} remembers, so it is given its next value with “<-”.`, target);
      const [low, width] = extent(target, holder.bits.length, scope);
      const bits = bitsOf(evaluate(value, scope, width), width, value);
      bits.forEach((bit, i) => {
        if (holder.bits[low + i] !== undefined) throw new TextError(`${target.name}${holder.bits.length > 1 ? `[${low + i}]` : ''} has a value already.`, target);
        holder.bits[low + i] = bit;
      });
    }

    /** `<-`: from the next tick on. What is not said to change stays, and of two that change the same the last one counts. */
    function later(target: Target, value: Expression, scope: Scope, condition: Wire) {
      const holder = holderOf(target, scope);
      if (holder.kind === 'wire') throw new TextError(`${target.name} remembers nothing. Only a “reg” or a “memory” can change with “<-”.`, target);
      if (holder.kind === 'reg') {
        const [low, width] = extent(target, holder.bits.length, scope);
        bitsOf(evaluate(value, scope, width), width, value).forEach((bit, i) => (holder.next[low + i] = logic.choose(condition, bit, holder.next[low + i])));
        holder.register.next = holder.next;
        return;
      }
      if (!target.high || target.low) throw new TextError(`Which place of ${target.name}? Say ${target.name}[…] <- ….`, target);
      const place = evaluate(target.high, scope);
      const bits = bitsOf(evaluate(value, scope, holder.cells[0].bits.length), holder.cells[0].bits.length, value);
      holder.cells.forEach(({ next }, i) => {
        const here = logic.and(condition, isPlace(place, i, holder.cells.length, target.high!));
        bits.forEach((bit, k) => (next[k] = logic.choose(here, bit, next[k])));
      });
    }

    function holderOf(target: Target, scope: Scope): Holder {
      const found = find(target.name, scope, target);
      if ('holder' in found) return found.holder;
      throw new TextError(`${target.name} has its value already and cannot be given another.`, target);
    }

    /** Where a target begins in what it is a part of, and how many bits it takes. */
    function extent({ high, low, ...target }: Target, whole: number, scope: Scope): [low: number, width: number] {
      if (!high) return [0, whole];
      const to = known(high, scope);
      const from = low ? known(low, scope) : to;
      return part(from, to, whole, target);
    }
  }

  for (const constant of program.constants) declare(top, constant, { value: number(known(constant.value, top)) });
  const sizes = inner(top);
  for (const size of it.sizes) {
    if (!size.usual) throw new TextError(`${it.name} is looked at on its own, so ${size.name} needs a value, as in <${size.name} = 8>.`, size);
    sizes.names.set(size.name, { value: number(known(size.usual, sizes)) });
  }
  const inputs = it.inputs.map((port): Named => ({ name: port.name, bits: Array.from({ length: widthOf(port.width, sizes) }, workshop.input) }));
  const outputs = chip(it, [], inputs.map(({ bits }) => bits), '', 0, it);
  return trimmed({
    nodes: workshop.nodes(),
    inputs,
    outputs: [...outputs].map(([port, bits]) => ({ name: port, bits })),
    wires: [...wires, ...(open.filter(({ bits }) => !bits.includes(undefined)) as Named[])],
    registers,
    claims,
    sites,
  });
}
