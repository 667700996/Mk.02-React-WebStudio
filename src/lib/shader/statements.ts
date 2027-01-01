/**
 * # Shader statements
 *
 * Blocks, assignments, `if` and `return`: again the same in both languages. What differs is how a variable is declared, so each front end
 * passes in its own rule for that and shares the rest, scoping included.
 *
 * The subset is the one this site's particles are moved and drawn with, and no more: no loops, no arrays of locals, no matrices. Anything
 * else stops with a `ShaderError` that names the line. A compiler whose output is compared bit by bit may refuse a program; it may not
 * guess at one. (It is not a validator: some of what it accepts, a GPU's compiler would send back.)
 */

import { createExpressions, partOf, type Scope, type Struct } from './expressions.ts';
import { describeType, inGlsl, sameType, type Expr, type Func, type Operator, type Statement, type Type, type Variable } from './ir.ts';
import { createCursor, type Token } from './lexer.ts';

type Dialect = {
  typeNamed: Scope['typeNamed'];
  abstractLiterals: boolean;
  overloads: boolean;
  /** Words the language keeps for itself. */
  reserved: ReadonlySet<string>;
  /** Names the language keeps for itself by their form. */
  kept: RegExp;
  texel: Scope['texel'];
  /** What a wider dialect knows besides: see `fragment.ts`. */
  tokens?: Token[];
  wider?: Scope['wider'];
  /** A statement of its own, or null. */
  statement?(front: Frontend, returns: Type | null): Statement[] | null;
  /** Parses a local declaration into what it does, if anything; null when the next statement is not one. */
  declaration(front: Frontend): Statement[] | null;
};

export type Frontend = ReturnType<typeof createFrontend>;

export function createFrontend(source: string, dialect: Dialect) {
  const cursor = createCursor(source, dialect.tokens, dialect.abstractLiterals ? undefined : inGlsl);
  const scopes: Array<Map<string, Variable | Struct>> = [new Map()];
  const functions = new Map<string, Func[]>();
  /** Those that have been promised, and whose body is still to come. */
  const promised = new Set<Func>();
  /** While a function other than the entry point is read. */
  let helper = false;
  /** Whether the particle buffer has been written, and where it was read in the statement at hand. */
  let stored = false;
  let reads: number[] = [];
  /** The struct that the function being read gives back, once it is declared. */
  let result: string | null = null;
  /** Constants that hold the invocation's own index. */
  const ownIndex = new WeakSet<Variable>();

  const lookup = (name: string) => {
    const found = scopes.findLast((scope) => scope.has(name))?.get(name);
    // Helpers are compiled without the entry point's variables, and without its lanes' masks.
    if (helper && !dialect.wider && found && 'space' in found && found.space !== 'local' && found.space !== 'uniform') {
      cursor.fail(`${name} is out of a helper function's reach here; pass it in`);
    }
    return found;
  };

  const isOwnIndex = (expr: Expr): boolean =>
    expr.op === 'read' ? ownIndex.has(expr.variable) || (expr.variable.space === 'index' && expr.type.size === 1)
      : expr.op === 'swizzle' && expr.of.op === 'read' && expr.of.variable.space === 'index' && expr.indices.length === 1 && expr.indices[0] === 0;

  /** The engines differ in when a write becomes visible, so reading what was written is refused. */
  function checkReads() {
    if (stored && reads.length) cursor.fail('The buffer is read after it was written', reads[0]);
    reads = [];
  }
  const { expression, given, sequence, binary, settle } = createExpressions(cursor, {
    lookup,
    functions,
    typeNamed: dialect.typeNamed,
    abstractLiterals: dialect.abstractLiterals,
    texel: dialect.texel,
    wider: dialect.wider,
    // Another particle's element may or may not have been updated yet: a race, on the GPU as well.
    element({ index, start }) {
      if (!isOwnIndex(index)) cursor.fail('An invocation may only touch its own particle', start);
      reads.push(start);
    },
  });

  const define = (name: string, entry: Variable | Struct) => {
    const scope = scopes[scopes.length - 1];
    if (scope.has(name)) cursor.fail(`${name} is declared twice`);
    if (dialect.reserved.has(name) || (scopes.length > 1 && dialect.kept.test(name))) cursor.fail(`${name} is a word the language keeps for itself`);
    scope.set(name, entry);
  };

  const local = (name: string, type: Type, constant: boolean): Variable => ({ name, type, space: 'local', offset: 0, constant });

  /** Finishes `= value;` for a new variable; the value's type decides when `type` is null. */
  function initialise(name: string, declared: Type | null, constant: boolean, start: number): Statement {
    cursor.expect('=');
    const value = settle(expression(), declared?.scalar);
    if (declared && !sameType(declared, value.type)) {
      cursor.fail(`${name} is ${describeType(declared)}, its value ${describeType(value.type)}`, value.start);
    }
    cursor.expect(';');
    checkReads();
    const variable = local(name, value.type, constant);
    if (constant && isOwnIndex(value)) ownIndex.add(variable);
    define(name, variable); // Only now: the initialiser cannot see the name it initialises.
    return { start, end: cursor.last, op: 'set', variable, indices: null, value };
  }

  /** `end`: what the assignment ends with, if that is a part of it. In the wider dialect `i++` is one as well. */
  function assignment(end = ';'): Statement {
    const { start } = cursor.token;
    const counts = () => dialect.wider && (cursor.is('++') || cursor.is('--'));
    const before = counts() && cursor.next().text;
    let target = expression();
    let { of: place, indices } = partOf(target);
    if (!dialect.wider && target.op === 'swizzle' && target.of !== place) cursor.fail('Part of a part cannot be assigned to here', start);
    if (!dialect.wider?.replace(target, target) && place.op !== 'read' && place.op !== 'element') return cursor.fail('This cannot be assigned to', start);

    const counted = before || (counts() && cursor.next().text);
    const operator = counted ? `${counted[0]}=` : cursor.next().text;
    if (place.op === 'element' && operator === '=') reads.pop(); // The target itself is written, not read.
    if (!/^(?:[-+*/%&|^]|<<|>>)?=$/.test(operator) || (operator === '%=' && !dialect.wider)) cursor.fail(`Expected an assignment, found ${operator}`, cursor.last - operator.length);
    const { scalar } = target.type;
    if (counted && scalar === 'bool') cursor.fail('bool cannot be counted', start);
    const right: Expr = counted ? { start, end: cursor.last, op: 'const', type: { scalar, size: 1 }, value: [1] } : given();
    let value = operator === '=' ? settle(right, target.type.scalar) : binary(operator.slice(0, -1) as Operator, target, right);
    if (!sameType(value.type, target.type)) cursor.fail(`Cannot store ${describeType(value.type)} in ${describeType(target.type)}`, right.start);
    const replaced = dialect.wider?.replace(target, value);
    if (replaced) {
      ({ target, value } = replaced);
      ({ of: place, indices } = partOf(target));
    }
    if (place.op !== 'read' && place.op !== 'element') return cursor.fail('This cannot be assigned to', start);
    if (place.variable.constant) cursor.fail(`${place.variable.name} cannot be changed`, start);
    if (end) cursor.expect(end);
    checkReads();
    const span = { start, end: cursor.last };

    if (place.op === 'element') {
      if (indices) cursor.fail('A buffer element is written whole here', start);
      stored = true;
      return { ...span, op: 'store', variable: place.variable, index: place.index, value };
    }
    if (indices && new Set(indices).size !== indices.length) cursor.fail('A component is written twice', start);
    return { ...span, op: 'set', variable: place.variable, indices, value };
  }

  const statement = (returns: Type | null) => cursor.within(() => oneOf(returns));

  function oneOf(returns: Type | null): Statement[] {
    const { start } = cursor.token;
    const wider = dialect.statement?.(frontend, returns);
    if (wider) return wider;
    if (cursor.accept('if')) {
      const condition = sequence();
      if (condition.type.scalar !== 'bool' || condition.type.size !== 1) cursor.fail('A condition must be a bool', condition.start);
      checkReads();
      const end = cursor.last;
      const body = () => (dialect.statement && !cursor.is('{') ? enclosed(returns) : block(returns));
      const then = body();
      let otherwise: Statement[] = [];
      if (cursor.accept('else')) otherwise = cursor.is('if') ? statement(returns) : body();
      return [{ start, end, op: 'if', condition, then, otherwise }];
    }
    if (cursor.accept('return')) {
      // A struct of outputs has been filled in field by field: returning it does nothing more.
      const value = cursor.is(';') || (result && cursor.accept(result)) ? null : settle(sequence(), returns?.scalar);
      if (value ? !returns || !sameType(value.type, returns) : returns) {
        cursor.fail(`This function returns ${returns ? describeType(returns) : 'nothing'}`, start);
      }
      cursor.expect(';');
      checkReads();
      return [{ start, end: cursor.last, op: 'return', value }];
    }
    return dialect.declaration(frontend) ?? [assignment()];
  }

  function block(returns: Type | null, scope = new Map<string, Variable | Struct>()): Statement[] {
    const body: Statement[] = [];
    cursor.expect('{');
    scopes.push(scope);
    while (!cursor.accept('}')) body.push(...statement(returns));
    scopes.pop();
    return body;
  }

  /** One statement without braces, in a scope of its own all the same. */
  function enclosed(returns: Type | null): Statement[] {
    scopes.push(new Map());
    const body = statement(returns);
    scopes.pop();
    return body;
  }

  /** Names the struct whose fields are the entry point's outputs. */
  const giveBack = (name: string, fields: Struct) => {
    define(name, fields);
    result = name;
  };

  const namesake = (name: string, params: Variable[]) =>
    functions.get(name)?.find((other) => other.params.length === params.length && other.params.every((param, i) => sameType(param.type, params[i].type)));
  const checkPromise = (func: Func, params: Variable[], returns: Type | null, start: number) => {
    const [now, then] = [returns, func.returns].map((each) => (each ? describeType(each) : 'nothing'));
    if (now !== then) cursor.fail(`${func.name} was to return ${then}`, start);
    const otherwise = params.some(({ handed }, i) => handed !== func.params[i].handed);
    if (otherwise) cursor.fail(`${func.name} was to be handed its arguments in another way: in, out or inout`, start);
  };

  /** `float f(float);`: from here on it can be called, though its body comes later. Whoever allows this has to see to it that it does come. */
  function promise(name: string, params: Variable[], returns: Type | null, start: number) {
    const known = namesake(name, params);
    if (known) return checkPromise(known, params, returns, start);
    const func: Func = { name, params, returns, body: [], start, end: cursor.last };
    promised.add(func);
    functions.set(name, [...(functions.get(name) ?? []), func]);
  }

  /**
   * Parses a body with its parameters in scope and registers the function, so later ones may call it. `names`: what the body can call
   * them, when that is not simply their names.
   */
  function defineFunction(
    name: string, params: Variable[], returns: Type | null, start: number, entry: boolean,
    names: Array<[string, Variable | Struct]> = params.flatMap((param) => (param.name ? [[param.name, param]] : [])),
  ): Func {
    const known = dialect.overloads ? namesake(name, params) : functions.get(name)?.[0];
    if (known && !promised.has(known)) cursor.fail(`${name} is declared twice`, start);
    if (known) checkPromise(known, params, returns, start);
    helper = !entry;
    result = null;
    const body = block(returns, new Map(names)); // One scope for both: a body cannot declare its parameters again.
    helper = false;
    if (returns && !returnsAlways(body)) cursor.fail(`${name} must end by returning a value`, start);
    const func: Func = { name, params, returns, body, start, end: cursor.last };
    // Whoever called it before has to find the body as well.
    if (known) promised.delete(Object.assign(known, func));
    else functions.set(name, [...(functions.get(name) ?? []), func]);
    return known ?? func;
  }

  /** Whether no path through a block comes to its end. */
  const returnsAlways = (body: Statement[]): boolean => {
    const last = body.at(-1);
    return last?.op === 'return' || (!!dialect.wider && last?.op === 'if' && returnsAlways(last.then) && returnsAlways(last.otherwise));
  };

  const frontend = { cursor, functions, promised, define, promise, defineFunction, giveBack, initialise, local, expression, given, sequence, settle, assignment, block, enclosed, scopes };
  return frontend;
}
