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
/** `columns`: a matrix, which lies column after column. */
export type Type = { readonly scalar: Scalar; readonly size: number; readonly columns?: number };

/**
 * `uniform` is shared by all invocations; `input` and `output` are an invocation's own; `storage` is
 * the particle buffer, indexed; `index` is the invocation's number; `texture` is a picture to read.
 */
export type Space = 'local' | 'uniform' | 'input' | 'output' | 'storage' | 'index' | 'texture';

export type Variable = {
  name: string;
  type: Type;
  space: Space;
  /** Byte offset in the uniform block. */
  offset: number;
  constant: boolean;
  /**
   * What an input or output is joined to outside the shader: `position`, `size`, `vertex` or
   * `target` for the fixed parts of the pipeline, otherwise the name or number by which a vertex
   * shader's output finds a fragment shader's input. Without one it is the particle itself.
   */
  slot?: string;
  /** A parameter that is handed back to the caller at the end. Its first value comes from there, too, if it is `inout`. */
  handed?: 'out' | 'inout';
};

/** Where a value is written: a variable, or some of its components. */
export type Place = { variable: Variable; indices: readonly number[] | null };

export type Arithmetic = '+' | '-' | '*' | '/' | '&' | '|' | '^' | '<<' | '>>';
export type Comparison = '<' | '>' | '<=' | '>=' | '==' | '!=';
export type Operator = Arithmetic | Comparison | '&&' | '||';

export type Builtin = 'floor' | 'abs' | 'fract' | 'exp' | 'sin' | 'cos' | 'sqrt' | 'min' | 'max' | 'step' | 'mix' | 'smoothstep' | 'dot' | 'length' | 'any';

/** Source offsets, so every value can be shown where it was computed. */
export type Span = { start: number; end: number };

export type Expr = Span & { type: Type } & (
  /** `abstract`: a WGSL literal expression, still in double precision and without a final type. */
  /** `said`: the number in the text, where 32 bits have made another one of it. */
  | { op: 'const'; value: readonly number[]; abstract?: boolean; said?: number }
  | { op: 'read'; variable: Variable }
  | { op: 'element'; variable: Variable; index: Expr }
  /** One texel. `normalised`: the place is given from 0 to 1 (GLSL), not in whole texels (WGSL). */
  | { op: 'texel'; variable: Variable; at: Expr; normalised: boolean }
  | { op: 'swizzle'; of: Expr; indices: readonly number[] }
  | { op: 'negate' | 'not' | 'convert'; of: Expr }
  | { op: 'binary'; operator: Operator; left: Expr; right: Expr }
  | { op: 'builtin'; name: Builtin; args: Expr[] }
  | { op: 'construct'; parts: Expr[] }
  /** `back`: for each argument that is handed back, where to. */
  | { op: 'call'; callee: Func; args: Expr[]; back?: Array<Place | null> }
);

export type Statement = Span & (
  /** `indices`: the components written, or null for all of them. */
  | { op: 'set'; variable: Variable; indices: readonly number[] | null; value: Expr }
  | { op: 'store'; variable: Variable; index: Expr; value: Expr }
  | { op: 'if'; condition: Expr; then: Statement[]; otherwise: Statement[] }
  | { op: 'return'; value: Expr | null }
);

/**
 * What only a visitor's own shader holds (see `fragment.ts`). The interpreter alone follows it. It is
 * kept apart, so that the engines which run the site's shaders have nothing to refuse.
 */
export type WiderExpr = Span & { type: Type } & (
  | { op: 'select'; condition: Expr; yes: Expr; no: Expr }
  /** A function that says itself how it is computed. `each`: a component rests on the same component of every argument. */
  | { op: 'library'; name: string; args: Expr[]; each: boolean; run(...args: Array<readonly number[]>): number[] }
);

export type WiderStatement = Span & (
  /** `for`, with an end that is known beforehand: at most `rounds` rounds. */
  | { op: 'loop'; first: Statement; counter: Variable; condition: Expr; next: Statement; body: Statement[]; rounds: number }
  | { op: 'leave'; how: 'break' | 'continue' }
  | { op: 'do'; call: Expr }
);

export type Func = Span & {
  name: string;
  params: Variable[];
  returns: Type | null;
  body: Statement[];
};

/** `update` moves particles, by transform feedback or in a compute shader; the other two draw them. */
export type Stage = 'update' | 'vertex' | 'fragment';

export type Shader = {
  language: 'glsl' | 'wgsl';
  stage: Stage;
  source: string;
  functions: Func[];
  entry: Func;
  /** What the entry point is given and gives: the variables whose space is input, output or index. */
  interface: Variable[];
  /** The slot of the value the entry point returns, when it returns one. */
  returnSlot: string | null;
  uniforms: Variable[];
  /** The buffers and textures it can read. */
  resources: Variable[];
  /** Size of the uniform block in bytes. */
  uniformSize: number;
};

/** A fragment shader that a visitor wrote. No engine but the interpreter takes one. */
export type Fragment = Omit<Shader, 'stage'> & {
  stage: 'own';
  /** What is computed once, before the entry point. */
  constants: Statement[]; /** Operations for one pixel at most. */ work: number;
};

export const type = (scalar: Scalar, size = 1): Type => ({ scalar, size });
export const sameType = (a: Type, b: Type) => a.scalar === b.scalar && a.size === b.size && a.columns === b.columns;
export const describeType = ({ scalar, size, columns }: Type) => (columns ? `mat${columns}` : size === 1 ? scalar : `vec${size}<${scalar}>`);

const LETTER: Record<Scalar, string> = { f32: '', i32: 'i', u32: 'u', bool: 'b' };
const WORD: Record<string, string> = { f32: 'float', i32: 'int', u32: 'uint' };
/** The same types as GLSL calls them. */
export const inGlsl = (words: string) => words.replace(/vec(\d)<(\w+)>/g, (_, size, scalar: Scalar) => `${LETTER[scalar]}vec${size}`).replace(/\b[fiu]32\b/g, (word) => WORD[word]);

export const isComparison = (operator: Operator): operator is Comparison =>
  ['<', '>', '<=', '>=', '==', '!='].includes(operator);

/** The largest 32-bit floats within the range of each integer type: where a conversion clamps. */
export const LAST_SIGNED = 2 ** 31 - 128;
export const LAST_UNSIGNED = 2 ** 32 - 256;
