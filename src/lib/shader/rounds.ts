/**
 * # How often a loop runs
 *
 * A page must never run a shader that has no end, and of programs in general nobody can tell whether they have one. Of most loops it is
 * plain all the same, because they count. So the counting is done beforehand, round by round, with every variable whose value follows from
 * the text alone. Whatever hangs on the pixel, the time or the pointer is unknown here, and where an `if` asks for it both ways are gone.
 *
 * What comes out is the most rounds there can be. The loop may end earlier, and it may not run longer. A test holds it against the rounds
 * that random loops really make.
 */

import { assignedBy, cast, componentwise, handedBack, operate } from './interpret.ts';
import type { Expr, Statement, Variable, WiderExpr, WiderStatement } from './ir.ts';
import type { Values } from './library.ts';

/** Rounds that a loop may have. */
const MOST = 1024;
/** The variables whose value is known at some point of the text. */
type Known = Map<Variable, Values>;
type Loop = Extract<WiderStatement, { op: 'loop' }>;

/** The value of an expression as far as it follows from the text, or null. `settled`: what is known of a variable. */
export function constantOf(expr: Expr, settled: (variable: Variable) => Values | undefined): Values | null {
  const of = (part: Expr) => constantOf(part, settled);
  const node = expr as Expr | WiderExpr;
  switch (node.op) {
    case 'const': return node.value;
    case 'read': return settled(node.variable) ?? null;
    case 'negate': return of(node.of)?.map((v) => (node.type.scalar === 'f32' ? -v : -v | 0)) ?? null;
    case 'not': return of(node.of)?.map((v) => (v ? 0 : 1)) ?? null;
    case 'convert': return of(node.of)?.map((v) => cast(v, node.type.scalar, node.of.type.scalar)) ?? null;
    case 'swizzle': { const whole = of(node.of); return whole && node.indices.map((i) => whole[i]); }
    case 'comma': return of(node.parts.at(-1)!);
    case 'select': { const condition = of(node.condition); return condition && of(condition[0] ? node.yes : node.no); }
    case 'binary': {
      const [a, b] = [of(node.left), of(node.right)];
      // One side may settle it alone.
      const settles = node.operator === '&&' ? 0 : node.operator === '||' ? 1 : null;
      if (settles !== null && (a?.[0] === settles || b?.[0] === settles)) return [settles];
      return a && b && a.map((v, i) => operate(node.operator, v, b[i], node.left.type.scalar));
    }
    case 'construct': case 'builtin': case 'library': {
      const args = (node.op === 'construct' ? node.parts : node.args).map(of);
      if (!args.every((arg) => arg !== null)) return null;
      if (node.op === 'construct') return args.flat();
      if (node.op === 'library') return node.run(...args);
      const run = (componentwise as Partial<Record<string, (...parts: number[]) => number>>)[node.name];
      return run ? args[0].map((_, i) => run(...args.map((arg) => arg[i]))) : null;
    }
    default: return null;
  }
}

/** What is known after either of two ways. */
const both = (a: Known, b: Known): Known => new Map([...a].filter(([variable, value]) => b.get(variable)?.every((v, i) => Object.is(v, value[i]))));

/** Finds the most rounds of every loop of a function. `constants`: what is settled for the whole shader. `fail`: for a loop of which nobody can say it. */
export function countRounds(body: Statement[], constants: ReadonlyMap<Variable, Values>, fail: (message: string, at: number) => never) {
  /** What a call in it hands back may be read before or after. */
  const valueOf = (expr: Expr, known: Known) => constantOf(expr, (variable) => (handedBack(expr).includes(variable) ? undefined : (known.get(variable) ?? constants.get(variable))));
  const forget = (known: Known, changed: Iterable<Variable>) => { for (const variable of changed) known.delete(variable); };

  /**
   * What is known at the end of some statements, or null if nothing comes there. `again`: gathers what is known wherever a round ends
   * early. `settle`: whether the loops among them are counted as well, which is done once for each.
   */
  function follow(statements: readonly Statement[], known: Known, again: Known[] = [], settle = false): Known | null {
    for (const given of statements) {
      const statement = given as Statement | WiderStatement;
      switch (statement.op) {
        case 'set': {
          const [{ variable, indices }, before, value] = [statement, known.get(statement.variable), valueOf(statement.value, known)];
          forget(known, assignedBy(given));
          if (value && !indices) known.set(variable, value);
          else if (value && before) known.set(variable, before.map((v, i) => (indices!.includes(i) ? value[indices!.indexOf(i)] : v)));
          break;
        }
        case 'if': {
          const holds = settle ? null : valueOf(statement.condition, known);
          forget(known, handedBack(statement.condition));
          const ways = (holds ? [holds[0] ? statement.then : statement.otherwise] : [statement.then, statement.otherwise]).flatMap((way) => follow(way, new Map(known), again, settle) ?? []);
          if (!ways.length) return null;
          known = ways.reduce(both);
          break;
        }
        case 'loop':
          if (settle) count(statement, new Map(known));
          forget(known, assignedBy(given));
          break;
        case 'leave':
          if (statement.how === 'continue') again.push(known);
          return null;
        case 'return': return null;
        default: forget(known, assignedBy(given));
      }
    }
    return known;
  }

  function count(loop: Loop, start: Known) {
    follow(loop.first, start);
    const changed = new Set([...handedBack(loop.condition), ...[...loop.body, ...loop.next].flatMap(assignedBy)]);
    // A loop inside runs in every round, so it knows only what none of them changes.
    const steady = new Map(start);
    forget(steady, changed);
    follow(loop.body, steady, [], true);

    const first = (holds: (variable: Variable) => boolean) => (a: Variable, b: Variable) => Number(holds(b)) - Number(holds(a));
    const inHead = first((variable) => reads(loop.condition, variable));
    const asked = [...changed]
      .filter(({ type: { size } }) => size === 1)
      .sort((a, b) => inHead(a, b) || first((variable) => start.has(variable))(a, b));
    const [begun] = loop.first as Array<Statement | WiderStatement>;
    loop.counter = begun?.op === 'set' ? begun.variable : (asked[0] ?? null);

    let now: Known | null = start;
    for (loop.rounds = 0; now; loop.rounds += 1) {
      if (loop.rounds || !loop.late) {
        if (valueOf(loop.condition, now)?.[0] === 0) break;
        forget(now, handedBack(loop.condition));
      }
      if (loop.rounds === MOST) fail(`Nobody can say beforehand that this loop ends. Let it count from one number in the text to another, in ${MOST.toLocaleString('en-US')} rounds at most`, loop.start);
      const again: Known[] = [];
      const end = follow(loop.body, now, again);
      const ways: Known[] = end ? [...again, end] : again;
      now = ways.length ? follow(loop.next, ways.reduce(both)) : null;
    }
  }

  follow(body, new Map(), [], true);
}

/** Whether an expression reads a variable. */
function reads(part: unknown, variable: Variable): boolean {
  if (typeof part !== 'object' || part === null) return false;
  const node = part as { op?: string; variable?: Variable };
  if (node.op === 'read' && node.variable === variable) return true;
  return Object.entries(part).some(([key, value]) => !/^(?:variable|type|callee|counter|back)$/.test(key) && reads(value, variable));
}
