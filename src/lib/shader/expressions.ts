/**
 * # Shader expressions
 *
 * The expression grammar and its type rules. GLSL and WGSL rank their operators alike; WGSL only refuses the mixtures people misread,
 * such as `a << b + c`, until parentheses settle them. Parsing and typing are one pass: both languages declare a thing before its use
 * here, so the moment an operator is reduced its operands' types are known, and a tree that exists is a tree that type-checks. Precedence
 * climbing keeps the grammar in one table.
 */

import {
  describeType, isComparison, sameType, type,
  type Builtin, type Expr, type Func, type Operator, type Place, type Span, type Type, type Variable, type WiderExpr,
} from './ir.ts';
import { wholeOf, type Cursor } from './lexer.ts';

/** A struct is a front-end notion only: `sim.pointer` names a variable called `sim.pointer`. */
export type Struct = { struct: Map<string, Variable> };

export type Scope = {
  lookup(name: string): Variable | Struct | undefined;
  /** By name; GLSL overloads, WGSL does not. */
  functions: Map<string, Func[]>;
  /** The type a constructor such as `vec2` or `f32` names, if it is one. */
  typeNamed(name: string): Type | undefined;
  /** Whether bare literals stay abstract until used (WGSL) or have a type at once (GLSL). */
  abstractLiterals: boolean;
  /** The function that reads a texture: `texture` or `textureLoad`. */
  texel: string;
  /** What a wider dialect knows besides. Each gives null for what is not its business. */
  wider?: Wider;
  /** Told of every buffer element used; objects to any but the invocation's own. */
  element(expr: Extract<Expr, { op: 'element' }>): void;
};

/** What a part is a part of, and which: `m[1].x` is the third number of `m`. */
export function partOf(expr: Expr): { of: Expr; indices: readonly number[] | null } {
  if (expr.op !== 'swizzle') return { of: expr, indices: null };
  const { of, indices } = partOf(expr.of);
  return { of, indices: indices ? expr.indices.map((i) => indices[i]) : expr.indices };
}

export type Wider = {
  names: ReadonlySet<string>;
  /** What to do about a name that is not known, if there is more to say than that. */
  instead(name: string): string | null;
  construct(target: Type, args: Expr[], span: Span): Expr | null;
  call(name: string, args: Expr[], span: Span): Expr | null;
  /** A function that hands a value back, made for arguments of these types. */
  native(name: string, args: Expr[], span: Span): Func[] | undefined;
  operate(operator: string, left: Expr, right: Expr, span: Span): Expr | null;
  /** `of[index]`. */
  pick(of: Expr, index: Expr, span: Span): Expr;
  /** `~of`, or `-of` where the plain languages have none. */
  turn(operator: '~' | '-', of: Expr, span: Span): Expr | null;
  /** For `of[index] = value` with an index that only the run knows: the whole of what is assigned to, and its new value. */
  replace(target: Expr, value: Expr): { target: Expr; value: Expr } | null;
};

const precedence: Record<string, number> = {
  '||': 1, '^^': 2, '&&': 3, '|': 4, '^': 5, '&': 6, '==': 7, '!=': 7,
  '<': 8, '>': 8, '<=': 8, '>=': 8, '<<': 9, '>>': 9, '+': 10, '-': 10, '*': 11, '/': 11,
};

/** Argument counts, and whether the arguments share one shape: scalars broadcast to it. */
const builtins: Record<Builtin, number> = {
  floor: 1, abs: 1, fract: 1, exp: 1, sin: 1, cos: 1, sqrt: 1, min: 2, max: 2, step: 2, mix: 3, smoothstep: 3, select: 3, dot: 2, length: 1, any: 1,
};

/** GLSL compares vectors with functions, because its operators are for scalars. */
const vectorComparisons: Record<string, Operator> = {
  lessThan: '<', greaterThan: '>', lessThanEqual: '<=', greaterThanEqual: '>=', equal: '==', notEqual: '!=',
};

/** Whether WGSL wants parentheses around `inner` as an operand of `outer`. */
const misread = (outer: string, inner: string) =>
  /^(?:<<|>>)$/.test(outer)
  || (/^[&|^]$/.test(outer) && inner !== outer)
  || (/^(?:&&|\|\|)$/.test(outer) && /^(?:&&|\|\|)$/.test(inner) && inner !== outer)
  || (/^[=!<>]=?$/.test(outer) && /^[=!<>]=?$/.test(inner));

const COMPONENTS = ['xyzw', 'rgba'];
/** GLSL has a third set of names, for places in textures. */
const PLACES = ['stpq'];

/** `xzyw` → 0, 2, 1, 3, checked against the vector's size; null when it is not a swizzle. */
function swizzleIndices(text: string, size: number, more: string[] = []): number[] | null {
  for (const names of [...COMPONENTS, ...more]) {
    const indices = Array.from(text, (letter) => names.indexOf(letter));
    if (indices.length <= 4 && indices.every((index) => index >= 0 && index < size)) return indices;
  }
  return null;
}

export function createExpressions(cursor: Cursor, scope: Scope) {
  const at = (from: Span, to: Span = from): Span => ({ start: from.start, end: to.end });

  /** GLSL has another name for `select`. */
  const isBuiltin = (name: string): name is Builtin => Object.hasOwn(builtins, name) && (scope.abstractLiterals || name !== 'select');

  const splat = (expr: Expr, size: number): Expr =>
    expr.type.size === size
      ? expr
      : { ...at(expr), op: 'swizzle', type: type(expr.type.scalar, size), of: expr, indices: Array<number>(size).fill(0) };

  /** Gives an abstract literal the type its context wants; leaves everything else alone. */
  function settle(expr: Expr, scalar?: Type['scalar']): Expr {
    if (expr.op !== 'const' || !expr.abstract) return expr;
    const target = scalar ?? expr.type.scalar;
    const fits = expr.type.scalar === 'i32' ? target !== 'bool' : target === 'f32';
    if (!fits) return expr; // The mismatch is reported where the types meet.
    const [low, high] = target === 'u32' ? [0, 2 ** 32 - 1] : target === 'i32' ? [-(2 ** 31), 2 ** 31 - 1] : [-Infinity, Infinity];
    const value = expr.value.map((v) => (target === 'f32' ? Math.fround(v) : v));
    if (value.some((v) => v < low || v > high || !Number.isFinite(v))) cursor.fail(`${expr.value[0]} does not fit ${target}`, expr.start);
    return { start: expr.start, end: expr.end, op: 'const', type: type(target, expr.type.size), value };
  }

  /** Two literals fold in double precision, as WGSL requires: 1.0 / 289.0 is rounded once, not twice. */
  function foldAbstract(operator: Operator, left: Expr, right: Expr): Expr | null {
    if (left.op !== 'const' || right.op !== 'const' || !left.abstract || !right.abstract) return null;
    const whole = left.type.scalar === 'i32' && right.type.scalar === 'i32';
    const [a, b] = [left.value[0], right.value[0]];
    const value = operator === '+' ? a + b : operator === '-' ? a - b : operator === '*' ? a * b
      : operator === '/' ? (whole ? Math.trunc(a / b) : a / b) : null;
    if (value === null) return null;
    if (!Number.isFinite(value)) cursor.fail('This constant has no finite value', left.start);
    return { ...at(left, right), op: 'const', type: type(whole ? 'i32' : 'f32'), value: [whole ? value + 0 : value], abstract: true }; // Integers have no −0.
  }

  function binary(operator: Operator, leftIn: Expr, rightIn: Expr): Expr {
    const folded = foldAbstract(operator, leftIn, rightIn);
    if (folded) return folded;

    const shift = operator === '<<' || operator === '>>';
    let left = settle(leftIn, shift || (rightIn.op === 'const' && rightIn.abstract) ? undefined : rightIn.type.scalar);
    let right = settle(rightIn, shift ? 'u32' : left.type.scalar);
    // GLSL shifts by either kind of integer, WGSL by unsigned ones only.
    if (shift && !scope.abstractLiterals && right.type.scalar === 'i32') right = convert(right, 'u32');
    const span = at(leftIn, rightIn);
    const mismatch = () => cursor.fail(`${describeType(leftIn.type)} ${operator} ${describeType(rightIn.type)} has no meaning`, leftIn.start);

    const bools = sameType(left.type, type('bool')) && sameType(right.type, type('bool'));
    if (operator === '&&' || operator === '||' || operator === '^^') {
      if (!bools) mismatch();
      return { ...span, op: 'binary', operator, left, right, type: type('bool') };
    }
    if (bools && (operator === '!=' || operator === '==')) {
      const differ: Expr = { ...span, op: 'binary', operator: '^^', left, right, type: type('bool') };
      return operator === '!=' ? differ : { ...span, op: 'not', of: differ, type: type('bool') };
    }

    const size = Math.max(left.type.size, right.type.size);
    if (left.type.size !== size && left.type.size !== 1) mismatch();
    if (right.type.size !== size && right.type.size !== 1) mismatch();
    left = splat(left, size);
    right = splat(right, size);

    const { scalar } = left.type;
    if (shift ? right.type.scalar !== 'u32' : right.type.scalar !== scalar) mismatch();
    if (scalar === 'bool') mismatch();
    if (/^(?:[&|^]|<<|>>)$/.test(operator) ? scalar === 'f32' : operator === '/' && scalar !== 'f32') mismatch();
    return { ...span, op: 'binary', operator, left, right, type: isComparison(operator) ? type('bool', size) : left.type };
  }

  /** GLSL's operators compare scalars only; `==` between its vectors gives one bool, which is not what is built here. */
  function operation(operator: Operator, left: Expr, right: Expr): Expr {
    const wider = scope.wider?.operate(operator, left, right, at(left, right));
    if (wider) return wider;
    if (!scope.abstractLiterals && isComparison(operator) && Math.max(left.type.size, right.type.size) > 1) {
      cursor.fail(`GLSL compares vectors with functions, not with ${operator}`, left.start);
    }
    return binary(operator, left, right);
  }

  function convert(expr: Expr, target: Type['scalar'], span: Span = expr): Expr {
    const settled = settle(expr, target);
    if (settled.type.scalar === target) return settled;
    if (target === 'bool') cursor.fail('Numbers do not convert to bool here; compare them with 0', span.start);
    return { ...at(span), op: 'convert', of: settled, type: type(target, settled.type.size) };
  }

  /** `vec4(x.xy, y.xy)`, `vec4(0.0)`, `f32(a)`: parts are converted, then laid end to end. */
  function construct(target: Type, args: Expr[], span: Span): Expr {
    const parts = args.map((arg) => convert(arg, target.scalar));
    const total = parts.reduce((sum, part) => sum + part.type.size, 0);
    if (parts.length === 1 && total === 1) return { ...splat(parts[0], target.size), ...at(span) };
    if (total !== target.size) cursor.fail(`${describeType(target)} needs ${target.size} components, not ${total}`, span.start);
    return parts.length === 1 ? { ...parts[0], ...at(span) } : { ...at(span), op: 'construct', parts, type: target };
  }

  function builtin(written: Builtin, argsIn: Expr[], span: Span): Expr {
    if (argsIn.length !== builtins[written]) cursor.fail(`${written} takes ${builtins[written]} arguments`, span.start);
    const name = written === 'mix' && !scope.abstractLiterals && argsIn[2].type.scalar === 'bool' ? 'select' : written;
    const numbers = name === 'select' ? argsIn.slice(0, 2) : argsIn;
    if (numbers.every((arg) => arg.op === 'const' && arg.abstract && arg.type.scalar === 'i32')) {
      cursor.fail(`${written} of whole numbers only is not supported; write one with a decimal point`, span.start);
    }
    const size = Math.max(...argsIn.map((arg) => arg.type.size));
    if (name === 'dot' && size === 1 && scope.abstractLiterals) cursor.fail('dot takes vectors', span.start);
    const args = argsIn.map((arg, i) => {
      const scalar = name === 'any' || (name === 'select' && i === 2) ? 'bool' : 'f32';
      const settled = settle(arg, scalar);
      // GLSL lets a scalar stand for a whole vector here, but not where bools choose; WGSL does so only for the last argument of two.
      const broadcasts = settled.type.size === 1 && (scope.abstractLiterals ? i === 2 && (name === 'mix' || name === 'select') : name !== 'select');
      if (settled.type.scalar !== scalar || (settled.type.size !== size && !broadcasts)) {
        cursor.fail(`${written} does not take ${describeType(settled.type)} here`, arg.start);
      }
      return splat(settled, size);
    });
    return { ...at(span), op: 'builtin', name, args, type: name === 'any' ? type('bool') : type('f32', name === 'dot' || name === 'length' ? 1 : size) };
  }

  /** Where an expression can be written to. */
  function placeOf(expr: Expr): Place {
    const { of, indices } = partOf(expr);
    if (of.op !== 'read' || of.variable.constant) return cursor.fail('This cannot be written to', expr.start);
    return { variable: of.variable, indices };
  }

  function call(name: string, args: Expr[], span: Span): Expr {
    const constructed = scope.typeNamed(name);
    if (constructed) return scope.wider?.construct(constructed, args, span) ?? construct(constructed, args, span);
    const own = scope.functions.get(name); // First: a shader may define a function with a built-in's name.
    const native = own ?? scope.wider?.native(name, args, span);
    const wider = !native && scope.wider?.call(name, args, span);
    if (wider) return wider;
    if (!own && isBuiltin(name)) return builtin(name, args, span);
    if (!own && !scope.abstractLiterals && Object.hasOwn(vectorComparisons, name) && args.length === 2) {
      return { ...binary(vectorComparisons[name], args[0], args[1]), ...at(span) };
    }
    for (const callee of native ?? []) {
      const settled = args.map((arg, i) => settle(arg, callee.params[i]?.type.scalar));
      const fits = settled.length === callee.params.length && settled.every((arg, i) => sameType(arg.type, callee.params[i].type));
      if (!fits || !(callee.returns || scope.wider)) continue;
      const back = callee.params.some((param) => param.handed) && callee.params.map((param, i) => (param.handed ? placeOf(settled[i]) : null));
      return { ...at(span), op: 'call', callee, args: settled, type: callee.returns ?? type('f32', 0), ...(back && { back }) };
    }
    return cursor.fail(`${name} does not take (${args.map((arg) => describeType(arg.type)).join(', ')})`, span.start);
  }

  function literal(text: string, span: Span): Expr {
    const hex = /^0[xX]/.test(text);
    if (!scope.wider && /[UF]$/.test(text) && !(hex && text.endsWith('F'))) cursor.fail(`${text} is not a number here`, span.start);
    const suffix = (hex ? /[iu]$/i : /[iuf]$/i).exec(text)?.[0].toLowerCase();
    const digits = suffix ? text.slice(0, -1) : text;
    const fraction = !hex && /[.eE]/.test(text);
    const float = suffix === 'f' || (!suffix && fraction);
    if (/^0\d/.test(text) && !fraction && (scope.abstractLiterals || Number.isNaN(wholeOf(digits)))) {
      cursor.fail(scope.abstractLiterals ? `${text}: in WGSL no whole number begins with 0` : `${text} begins with 0, so it counts by eights, and then there is no 8 and no 9`, span.start);
    }
    const value = fraction ? Number(digits) : wholeOf(digits);
    if (fraction ? suffix && suffix !== 'f' : suffix === 'f' && !scope.abstractLiterals) cursor.fail(`${text} is not a number here`, span.start);
    if (!Number.isFinite(float ? Math.fround(value) : value) || (!float && value > 2 ** 32 - 1)) cursor.fail(`${text} does not fit 32 bits`, span.start);
    const scalar = float ? 'f32' : suffix === 'u' ? 'u32' : 'i32';
    if (scope.abstractLiterals && !suffix) return { ...at(span), op: 'const', type: type(scalar), value: [value], abstract: true };
    if (float && Math.fround(value) !== value) return { ...at(span), op: 'const', type: type(scalar), value: [Math.fround(value)], said: value };
    return { ...at(span), op: 'const', type: type(scalar), value: [float ? value : suffix === 'u' ? value >>> 0 : value | 0] };
  }

  /** A value that is asked for. Nothing may be changed on the way to it, or the order of things would matter that GLSL leaves open. */
  function given(): Expr {
    const expr = expression();
    if (scope.wider && /^(?:\+\+|--|(?:[-+*/%&|^]|<<|>>)?=)$/.test(cursor.token.text)) cursor.fail('A variable is changed in a statement of its own here, and not on the way to a value');
    return expr;
  }

  /** `a, b`: wherever a comma does not part arguments or names, it says what to do before. */
  function sequence(): Expr {
    const parts = [given()];
    while (scope.wider && cursor.accept(',')) parts.push(given());
    const last = parts.at(-1)!;
    if (parts.length === 1) return last;
    for (const { type: { size }, start } of parts) if (!size) cursor.fail('This gives nothing back, and GLSL wants a value on both sides of a comma', start);
    return { ...at(parts[0], last), op: 'comma', parts, type: last.type } satisfies WiderExpr as unknown as Expr;
  }

  function args(): Expr[] {
    const list: Expr[] = [];
    cursor.expect('(');
    if (cursor.accept(')')) return list;
    do list.push(given());
    while (cursor.accept(','));
    cursor.expect(')');
    return list;
  }

  /** `texture(u, uv)` or `textureLoad(t, xy, 0)`. Both read one texel: nothing here is filtered. */
  function texel(start: number): Expr {
    cursor.expect('(');
    const { text, start: named } = cursor.token;
    const variable = scope.lookup(cursor.name());
    if (!variable || 'struct' in variable || variable.space !== 'texture') return cursor.fail(`${text} is not a texture`, named);
    cursor.expect(',');
    const at = expression();
    const normalised = !scope.abstractLiterals;
    if (!sameType(at.type, type(normalised ? 'f32' : 'i32', 2))) cursor.fail(`${describeType(at.type)} is not a place in a texture`, at.start);
    if (!normalised) for (const token of [',', '0']) if (cursor.next().text !== token) cursor.fail('Only level 0 is read here');
    cursor.expect(')');
    return { start, end: cursor.last, op: 'texel', variable, at, normalised, type: variable.type };
  }

  const unknown = (name: string, start: number) => cursor.fail(scope.wider?.instead(name) ?? `Nothing called ${name} is known here`, start);

  function primary(): Expr {
    const token = cursor.token;
    if (cursor.accept('(')) {
      const inner = sequence();
      cursor.expect(')');
      return { ...inner, start: token.start, end: cursor.last };
    }
    if (token.kind === 'number') return literal(cursor.next().text, token);
    if (scope.wider && /^(?:\+\+|--)$/.test(token.text)) return cursor.fail('A variable is changed in a statement of its own here, and not on the way to a value');
    if (token.kind !== 'name') return cursor.fail(`Expected an expression, found ${token.text}`);

    const name = cursor.next().text;
    if (scope.wider && /^(?:true|false)$/.test(name)) return { ...at(token), op: 'const', type: type('bool'), value: [name === 'true' ? 1 : 0] };
    if (name === scope.texel && !scope.functions.has(name)) return texel(token.start);
    if (cursor.is('(')) {
      // Asked before the arguments are read, so that `for (;;)` is refused as itself.
      const known = scope.typeNamed(name) || isBuiltin(name) || Object.hasOwn(vectorComparisons, name) || scope.functions.has(name) || scope.wider?.names.has(name);
      if (!known) unknown(name, token.start);
      const list = args();
      return call(name, list, { start: token.start, end: cursor.last });
    }
    let found = scope.lookup(name);
    while (found && 'struct' in found) {
      cursor.expect('.');
      const field = cursor.token;
      found = found.struct.get(cursor.name());
      if (!found) cursor.fail(`${name} has no field ${field.text}`, field.start);
    }
    if (!found) return unknown(name, token.start);
    const span = { start: token.start, end: cursor.last };
    if (found.space === 'texture') cursor.fail(`${name} is read with ${scope.texel}`, token.start);
    if (found.space !== 'storage') return { ...span, op: 'read', variable: found, type: found.type };
    cursor.expect('[');
    const index = settle(expression(), 'u32');
    cursor.expect(']');
    const element = { start: token.start, end: cursor.last, op: 'element' as const, variable: found, index, type: found.type };
    scope.element(element);
    return element;
  }

  function postfix(): Expr {
    let expr = primary();
    while (cursor.is('.') || (scope.wider && cursor.is('['))) {
      if (cursor.next().text === '[') {
        const index = sequence();
        cursor.expect(']');
        expr = scope.wider!.pick(expr, index, { start: expr.start, end: cursor.last });
        continue;
      }
      const field = cursor.token;
      const indices = expr.type.columns ? null : swizzleIndices(cursor.name(), expr.type.size, scope.wider && PLACES);
      if (!indices) return cursor.fail(`${describeType(expr.type)} has no component ${field.text}`, field.start);
      expr = { start: expr.start, end: field.end, op: 'swizzle', of: expr, indices, type: type(expr.type.scalar, indices.length) };
    }
    return expr;
  }

  function negative(of: Expr, start: number): Expr {
    const span = { start, end: of.end };
    const { scalar } = of.type;
    if (scalar === 'bool' || (scalar === 'u32' && (of.op !== 'const' || scope.abstractLiterals))) cursor.fail(`${describeType(of.type)} has no negative`, start);
    if (of.op === 'const') return { ...of, ...span, ...(of.said !== undefined && { said: -of.said }), value: of.value.map((v) => (scalar === 'f32' ? -v : of.abstract ? 0 - v : scalar === 'u32' ? -v >>> 0 : -v | 0)) };
    return { ...span, op: 'negate', of, type: of.type };
  }

  function unary(): Expr {
    const { start } = cursor.token;
    if (scope.wider && cursor.accept('+')) return cursor.within(unary);
    const sign = cursor.token.text;
    if (scope.wider && (sign === '~' || sign === '-') && cursor.token.kind === 'symbol') {
      cursor.next();
      const of = cursor.within(unary);
      const turned = scope.wider.turn(sign, of, { start, end: of.end });
      if (turned) return turned;
      return negative(of, start);
    }
    if (cursor.accept('-')) return negative(cursor.within(unary), start);
    if (cursor.accept('!')) {
      const of = cursor.within(unary);
      if (of.type.scalar !== 'bool') cursor.fail('Only a bool can be inverted', start);
      return { start, end: of.end, op: 'not', of, type: of.type };
    }
    return postfix();
  }

  /** `condition ? yes : no`: only one of the two is ever computed. */
  function select(condition: Expr): Expr {
    if (!sameType(condition.type, type('bool'))) cursor.fail('A condition must be a bool', condition.start);
    const yes = sequence();
    cursor.expect(':');
    const no = expression();
    if (!sameType(yes.type, no.type)) cursor.fail(`One side is ${describeType(yes.type)}, the other ${describeType(no.type)}`, yes.start);
    return { start: condition.start, end: no.end, op: 'select', condition, yes, no, type: yes.type } satisfies WiderExpr as unknown as Expr;
  }

  /** Results of operators that no parentheses enclose. */
  const bare = new WeakMap<Expr, string>();

  const expression = (minimum = 1): Expr => cursor.within(() => climb(minimum));

  function climb(minimum: number): Expr {
    let left = unary();
    for (;;) {
      const operator = cursor.token.text;
      const power = cursor.token.kind !== 'symbol' ? undefined : operator === '%' && scope.wider ? precedence['*'] : precedence[operator];
      if (power === undefined || power < minimum) return minimum === 1 && scope.wider && cursor.accept('?') ? select(left) : left;
      if (operator === '^^' && scope.abstractLiterals) cursor.fail('WGSL has no ^^. Between two bools, != says the same');
      cursor.next();
      const right = expression(power + 1);
      for (const operand of scope.abstractLiterals ? [left, right] : []) {
        const inner = bare.get(operand);
        if (inner && misread(operator, inner)) cursor.fail(`WGSL wants parentheses where ${inner} meets ${operator}`, operand.start);
      }
      left = operation(operator as Operator, left, right);
      bare.set(left, operator);
    }
  }

  return { expression, given, sequence, binary: operation, settle };
}
