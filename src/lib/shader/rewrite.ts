/**
 * # Rewriting
 *
 * Copies a tree with some of it changed. Nothing in the original moves, so a trace taken from it
 * still points at the right places. What no rule changes is shared, not copied.
 */

import type { Expr, Statement } from './ir.ts';

/** Rebuilds an expression from the inside out; `rule` sees each part after its own parts are done. */
export function rewrite(expr: Expr, rule: (expr: Expr) => Expr): Expr {
  const each = (parts: Expr[]) => {
    const next = parts.map((part) => rewrite(part, rule));
    return next.every((part, i) => part === parts[i]) ? parts : next;
  };
  switch (expr.op) {
    case 'const':
    case 'read':
      return rule(expr);
    case 'element': {
      const index = rewrite(expr.index, rule);
      return rule(index === expr.index ? expr : { ...expr, index });
    }
    case 'texel': {
      const at = rewrite(expr.at, rule);
      return rule(at === expr.at ? expr : { ...expr, at });
    }
    case 'swizzle':
    case 'negate':
    case 'not':
    case 'convert': {
      const of = rewrite(expr.of, rule);
      return rule(of === expr.of ? expr : { ...expr, of });
    }
    case 'binary': {
      const [left, right] = [rewrite(expr.left, rule), rewrite(expr.right, rule)];
      return rule(left === expr.left && right === expr.right ? expr : { ...expr, left, right });
    }
    case 'builtin':
    case 'call': {
      const args = each(expr.args);
      return rule(args === expr.args ? expr : { ...expr, args });
    }
    case 'construct': {
      const parts = each(expr.parts);
      return rule(parts === expr.parts ? expr : { ...expr, parts });
    }
  }
}

/** The same for a list of statements, nested ones included. */
export function rewriteStatements(statements: Statement[], rule: (expr: Expr) => Expr): Statement[] {
  return statements.map((statement): Statement => {
    switch (statement.op) {
      case 'set':
        return { ...statement, value: rewrite(statement.value, rule) };
      case 'store':
        return { ...statement, index: rewrite(statement.index, rule), value: rewrite(statement.value, rule) };
      case 'return':
        return { ...statement, value: statement.value && rewrite(statement.value, rule) };
      case 'if':
        return {
          ...statement,
          condition: rewrite(statement.condition, rule),
          then: rewriteStatements(statement.then, rule),
          otherwise: rewriteStatements(statement.otherwise, rule),
        };
    }
  });
}
