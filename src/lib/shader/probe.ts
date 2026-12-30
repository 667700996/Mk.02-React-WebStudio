/**
 * # Probe
 *
 * Makes a new shader out of an old one: the same program, cut off at one statement, whose result is
 * the number that statement gave. A statement in a helper runs several times over, once for each way
 * the program comes to it, so the cut follows the calls: a copy of `main` that ends in the middle of
 * a copy of `curl` that ends in a copy of `snoise`. Whatever is not on the way stays as it was.
 *
 * The result has two parts. The first is the number, as a float. The second is 1 if the program got
 * there at all, and 0 if an `if`, an early `return`, or an `&&` that knew its answer led it past.
 *
 * The probe stands in for one particle wherever it runs, so that particle's number, on which its
 * rebirth depends, becomes a uniform.
 */

import type { Trace } from './interpret.ts';
import { type, type Expr, type Func, type Shader, type Statement, type Variable } from './ir.ts';
import { rewriteStatements } from './rewrite.ts';

type CallExpr = Extract<Expr, { op: 'call' }>;

/** One step of one way through the program. It outlives the trace it was taken from. */
export type Target = {
  /** The calls that lead to it, outermost first. */
  path: CallExpr[];
  statement: Statement;
};

/** Where in the program an event of a trace happened, if it was a statement. */
export function targetOf(trace: Trace, event: number): Target {
  const path: CallExpr[] = [];
  for (let call = trace.call[event]; trace.calls[call]?.parent >= 0; call = trace.calls[call].parent) {
    const made = trace.nodes.findIndex((node, i) => node.op === 'call' && trace.call[trace.inputs[i][0]] === call);
    path.unshift(trace.nodes[made] as CallExpr);
  }
  return { path, statement: trace.nodes[event] as Statement };
}

const F32 = type('f32');
const PAIR = type('f32', 2);
const nowhere = { start: 0, end: 0 };
const constant = (value: number[]): Expr => ({ ...nowhere, op: 'const', type: type('f32', value.length), value });
const MISSED = constant([0, 0]);

/** Component `component` of a value as a float, with the 1 that says it was reached. */
function reading(of: Expr, component: number): Expr {
  const one: Expr = of.type.size === 1 ? of : { ...nowhere, op: 'swizzle', type: type(of.type.scalar), of, indices: [Math.min(component, of.type.size - 1)] };
  const number: Expr = one.type.scalar === 'f32' ? one : { ...nowhere, op: 'convert', type: F32, of: one };
  return { ...nowhere, op: 'construct', type: PAIR, parts: [number, constant([1])] };
}

const contains = (node: unknown, wanted: object): boolean =>
  node === wanted || (Array.isArray(node) ? node.some((part) => contains(part, wanted))
    : !!node && typeof node === 'object' && 'op' in node && Object.entries(node).some(([key, part]) => key !== 'callee' && key !== 'variable' && contains(part, wanted)));

/** The left sides of `&&` and `||` that decide whether `wanted` is evaluated at all, outermost first. */
function guards(node: Expr, wanted: object): Expr[] {
  if (node === wanted) return [];
  const parts = node.op === 'binary' ? [node.left, node.right] : node.op === 'builtin' || node.op === 'call' ? node.args : node.op === 'construct' ? node.parts : 'of' in node ? [node.of] : [];
  const holder = parts.find((part) => contains(part, wanted));
  if (!holder) return [];
  const inside = guards(holder, wanted);
  if (node.op !== 'binary' || holder !== node.right || (node.operator !== '&&' && node.operator !== '||')) return inside;
  return [node.operator === '&&' ? node.left : { ...nowhere, op: 'not', type: node.left.type, of: node.left }, ...inside];
}

const storeAt = (index: Expr, statements: Statement[]): Statement[] => statements.map((each) =>
  each.op === 'store' ? { ...each, index } : each.op === 'if' ? { ...each, then: storeAt(index, each.then), otherwise: storeAt(index, each.otherwise) } : each);

/** The uniform that holds the number of the particle a probe stands in for. */
export const OWN_INDEX = 'own.index';

/** A copy of `shader` that computes component `component` of what `target` gives, and nothing after it. */
export function probe(shader: Shader, { path, statement }: Target, component = 0): Shader {
  const functions: Func[] = [];

  /** Cuts `func` at depth `level` of the path; `finish` turns the pair into the statements that hand it back. */
  function cut(func: Func, level: number, finish: (value: Expr) => Statement[]): Func {
    const wanted: object = path[level] ?? statement;

    function value(at: Statement): { before: Statement[]; value: Expr } {
      const call = path[level];
      if (call) {
        const callee = cut(call.callee, level + 1, (pair) => [{ ...nowhere, op: 'return', value: pair }]);
        return { before: [], value: { ...nowhere, op: 'call', type: PAIR, callee, args: call.args } };
      }
      switch (at.op) {
        case 'set':
          // A partial write is asked for as the whole variable, which is what a trace shows of it.
          return at.indices || at.variable.space === 'local'
            ? { before: [at], value: reading({ ...nowhere, op: 'read', type: at.variable.type, variable: at.variable }, component) }
            : { before: [], value: reading(at.value, component) };
        case 'if':
          return { before: [], value: reading(at.condition, component) };
        default:
          if (!at.value) throw new RangeError('That statement gives no value');
          return { before: [], value: reading(at.value, component) };
      }
    }

    function trim(statements: Statement[]): Statement[] {
      const kept: Statement[] = [];
      for (const each of statements) {
        if (each.op === 'if' && each !== wanted && !contains(each.condition, wanted) && contains([each.then, each.otherwise], wanted)) {
          return [...kept, { ...each, then: trim(each.then), otherwise: trim(each.otherwise) }, ...finish(MISSED)];
        }
        if (each === wanted || contains(each.op === 'if' ? each.condition : each, wanted)) {
          const { before, value: found } = value(each);
          const root = each.op === 'if' ? each.condition : each.value;
          const conditions = path[level] && root ? guards(root, wanted) : [];
          if (!conditions.length) return [...kept, ...before, ...finish(found)];
          const condition = conditions.reduce((left, right): Expr => ({ ...nowhere, op: 'binary', operator: '&&', type: left.type, left, right }));
          return [...kept, { ...nowhere, op: 'if', condition, then: finish(found), otherwise: [] }, ...finish(MISSED)];
        }
        kept.push(...leave(each));
      }
      return kept;
    }

    /** Statements on the way whose `return` would end the program before it gets there. */
    function leave(each: Statement): Statement[] {
      if (each.op === 'return') return finish(MISSED);
      if (each.op !== 'if') return [each];
      return [{ ...each, then: each.then.flatMap(leave), otherwise: each.otherwise.flatMap(leave) }];
    }

    const body = trim(func.body);
    const made: Func = { ...func, name: `${func.name}_cut`, returns: func === shader.entry ? null : PAIR, body: func === shader.entry || body.at(-1)?.op === 'return' ? body : [...body, ...finish(MISSED)] };
    functions.push(made);
    return made;
  }

  const output = shader.interface.find((variable) => variable.space === 'output' && !variable.slot);
  const buffer = shader.resources.find((variable) => variable.space === 'storage');
  const index = shader.interface.find((variable) => variable.space === 'index');
  const own: Expr = { ...nowhere, op: 'swizzle', type: type('u32'), of: { ...nowhere, op: 'read', type: index!.type, variable: index! }, indices: [0] };
  const hand = (pair: Expr): Statement[] => {
    const whole: Expr = { ...nowhere, op: 'construct', type: type('f32', 4), parts: [pair, constant([0, 0])] };
    const end: Statement = { ...nowhere, op: 'return', value: null };
    if (output) return [{ ...nowhere, op: 'set', variable: output, indices: null, value: whole }, end];
    return [{ ...nowhere, op: 'store', variable: buffer as Variable, index: own, value: whole }, end];
  };

  const offset = Math.ceil(shader.uniformSize / 16) * 16;
  const stood: Variable = { name: OWN_INDEX, type: type(index!.type.scalar), space: 'uniform', offset, constant: true };
  const number: Expr = { ...nowhere, op: 'read', type: stood.type, variable: stood };
  const zero: Expr = { ...nowhere, op: 'const', type: stood.type, value: [0] };
  const id: Expr = index!.type.size === 1 ? number : { ...nowhere, op: 'construct', type: index!.type, parts: [number, zero, zero] };
  const made = cut(shader.entry, 0, hand);
  const entry: Func = {
    ...made,
    // The buffer is still asked for the place at which the probe itself runs.
    body: storeAt(own, rewriteStatements(made.body, (expr) => {
      if (expr.op === 'element') return { ...expr, index: own };
      if (expr.op === 'read' && expr.variable === index) return id;
      return expr.op === 'swizzle' && expr.of === id && expr.indices.length === 1 && expr.indices[0] === 0 ? number : expr;
    })),
  };
  const others = [...shader.functions, ...functions].filter((func) => func !== shader.entry && func !== made);
  return { ...shader, functions: [...others, entry], entry, uniforms: [...shader.uniforms, stood], uniformSize: offset + 16 };
}
