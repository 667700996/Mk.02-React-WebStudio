/**
 * # From functions to graphs
 *
 * Goes through a function as if it ran, with values that are not known yet. A function that is called is put in where the call stands, so
 * that one graph is left. Whatever a program must not do becomes a way of its own that ends there, in front of the operation.
 *
 * Here it is also decided what makes no sense, and said in words where it stands.
 */

import { orTooDeep, TextError, type Span } from '../../ground/text/reading.ts';
import { parse } from '../language/parse.ts';
import { isSigned, NUMBERS, widthOf, type Expression, type NumberType, type Operator, type Routine, type Statement, type Type } from '../language/syntax.ts';
import { createDraft, type Draft, type Spot, type Variable } from './draft.ts';
import type { Graph, Op } from './graph.ts';

type Scope = { names: Map<string, Variable>; outer: Scope | null };
type Value = { id: number; type: Type };
/** Where `break`, `continue`, `leave` and `return` lead. If there is no `done`, an answer is given right there. */
type Around = { places: ReadonlyMap<string, Spot[]>; out: Spot[] | null; again: Spot[] | null; done: { arrivals: Spot[]; answer: Variable } | null; result: Type };

const ARITHMETIC: Partial<Record<Operator, [plain: Op, signed: Op]>> = {
  '+': ['add', 'add'], '-': ['sub', 'sub'], '*': ['mul', 'mul'], '/': ['div', 'sdiv'], '%': ['mod', 'smod'],
  '&': ['and', 'and'], '|': ['or', 'or'], '^': ['xor', 'xor'], '<<': ['shl', 'shl'], '>>': ['shr', 'sshr'],
};
/** What is built in, and what each takes. */
const BUILT_IN: Record<string, string> = { min: 'a, b', max: 'a, b', abs: 'x', clz: 'x', ctz: 'x', popcount: 'x', rotl: 'x, by' };
const COUNTING: Record<string, Op> = { clz: 'above', ctz: 'below', popcount: 'ones' };

const fail = (message: string, span: Span): never => {
  throw new TextError(message, span);
};
const isType = (name: string) => name === 'bool' || (NUMBERS as readonly string[]).includes(name);
const inner = (outer: Scope | null): Scope => ({ names: new Map(), outer });
const find = (scope: Scope, name: string, site: Span): Variable => {
  for (let at: Scope | null = scope; at; at = at.outer) if (at.names.has(name)) return at.names.get(name)!;
  return fail(`Nothing is called ${name} here.`, site);
};

/** Everything that is given a new value somewhere in there. */
const changedIn = (body: readonly Statement[]): string[] => body.flatMap((each) => {
  switch (each.kind) {
    case 'set': return [each.name];
    case 'if': return [...changedIn(each.yes), ...changedIn(each.no)];
    case 'while':
    case 'block':
    case 'for': return changedIn(each.body);
    default: return [];
  }
});

/** What a number is of which nobody says: the type of the answer, or of the first number that goes in. */
const usualType = ({ result, inputs }: Routine): NumberType => [result, ...inputs.map(({ type }) => type)].find((type) => type !== 'bool') ?? 'i32';

/** The graph of the last function of a text. */
export function build(text: string): Graph {
  const routines = parse(text);
  const last = routines.at(-1);
  if (!last) return fail('There is no function here. One looks like this: fn twice(x: i32) -> i32 { return 2 * x; }', { at: 0, end: 0 });
  routines.forEach((routine, i) => {
    if (routines.findIndex(({ name }) => name === routine.name) !== i) fail(`There are two functions called ${routine.name}.`, routine);
    if (BUILT_IN[routine.name] || isType(routine.name)) fail(`${routine.name} is the name of something that is built in.`, routine);
  });
  return orTooDeep(() => {
    const draft = createDraft(last.name, last.result);
    draft.begin(last);
    const scope = inner(null);
    for (const input of last.inputs) {
      const variable = declare(draft, scope, { ...input, canChange: false }, input);
      draft.write(variable, draft.input(variable, input));
    }
    createWriter(draft, routines, usualType(last), [last.name]).body(last, scope, { places: new Map(), out: null, again: null, done: null, result: last.result });
    return draft.graph;
  }, () => last);
}

/** The graph of an expression over these inputs, as the optimiser's rules are made of. A division in there never stops anything. */
export function buildExpression(expression: Expression, inputs: readonly { name: string; type: Type }[], wanted: Type | null, usual: NumberType): Graph {
  const draft = createDraft('', 'bool');
  draft.begin(expression);
  const scope = inner(null);
  for (const input of inputs) {
    const variable = { ...input, canChange: false };
    draft.write(declare(draft, scope, variable, expression), draft.input(variable, expression));
  }
  const { id, type } = createWriter(draft, [], usual, null).value(expression, scope, wanted);
  draft.end({ kind: 'give', value: id });
  return { ...draft.graph, result: type };
}

function declare(draft: Draft, scope: Scope, { name, type, canChange }: Variable, site: Span): Variable {
  if (scope.names.has(name)) fail(`There is something called ${name} already.`, site);
  const variable = { name, type, canChange };
  scope.names.set(name, variable);
  return variable;
}

/**
 * Writes what the statements and expressions of one function say into a graph. A number that could be of any type is of the `usual` one.
 * `calls` are the functions that it is being put into, and itself, or null for an expression that stands alone. In one of those nothing stops.
 */
function createWriter(draft: Draft, routines: readonly Routine[], usual: NumberType, calls: readonly string[] | null) {
  const { make, number, read, write } = draft;

  /** Goes no further unless this holds. */
  function demand(condition: number, site: Span) {
    const [yes, no] = draft.fork(condition, site);
    draft.turn(no);
    draft.end({ kind: 'stop' });
    draft.turn(yes);
  }

  // Expressions

  /** The type that an expression has of itself, or null if it is made of numbers that would fit several. */
  function typeOf(expression: Expression, scope: Scope): Type | null {
    switch (expression.kind) {
      case 'number': return null;
      case 'truth':
      case 'not': return 'bool';
      case 'name': return find(scope, expression.name, expression).type;
      case 'minus':
      case 'flip': return typeOf(expression.of, scope);
      case 'if': return typeOf(expression.yes, scope) ?? typeOf(expression.no, scope);
      case 'binary': return ARITHMETIC[expression.operator] ? sharedType(expression, scope) : 'bool';
      case 'call': {
        const { name, inputs } = expression;
        if (isType(name)) return name as Type;
        const routine = routines.find((each) => each.name === name);
        return routine ? routine.result : inputs.length ? typeOf(inputs[0], scope) ?? (inputs[1] ? typeOf(inputs[1], scope) : null) : null;
      }
    }
  }
  const sharedType = ({ left, right }: Extract<Expression, { kind: 'binary' }>, scope: Scope) => typeOf(left, scope) ?? typeOf(right, scope);

  /** What an expression comes to. `wanted` is the type that is needed there, if only one will do. */
  function value(expression: Expression, scope: Scope, wanted: Type | null = null): Value {
    const found = work(expression, scope, wanted);
    if (!wanted || found.type === wanted) return found;
    return fail(`${wanted} is needed here, and this is ${found.type}. ${wanted === 'bool' ? 'Compare it with something.' : `${wanted}(…) makes one of it.`}`, expression);
  }
  const truth = (expression: Expression, scope: Scope) => value(expression, scope, 'bool').id;
  function numeric(expression: Expression, scope: Scope, wanted: Type | null): Value {
    const found = value(expression, scope, wanted === 'bool' ? null : wanted);
    return found.type === 'bool' ? fail('A number is needed here, and this is yes or no.', expression) : found;
  }

  function literal(size: bigint, span: Span, wanted: Type | null): Value {
    const type = wanted ?? usual;
    if (type === 'bool') return fail('Yes or no is needed here, and this is a number. Compare it with something.', span);
    const most = 1n << BigInt(widthOf(type) - (isSigned(type) ? 1 : 0));
    if (size >= most || size < (isSigned(type) ? -most : 0n)) fail(`${size} does not fit into ${type}.`, span);
    return { id: number(size, type, span), type };
  }

  function work(expression: Expression, scope: Scope, wanted: Type | null): Value {
    switch (expression.kind) {
      case 'number': return literal(expression.value, expression, wanted);
      case 'truth': return { id: number(expression.value ? 1n : 0n, 'bool', expression), type: 'bool' };
      case 'name': {
        const variable = find(scope, expression.name, expression);
        return { id: read(variable), type: variable.type };
      }
      case 'not': return { id: make('not', 'bool', [truth(expression.of, scope)], expression), type: 'bool' };
      case 'minus': {
        if (expression.of.kind === 'number') return literal(-expression.of.value, expression, wanted);
        const { id, type } = numeric(expression.of, scope, wanted);
        return { id: make('sub', type, [number(0n, type, expression), id], expression), type };
      }
      case 'flip': {
        const { id, type } = numeric(expression.of, scope, wanted);
        return { id: make('xor', type, [id, number(-1n, type, expression)], expression), type };
      }
      case 'if': {
        const type = wanted ?? typeOf(expression, scope) ?? usual;
        return either(truth(expression.condition, scope), type, [expression.yes, expression.no], scope, expression);
      }
      case 'call': return call(expression, scope, wanted);
      case 'binary': return binary(expression, scope, wanted);
    }
  }

  /** Whether everything can end on the way to this value, because of a division or within another function. */
  function canStop(expression: Expression): boolean {
    if (!calls) return false;
    switch (expression.kind) {
      case 'minus':
      case 'flip':
      case 'not': return canStop(expression.of);
      case 'if': return [expression.condition, expression.yes, expression.no].some(canStop);
      case 'call': return !(BUILT_IN[expression.name] || isType(expression.name)) || expression.inputs.some(canStop);
      case 'binary': {
        const { operator, left, right } = expression;
        return ((operator === '/' || operator === '%') && !(right.kind === 'number' && right.value)) || canStop(left) || canStop(right);
      }
      default: return false;
    }
  }

  /** One of two values. If nothing can stop on the way to them both are worked out, and otherwise only the one that is needed. */
  function either(condition: number, type: Type, sides: readonly Expression[], scope: Scope, site: Span): Value {
    if (!sides.some(canStop)) return { id: make('choose', type, [condition, ...sides.map((side) => value(side, scope, type).id)], site), type };
    const answer: Variable = { name: 'either', type, canChange: false };
    draft.join(draft.fork(condition, site).map((way, i) => {
      draft.turn(way);
      write(answer, value(sides[i], scope, type).id);
      return draft.here()!;
    }), site);
    return { id: read(answer), type };
  }

  function binary(expression: Extract<Expression, { kind: 'binary' }>, scope: Scope, wanted: Type | null): Value {
    const { operator, left, right } = expression;
    if (operator === 'and' || operator === 'or') {
      const first = truth(left, scope);
      if (!canStop(right)) return { id: make(operator, 'bool', [first, truth(right, scope)], expression), type: 'bool' };
      const settled: Expression = { kind: 'truth', value: operator === 'or', at: left.at, end: left.end };
      return either(first, 'bool', operator === 'and' ? [right, settled] : [settled, right], scope, expression);
    }
    const ops = ARITHMETIC[operator];
    if (ops) {
      const { id: a, type } = numeric(left, scope, sharedType(expression, scope) ?? wanted);
      const { id: b } = value(right, scope, type);
      if (calls && (operator === '/' || operator === '%') && !(right.kind === 'number' && right.value)) {
        demand(make('not', 'bool', [make('eq', 'bool', [b, number(0n, type, right)], right)], right), right);
      }
      return { id: make(ops[isSigned(type) ? 1 : 0], type, [a, b], expression), type };
    }
    const { id: a, type } = value(left, scope, sharedType(expression, scope));
    const { id: b } = value(right, scope, type);
    const compared = (op: Op, inputs: number[]) => make(op, 'bool', inputs, expression);
    if (operator === '==' || operator === '!=') {
      const same = compared('eq', [a, b]);
      return { id: operator === '==' ? same : compared('not', [same]), type: 'bool' };
    }
    if (type === 'bool') fail('Yes and no have no order. They can be the same or not.', expression);
    const less = isSigned(type) ? 'sless' : 'less';
    // “At most” is “not more”.
    const isTurned = operator === '>' || operator === '<=';
    const first = compared(less, isTurned ? [b, a] : [a, b]);
    return { id: operator === '<' || operator === '>' ? first : compared('not', [first]), type: 'bool' };
  }

  function call(expression: Extract<Expression, { kind: 'call' }>, scope: Scope, wanted: Type | null): Value {
    const { name, inputs } = expression;
    const takes = (count: number, what: string) => {
      if (inputs.length !== count) fail(`Write ${name}(${what}).`, expression);
    };
    if (isType(name)) {
      takes(1, 'x');
      return turned(value(inputs[0], scope, inputs[0].kind === 'number' && name !== 'bool' ? name as Type : null), name as Type, expression);
    }
    if (BUILT_IN[name]) {
      takes(BUILT_IN[name].split(', ').length, BUILT_IN[name]);
      const { id: x, type } = numeric(inputs[0], scope, typeOf(expression, scope) ?? wanted);
      const made = (op: Op, to: Type, from: number[]) => make(op, to, from, expression);
      if (COUNTING[name]) return { id: made(COUNTING[name], type, [x]), type };
      const less = isSigned(type) ? 'sless' : 'less';
      if (name === 'abs') return { id: made('choose', type, [made(less, 'bool', [x, number(0n, type, expression)]), made('sub', type, [number(0n, type, expression), x]), x]), type };
      const { id: y } = value(inputs[1], scope, type);
      if (name === 'rotl') return { id: made('or', type, [made('shl', type, [x, y]), made('shr', type, [x, made('sub', type, [number(0n, type, expression), y])])]), type };
      return { id: made('choose', type, [made(less, 'bool', [x, y]), ...(name === 'min' ? [x, y] : [y, x])]), type };
    }
    const routine = routines.find((each) => each.name === name) ?? fail(`There is no function called ${name}.`, expression);
    if (calls!.includes(name)) fail(`${name} calls itself, and a function that is put in where it is called cannot do that. A loop can.`, expression);
    takes(routine.inputs.length, routine.inputs.map((each) => each.name).join(', '));
    const own = inner(null);
    const given = inputs.map((each, i) => value(each, scope, routine.inputs[i].type).id);
    routine.inputs.forEach((each, i) => write(declare(draft, own, { ...each, canChange: false }, each), given[i]));
    const done = { arrivals: [] as Spot[], answer: { name, type: routine.result, canChange: false } };
    createWriter(draft, routines, usualType(routine), [...calls!, name]).body(routine, own, { places: new Map(), out: null, again: null, done, result: routine.result });
    draft.join(done.arrivals, expression);
    if (!draft.here()) fail(`${name} never gives an answer.`, expression);
    return { id: read(done.answer), type: routine.result };
  }

  /** The same number in another type, as far as it fits. */
  function turned({ id, type }: Value, to: Type, site: Span): Value {
    if (type === to) return { id, type };
    if (to === 'bool') return { id: make('not', to, [make('eq', to, [id, number(0n, type, site)], site)], site), type: to };
    const change = widthOf(to) - widthOf(type);
    // Between a number with a sign and one without, the bits stay what they are. Only how they are read is another matter.
    return { id: make(change < 0 ? 'low' : isSigned(type) ? 'swide' : 'wide', to, [id], site), type: to };
  }

  // Statements

  function body(routine: Routine, scope: Scope, around: Around) {
    block(routine.body, scope, around);
    if (draft.here()) fail(`${routine.name} can come to its end without an answer. Say what to return there.`, { at: routine.end - 1, end: routine.end });
  }

  function block(statements: readonly Statement[], outer: Scope, around: Around) {
    const scope = inner(outer);
    for (const statement of statements) {
      if (!draft.here()) fail('Nothing ever comes here.', statement);
      one(statement, scope, around);
    }
  }

  function one(statement: Statement, scope: Scope, around: Around) {
    switch (statement.kind) {
      case 'let': {
        const { id, type } = value(statement.value, scope, statement.type);
        return write(declare(draft, scope, { name: statement.name, type, canChange: statement.canChange }, statement), id);
      }
      case 'set': {
        const variable = find(scope, statement.name, statement);
        if (!variable.canChange) fail(`${variable.name} keeps its value. What is to change is given with “var”.`, statement);
        return write(variable, value(statement.value, scope, variable.type).id);
      }
      case 'check': return demand(truth(statement.condition, scope), statement);
      case 'stop': return draft.end({ kind: 'stop' });
      case 'return': {
        const { id } = value(statement.value, scope, around.result);
        if (!around.done) return draft.end({ kind: 'give', value: id });
        write(around.done.answer, id);
        return leave(around.done.arrivals);
      }
      case 'break':
      case 'continue': return leave((statement.kind === 'break' ? around.out : around.again) ?? fail('There is no loop around this.', statement));
      case 'leave': return leave(around.places.get(statement.name) ?? fail(`No block around this is called ${statement.name}.`, statement));
      case 'block': {
        const ends: Spot[] = [];
        block(statement.body, scope, { ...around, places: new Map(around.places).set(statement.name, ends) });
        if (draft.here()) leave(ends);
        return draft.join(ends, statement);
      }
      case 'if': {
        const sides = [statement.yes, statement.no];
        const ends = draft.fork(truth(statement.condition, scope), statement).flatMap((way, i) => {
          draft.turn(way);
          block(sides[i], scope, around);
          return draft.here() ?? [];
        });
        return draft.join(ends, statement);
      }
      case 'while': return loop(statement, scope, around, null);
      case 'for': {
        const type = typeOf(statement.from, scope) ?? typeOf(statement.to, scope) ?? usual;
        const from = numeric(statement.from, scope, type);
        const to = numeric(statement.to, scope, type);
        const own = inner(scope);
        const counter = declare(draft, own, { name: statement.name, type, canChange: false }, statement);
        write(counter, from.id);
        return loop({ ...statement, condition: null }, own, around, { counter, to: to.id });
      }
    }
  }

  function leave(arrivals: Spot[]) {
    arrivals.push(draft.here()!);
    draft.turn(null);
  }

  /** Goes round as long as the condition holds, or until a counter has come to its end. */
  function loop(
    { body: round, condition, ...site }: { body: Statement[]; condition: Expression | null } & Span,
    scope: Scope, around: Around, count: { counter: Variable; to: number } | null,
  ) {
    const changed = new Set(changedIn(round).map((name) => {
      for (let at: Scope | null = scope; at; at = at.outer) if (at.names.has(name)) return at.names.get(name);
      return undefined;
    }));
    const close = draft.loop(site, (variable) => variable === count?.counter || changed.has(variable));
    const [out, again]: Spot[][] = [[], []];
    // A loop that goes on as long as “true” is true can only be left from within.
    if (count || !(condition!.kind === 'truth' && condition!.value)) {
      const goes = count ? make(isSigned(count.counter.type) ? 'sless' : 'less', 'bool', [read(count.counter), count.to], site) : truth(condition!, scope);
      const [yes, no] = draft.fork(goes, condition ?? site);
      out.push(no);
      draft.turn(yes);
    }
    block(round, scope, { ...around, out, again });
    if (draft.here()) leave(again);
    draft.join(again, site);
    if (count && draft.here()) write(count.counter, make('add', count.counter.type, [read(count.counter), number(1n, count.counter.type, site)], site));
    close(draft.here() ? [draft.here()!] : []);
    draft.join(out, site);
  }

  return { value, body };
}
