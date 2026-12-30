/**
 * # Symbolic run
 *
 * Runs a shader on names instead of numbers. Every input stays unknown, each operation becomes a
 * node of an expression graph (see `graph.ts`), and where the program would decide between two ways
 * it takes both and lets the undecided condition select. What comes out is the whole program as four
 * expressions in its inputs, true for every particle at once.
 */

import type { Graph } from './graph.ts';
import type { Expr, Shader, Statement, Variable } from './ir.ts';

/** What the shader is given, one number at a time: the name of a uniform's component. */
export type InputName = (uniform: Variable, component: number) => string;

/** The names of a particle's own numbers, and of its position in the buffer. */
export const STATE = ['x', 'y', 'age', 'seed'];
export const INDEX = 'index';

type Values = readonly number[];
type World = {
  variables: Map<Variable, Values>;
  state: Values;
  /** Whether the function has returned by now, as a node, and what. */
  gone: number;
  returned: Values;
};

export type Meaning = {
  /** The nodes that hold the particle's new state. */
  roots: number[];
  /** For each node that a statement computed, the end of the first that did. */
  origin: Map<number, number>;
};

/** Adds what `shader` computes to `graph`. It must be one that moves particles. */
export function meaning(shader: Shader, graph: Graph, nameOf: InputName): Meaning {
  if (shader.stage !== 'update') throw new RangeError('Only shaders that move particles are followed');
  const index = graph.input(INDEX, 'u32');
  const state = STATE.map((name) => graph.input(name, 'f32'));
  const origin = new Map<number, number>();
  const never = graph.constant(0, 'bool');
  const always = graph.constant(1, 'bool');
  let world: World = { variables: new Map(), state, gone: never, returned: [] };

  function read(variable: Variable): Values {
    const value = world.variables.get(variable);
    if (value) return value;
    const { scalar, size } = variable.type;
    if (variable.space === 'input') return state;
    if (variable.space === 'index') return [graph.convert(index, scalar), ...Array<number>(size - 1).fill(graph.constant(0, scalar))];
    return Array.from({ length: size }, (_, k) => (variable.space === 'uniform' ? graph.input(nameOf(variable, k), scalar) : graph.constant(0, scalar)));
  }

  function evaluate(expr: Expr): Values {
    switch (expr.op) {
      case 'const': return expr.value.map((value) => graph.constant(value, expr.type.scalar));
      case 'read': return read(expr.variable);
      case 'element':
        if (evaluate(expr.index)[0] !== index) throw new RangeError('A particle may only read itself');
        return state;
      case 'texel': throw new RangeError('A shader that moves particles reads no texture');
      case 'swizzle': {
        const of = evaluate(expr.of);
        return expr.indices.map((i) => of[i]);
      }
      case 'negate': return evaluate(expr.of).map(graph.negate);
      case 'not': return evaluate(expr.of).map(graph.not);
      case 'convert': return evaluate(expr.of).map((value) => graph.convert(value, expr.type.scalar));
      case 'binary': {
        const [left, right] = [evaluate(expr.left), evaluate(expr.right)];
        return left.map((a, k) => graph.binary(expr.operator, a, right[k]));
      }
      case 'construct': return expr.parts.flatMap(evaluate);
      case 'call': return invoke(expr.callee.body, expr.callee.params, expr.args.map(evaluate));
      case 'builtin': {
        const args = expr.args.map(evaluate);
        if (expr.name === 'any') return [graph.any([...args[0]])];
        const dot = (p: Values, q: Values) => p.map((a, k) => graph.binary('*', a, q[k])).reduce((sum, product) => graph.binary('+', sum, product));
        if (expr.name === 'dot') return [dot(args[0], args[1])];
        if (expr.name === 'length') return [graph.functions.sqrt(dot(args[0], args[0]))];
        const apply = graph.functions[expr.name] as (...parts: number[]) => number;
        return args[0].map((_, k) => apply(...args.map((arg) => arg[k])));
      }
    }
  }

  function invoke(body: Statement[], params: Variable[], args: Values[]): Values {
    params.forEach((param, i) => param.space === 'local' && world.variables.set(param, args[i]));
    const { gone, returned } = world;
    Object.assign(world, { gone: never, returned: [] });
    run(body);
    const value = world.returned;
    Object.assign(world, { gone, returned });
    return value;
  }

  const either = (condition: number, yes: Values, no: Values) => yes.map((value, k) => graph.select(condition, value, no[k]));
  /** The same where one side may have nothing to say, because nobody will ask. */
  const whichever = (condition: number, yes: Values, no: Values) => (yes.length && no.length ? either(condition, yes, no) : yes.length ? yes : no);

  /** Runs both ways of a branch from the same world, and joins what came of them. */
  function branch(condition: number, ways: [Statement[], Statement[]]) {
    const before = world;
    const [yes, no] = ways.map((way) => {
      world = { ...before, variables: new Map(before.variables) };
      run(way);
      return world;
    });
    const variables: World['variables'] = new Map();
    for (const [variable, a] of yes.variables) {
      const b = no.variables.get(variable);
      if (!b) continue; // Declared on one side only, it is out of scope by now.
      // After a `return`, a side has no use for its variables any more.
      variables.set(variable, a === b || no.gone === always ? a : yes.gone === always ? b : either(condition, a, b));
    }
    world = {
      variables,
      state: either(condition, yes.state, no.state),
      gone: graph.select(condition, yes.gone, no.gone),
      returned: whichever(condition, yes.returned, no.returned),
    };
  }

  /** What leaves the shader is set only if it has not returned before. */
  const leave = (value: Values) => (world.state = either(world.gone, world.state, value));

  function run(statements: Statement[]) {
    for (const statement of statements) {
      /** Notes that all of this was first computed here, as far as it was not computed before. */
      const trail = (ids: Values): void => ids.forEach((id) => {
        if (origin.has(id)) return;
        origin.set(id, statement.end);
        trail(graph.nodes[id].args);
      });
      switch (statement.op) {
        case 'set': {
          const value = evaluate(statement.value);
          const whole = [...(statement.indices ? read(statement.variable) : value)];
          statement.indices?.forEach((component, i) => (whole[component] = value[i]));
          world.variables.set(statement.variable, whole);
          if (statement.variable.space === 'output') leave(whole);
          trail(value);
          break;
        }
        case 'store': {
          if (evaluate(statement.index)[0] !== index) throw new RangeError('A particle may only write itself');
          const value = evaluate(statement.value); // First: a call inside may leave another world behind.
          leave(value);
          trail(value);
          break;
        }
        case 'return': {
          const value = statement.value ? evaluate(statement.value) : [];
          trail(value);
          // Whoever has returned already returned something else.
          world.returned = whichever(world.gone, world.returned, value);
          world.gone = always;
          return;
        }
        case 'if': {
          const [condition] = evaluate(statement.condition);
          trail([condition]);
          branch(condition, [statement.then, statement.otherwise]);
        }
      }
    }
  }

  run(shader.entry.body);
  return { roots: [...world.state], origin };
}
