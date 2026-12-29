/**
 * # Shader IR
 *
 * What a shader means once its spelling is gone. The GLSL and WGSL front ends both produce this
 * typed tree; the interpreter and the WebAssembly generator both consume it. Two languages in,
 * two engines out, and every pair can be checked against the other.
 *
 * All types are vectors: a scalar is a vector of one. Broadcasting is explicit (a splat is a
 * swizzle that repeats component 0), so an engine only ever meets operands of equal size.
 * Structs exist in the front end alone, which flattens each field into a variable of its own.
 */

export type Scalar = 'f32' | 'i32' | 'u32' | 'bool';
export type Type = { readonly scalar: Scalar; readonly size: number };

/**
 * `uniform` is shared by all invocations; `input` and `output` are one element of the particle
 * buffer, by invocation; `storage` is the whole buffer, indexed; `index` is the invocation's number.
 */
export type Space = 'local' | 'uniform' | 'input' | 'output' | 'storage' | 'index';

export type Variable = {
  name: string;
  type: Type;
  space: Space;
  /** Byte offset in the uniform block. */
  offset: number;
  constant: boolean;
};

export type Arithmetic = '+' | '-' | '*' | '/' | '&' | '|' | '^' | '<<' | '>>';
export type Comparison = '<' | '>' | '<=' | '>=' | '==' | '!=';
export type Operator = Arithmetic | Comparison | '&&' | '||';

export type Builtin = 'floor' | 'abs' | 'fract' | 'exp' | 'min' | 'max' | 'step' | 'mix' | 'smoothstep' | 'dot' | 'any';

/** Source offsets, so every value can be shown where it was computed. */
export type Span = { start: number; end: number };

export type Expr = Span & { type: Type } & (
  /** `abstract`: a WGSL literal expression, still in double precision and without a final type. */
  | { op: 'const'; value: readonly number[]; abstract?: boolean }
  | { op: 'read'; variable: Variable }
  | { op: 'element'; variable: Variable; index: Expr }
  | { op: 'swizzle'; of: Expr; indices: readonly number[] }
  | { op: 'negate' | 'not' | 'convert'; of: Expr }
  | { op: 'binary'; operator: Operator; left: Expr; right: Expr }
  | { op: 'builtin'; name: Builtin; args: Expr[] }
  | { op: 'construct'; parts: Expr[] }
  | { op: 'call'; callee: Func; args: Expr[] }
);

export type Statement = Span & (
  /** `indices`: the components written, or null for all of them. */
  | { op: 'set'; variable: Variable; indices: readonly number[] | null; value: Expr }
  | { op: 'store'; variable: Variable; index: Expr; value: Expr }
  | { op: 'if'; condition: Expr; then: Statement[]; otherwise: Statement[] }
  | { op: 'return'; value: Expr | null }
);

export type Func = Span & {
  name: string;
  params: Variable[];
  returns: Type | null;
  body: Statement[];
};

export type Shader = {
  language: 'glsl' | 'wgsl';
  source: string;
  functions: Func[];
  entry: Func;
  /** The entry point's view of its particle: the variables whose space is input, output or index. */
  interface: Variable[];
  uniforms: Variable[];
  /** Size of the uniform block in bytes. */
  uniformSize: number;
};

export const type = (scalar: Scalar, size = 1): Type => ({ scalar, size });
export const sameType = (a: Type, b: Type) => a.scalar === b.scalar && a.size === b.size;
export const describeType = ({ scalar, size }: Type) => (size === 1 ? scalar : `vec${size}<${scalar}>`);

export const isComparison = (operator: Operator): operator is Comparison =>
  ['<', '>', '<=', '>=', '==', '!='].includes(operator);

/** The largest 32-bit floats within the range of each integer type: where a conversion clamps. */
export const LAST_SIGNED = 2 ** 31 - 128;
export const LAST_UNSIGNED = 2 ** 32 - 256;
