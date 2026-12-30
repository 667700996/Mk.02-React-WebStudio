/**
 * # Rearranging
 *
 * Two ways to rewrite a line of a shader that look as if they change nothing. Swapping the sides of
 * a sum or product does change nothing, in 32 bits as on paper. Regrouping one, (a + b) + c as
 * a + (b + c), does: the parts are rounded in another order. One is there for the proof to accept,
 * the other for it to refuse.
 */

import type { Expr, Shader, Statement } from '../shader/ir.ts';
import type { Fault } from './faults.ts';

export type Rearrangement = Fault & { kind: 'swap' | 'regroup' };

const parts = (expr: Expr): Expr[] => {
  switch (expr.op) {
    case 'const': case 'read': return [];
    case 'element': return [expr.index];
    case 'texel': return [expr.at];
    case 'binary': return [expr.left, expr.right];
    case 'builtin': case 'call': return expr.args;
    case 'construct': return expr.parts;
    default: return [expr.of];
  }
};

const within = (expr: Expr): Expr[] => [expr, ...parts(expr).flatMap(within)];
const expressions = (statements: Statement[]): Expr[] => statements.flatMap((statement) =>
  statement.op === 'if' ? [...within(statement.condition), ...expressions(statement.then), ...expressions(statement.otherwise)] : statement.value ? within(statement.value) : []);

/** Every place in a shader's text where the sides of a sum or product can be swapped, or three of them regrouped. */
export function rearrangements({ source, functions }: Shader): Rearrangement[] {
  const text = ({ start, end }: Expr) => source.slice(start, end);
  /** The two sides, if nothing but the operator stands between them: no bracket is left half inside. */
  const sides = (expr: Expr) => {
    if (expr.op !== 'binary' || (expr.operator !== '+' && expr.operator !== '*') || expr.type.scalar !== 'f32') return null;
    const [left, right] = [expr.left, expr.right].map(bare);
    return expr.start === left.start && expr.end === right.end && source.slice(left.end, right.start).trim() === expr.operator ? { left, right, operator: expr.operator } : null;
  };

  const found = functions.flatMap(({ body }) => expressions(body)).flatMap((expr): Rearrangement[] => {
    const pair = sides(expr);
    if (!pair || text(expr).includes('\n')) return [];
    const { left, right, operator } = pair;
    const change = (kind: Rearrangement['kind'], now: string): Rearrangement => ({ kind, start: expr.start, end: expr.end, was: text(expr), now });
    const inner = sides(left);
    // What is written stands in the place of a sum or product, so it goes in brackets.
    const swapped = text(left) === text(right) ? [] : [change('swap', `((${text(right)}) ${operator} (${text(left)}))`)];
    return inner?.operator === operator ? [...swapped, change('regroup', `(${text(inner.left)} ${operator} (${text(inner.right)} ${operator} ${text(right)}))`)] : swapped;
  });
  return [...new Map(found.map((each) => [`${each.start} ${each.end} ${each.kind}`, each])).values()];
}

/** An operand as it is written, without the splat that brings a number to the size of a vector. */
const bare = (expr: Expr): Expr => (expr.op === 'swizzle' && expr.start === expr.of.start && expr.end === expr.of.end ? bare(expr.of) : expr);
