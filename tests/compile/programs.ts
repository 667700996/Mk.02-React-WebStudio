/**
 * Programs at random in the language of the Compile lab, and a second way to find out what they do: by walking along their text. It knows
 * nothing of graphs, and is written as plainly as it can be.
 */
import type { Random } from '../../src/lib/property.ts';
import { parse } from '../../src/compile/language/parse.ts';
import { isSigned, widthOf, type Expression, type Routine, type Statement, type Type } from '../../src/compile/language/syntax.ts';

const pick = <T>(random: Random, items: readonly T[]): T => items[Math.floor(random() * items.length)];

/**
 * The text of a function with up to three inputs, loops within loops and everything that the language has. A short one has numbers of 32
 * bits and no loop within another, so that it can be proven quickly.
 */
export function programFrom(random: Random, isShort = false): string {
  let names = 0;
  const type = pick(random, isShort ? ['u32', 'i32'] : ['u32', 'u32', 'i32', 'i32', 'u64', 'i64']);
  const inputs = Array.from({ length: 1 + Math.floor(random() * 3) }, (_, i) => `${'abc'[i]}`);

  const number = () => String(pick(random, [0, 1, 1, 2, 3, 4, 5, 7, 8, 10, 12, 16, 31, 100, 255, 65536]));
  const numeric = (known: string[], depth: number): string => {
    const kind = random();
    if (depth <= 0 || kind < 0.25) return random() < 0.7 ? pick(random, known) : number();
    const [a, b] = [numeric(known, depth - 1), numeric(known, depth - 1)];
    if (kind < 0.75) return `(${a} ${pick(random, ['+', '-', '*', '&', '|', '^', '+', '-'])} ${b})`;
    if (kind < 0.8) return `(${a} ${pick(random, ['<<', '>>'])} ${pick(random, ['1', '2', '5', b])})`;
    if (kind < 0.88) return `(${a} ${pick(random, ['/', '%'])} ${pick(random, ['2', '3', '8', '10', '7', b])})`;
    if (kind < 0.92) return `${pick(random, ['-', '~'])}${a}`;
    if (kind < 0.95) return `${pick(random, ['min', 'max', 'rotl'])}(${a}, ${b})`;
    if (kind < 0.97) return `${pick(random, ['clz', 'ctz', 'popcount', 'abs'])}(${a})`;
    return `(if ${truth(known, depth - 1)} { ${a} } else { ${b} })`;
  };
  const truth = (known: string[], depth: number): string => {
    if (depth > 0 && random() < 0.2) return `(${truth(known, depth - 1)} ${pick(random, ['and', 'or'])} ${truth(known, depth - 1)})`;
    if (random() < 0.1) return `(not ${truth(known, 0)})`;
    return `(${numeric(known, depth)} ${pick(random, ['==', '!=', '<', '<=', '>', '>='])} ${numeric(known, depth - 1)})`;
  };
  const block = (known: string[], open: string[], depth: number, isInLoop: boolean): string[] => {
    const own = [...known];
    const free = [...open];
    const lines: string[] = [];
    for (let left = 1 + Math.floor(random() * 3); left > 0; left--) {
      const kind = random();
      if (kind < 0.3 || (!free.length && kind < 0.6)) {
        const name = `v${names++}`;
        const isOpen = random() < 0.7;
        lines.push(`${isOpen ? 'var' : 'let'} ${name}: ${type} = ${numeric(own, 2)};`);
        own.push(name);
        if (isOpen) free.push(name);
      } else if (kind < 0.6) lines.push(`${pick(random, free)} ${pick(random, ['=', '+=', '-=', '*=', '^='])} ${numeric(own, 2)};`);
      else if (kind < 0.75 && depth > 0) lines.push(`if ${truth(own, 1)} {`, ...block(own, free, depth - 1, isInLoop), ...(random() < 0.5 ? ['} else {', ...block(own, free, depth - 1, isInLoop)] : []), '}');
      else if (kind < 0.92 && depth > 0) {
        const name = `i${names++}`;
        const to = random() < 0.5 ? String(1 + Math.floor(random() * 6)) : `(${pick(random, own)} & 7)`;
        lines.push(`for ${name} in ${type}(0)..${to} {`, ...block([...own, name], free, depth - 1, true), '}');
      } else if (kind < 0.95) lines.push(`check ${truth(own, 1)};`);
      else if (isInLoop) lines.push(`if ${truth(own, 1)} { ${pick(random, ['break', 'continue', `return ${pick(random, own)}`])}; }`);
    }
    return lines;
  };
  const body = block(inputs, [], isShort ? 1 : 2, false);
  // Only what was declared outside of every block can be named at the end.
  let depth = 0;
  const outside = body.flatMap((line) => {
    const name = /^(?:var|let) (v\d+)/.exec(line)?.[1];
    const found = depth === 0 && name ? [name] : [];
    depth += (line.match(/{/g)?.length ?? 0) - (line.match(/}/g)?.length ?? 0);
    return found;
  });
  return `fn it(${inputs.map((name) => `${name}: ${type}`).join(', ')}) -> ${type} {\n${body.join('\n')}\nreturn ${numeric([...inputs, ...outside], 2)};\n}`;
}

export type Said = bigint | 'stops' | 'still going';
type Way = Said | 'break' | 'continue' | `leave ${string}`;
class Ended extends Error {
  readonly how: Way;
  constructor(how: Way) {
    super();
    this.how = how;
  }
}

/** What the last function of a text gives for these inputs, each as its bits. */
export function walk(text: string, inputs: readonly bigint[], patience = 200_000): Said {
  const routines = parse(text);
  const cut = (value: bigint, type: Type) => (isSigned(type) ? BigInt.asIntN(widthOf(type), value) : BigInt.asUintN(widthOf(type), value));
  type Held = { type: Type; value: bigint };
  type Names = Map<string, Held>[];
  const find = (names: Names, name: string) => names.findLast((each) => each.has(name))!.get(name)!;

  const call = (routine: Routine, given: readonly bigint[]): bigint => {
    const names: Names = [new Map(routine.inputs.map(({ name, type }, i) => [name, { type, value: cut(given[i], type) }]))];
    const usual = [routine.result, ...routine.inputs.map(({ type }) => type)].find((type) => type !== 'bool') ?? 'i32';
    /** The type that is fixed by something in there, if there is anything. */
    const typeOf = (e: Expression): Type | null => {
      switch (e.kind) {
        case 'number': return null;
        case 'truth':
        case 'not': return 'bool';
        case 'name': return find(names, e.name).type;
        case 'minus':
        case 'flip': return typeOf(e.of);
        case 'if': return typeOf(e.yes) ?? typeOf(e.no);
        case 'binary': return /^(and|or|[=!<>]=?|[=!]=)$/.test(e.operator) ? 'bool' : typeOf(e.left) ?? typeOf(e.right);
        case 'call': return /^(bool|[iu](32|64))$/.test(e.name) ? e.name as Type : routines.find(({ name }) => name === e.name)?.result ?? e.inputs.map(typeOf).find((type) => type) ?? null;
      }
    };
    const value = (e: Expression, wanted: Type | null): bigint => {
      const type = typeOf(e) ?? wanted ?? usual;
      const width = BigInt(widthOf(type));
      switch (e.kind) {
        case 'number': return cut(e.value, type);
        case 'truth': return e.value ? 1n : 0n;
        case 'name': return find(names, e.name).value;
        case 'not': return 1n - value(e.of, 'bool');
        case 'minus': return cut(-value(e.of, type), type);
        case 'flip': return cut(~value(e.of, type), type);
        case 'if': return value(e.condition, 'bool') ? value(e.yes, type) : value(e.no, type);
        case 'call': {
          if (/^(bool|[iu](32|64))$/.test(e.name)) {
            const x = value(e.inputs[0], e.inputs[0].kind === 'number' ? type : null);
            return e.name === 'bool' ? BigInt(x !== 0n) : cut(x, type);
          }
          const routine = routines.find(({ name }) => name === e.name);
          if (routine) return call(routine, e.inputs.map((input, i) => value(input, routine.inputs[i].type)));
          const [x, y] = e.inputs.map((input) => value(input, type));
          const bits = BigInt.asUintN(Number(width), x).toString(2).padStart(Number(width), '0');
          switch (e.name) {
            case 'min': return x < y ? x : y;
            case 'max': return x < y ? y : x;
            case 'abs': return cut(x < 0n ? -x : x, type);
            case 'clz': return BigInt(bits.indexOf('1') < 0 ? bits.length : bits.indexOf('1'));
            case 'ctz': return BigInt(bits.includes('1') ? bits.length - 1 - bits.lastIndexOf('1') : bits.length);
            case 'popcount': return BigInt(bits.split('1').length - 1);
            case 'rotl': {
              const by = Number(BigInt.asUintN(Number(width), y) % width);
              return cut(BigInt(`0b${bits.slice(by)}${bits.slice(0, by)}`), type);
            }
            default: throw new Error(e.name);
          }
        }
        case 'binary': {
          const { operator } = e;
          if (operator === 'and') return value(e.left, 'bool') && value(e.right, 'bool');
          if (operator === 'or') return value(e.left, 'bool') || value(e.right, 'bool');
          const shared = typeOf(e.left) ?? typeOf(e.right) ?? (type === 'bool' ? usual : type);
          const [a, b] = [value(e.left, shared), value(e.right, shared)];
          if ((operator === '/' || operator === '%') && !b) throw new Ended('stops');
          const places = BigInt.asUintN(Number(width), b) % BigInt(widthOf(shared));
          switch (operator) {
            case '+': return cut(a + b, shared);
            case '-': return cut(a - b, shared);
            case '*': return cut(a * b, shared);
            case '/': return cut(a / b, shared);
            case '%': return cut(a % b, shared);
            case '&': return cut(a & b, shared);
            case '|': return cut(a | b, shared);
            case '^': return cut(a ^ b, shared);
            case '<<': return cut(a << places, shared);
            case '>>': return a >> places;
            case '==': return BigInt(a === b);
            case '!=': return BigInt(a !== b);
            case '<': return BigInt(a < b);
            case '<=': return BigInt(a <= b);
            case '>': return BigInt(a > b);
            case '>=': return BigInt(a >= b);
          }
        }
      }
    };
    const block = (statements: readonly Statement[]) => {
      names.push(new Map());
      try {
        for (const statement of statements) one(statement);
      } finally {
        names.pop();
      }
    };
    /** One round of a loop. Returns whether there may be another. */
    const round = (body: readonly Statement[]): boolean => {
      if (--patience < 0) throw new Ended('still going');
      try {
        block(body);
      } catch (error) {
        if (!(error instanceof Ended) || (error.how !== 'break' && error.how !== 'continue')) throw error;
        return error.how === 'continue';
      }
      return true;
    };
    const one = (s: Statement): void => {
      switch (s.kind) {
        case 'let': {
          const type = s.type ?? typeOf(s.value) ?? usual;
          return void names.at(-1)!.set(s.name, { type, value: value(s.value, type) });
        }
        case 'set': {
          const held = find(names, s.name);
          const next = value(s.value, held.type);
          held.value = next;
          return;
        }
        case 'if': return block(value(s.condition, 'bool') ? s.yes : s.no);
        case 'check':
          if (!value(s.condition, 'bool')) throw new Ended('stops');
          return;
        case 'while':
          while (value(s.condition, 'bool') && round(s.body));
          return;
        case 'for': {
          const type = typeOf(s.from) ?? typeOf(s.to) ?? usual;
          const [from, to] = [value(s.from, type), value(s.to, type)];
          for (let i = from; i < to; i++) {
            names.push(new Map([[s.name, { type, value: i }]]));
            const goesOn = round(s.body);
            names.pop();
            if (!goesOn) break;
          }
          return;
        }
        case 'block':
          try {
            block(s.body);
          } catch (error) {
            if (!(error instanceof Ended) || error.how !== `leave ${s.name}`) throw error;
          }
          return;
        case 'stop': throw new Ended('stops');
        case 'leave': throw new Ended(`leave ${s.name}`);
        case 'return': throw new Ended(value(s.value, routine.result));
        default: throw new Ended(s.kind);
      }
    };
    try {
      block(routine.body);
    } catch (error) {
      if (error instanceof Ended && typeof error.how === 'bigint') return error.how;
      throw error;
    }
    throw new Error('It came to its end.');
  };
  try {
    const last = routines.at(-1)!;
    return BigInt.asUintN(widthOf(last.result), call(last, inputs));
  } catch (error) {
    if (error instanceof Ended && (error.how === 'stops' || error.how === 'still going')) return error.how;
    throw error;
  }
}
