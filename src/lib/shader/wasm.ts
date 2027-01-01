/**
 * # Shader to WebAssembly
 *
 * The fast engine: a shader becomes a WebAssembly module, byte by byte, with no assembler and no library. It runs the way a GPU does.
 * WebAssembly's vectors hold four floats, and a shader's `vec4` would fit one neatly, but that wastes them on every scalar in between. So
 * the program is taken apart into scalars, and each lane of every vector belongs to a different particle: four invocations in lockstep,
 * single instruction, multiple threads.
 *
 * Lanes that disagree at an `if` are the price. Both sides run, and a mask of the lanes that belong there decides which results are kept.
 * A side that no lane wants is jumped over.
 *
 * WebAssembly's f32 is IEEE 754 single precision with every rounding specified, which is what lets this engine and the interpreter be
 * compared bit for bit rather than approximately.
 *
 * The shaders that draw are compiled as well. With them a module holds everything that a GPU would be asked for, and the field can do
 * without one (see `software.ts`).
 */

import { bitsOf, cos, exp, sin } from './elementary.ts';
import { isComparison, LAST_SIGNED, LAST_UNSIGNED, type Expr, type Func, type Operator, type Shader, type Statement, type Variable } from './ir.ts';

/** Where the particle buffer starts in linear memory; the uniform block sits below it. */
export const STATE_OFFSET = 256;
export const LANES = 4;
/** WebAssembly's memory comes in pieces of this many bytes. */
export const PAGE = 65_536;

/** A component of a value: a local variable's index, or a constant's four bytes. */
type Operand = number | { bits: number };

// ── Encoding ──

function unsigned(value: number): number[] {
  const bytes: number[] = [];
  do {
    const low = value & 0x7f;
    value >>>= 7;
    bytes.push(value ? low | 0x80 : low);
  } while (value);
  return bytes;
}

function signed(value: number): number[] {
  const bytes: number[] = [];
  for (;;) {
    const low = value & 0x7f;
    value >>= 7;
    const done = (value === 0 && !(low & 0x40)) || (value === -1 && (low & 0x40) !== 0);
    bytes.push(done ? low : low | 0x80);
    if (done) return bytes;
  }
}

const list = (items: number[][]) => [...unsigned(items.length), ...items.flat()];
const section = (id: number, body: number[]) => [id, ...unsigned(body.length), ...body];
const named = (text: string) => [...unsigned(text.length), ...Array.from(text, (char) => char.charCodeAt(0))];
const I32 = 0x7f;
const F32 = 0x7d;
const V128 = 0x7b;
const signature = (params: number[], results: number[]) => [0x60, ...unsigned(params.length), ...params, ...unsigned(results.length), ...results];

const floatBits = (value: number) => bitsOf(value) | 0;

// ── Instructions ──

/** The vector instructions used, by their number after the 0xfd prefix. */
const simd = {
  load: 0x00, splatLoad: 0x09, store: 0x0b, const: 0x0c, shuffle: 0x0d, splat: 0x11,
  extractInt: 0x1b, replaceInt: 0x1c, extractFloat: 0x1f, replaceFloat: 0x20,
  not: 0x4d, and: 0x4e, andnot: 0x4f, or: 0x50, xor: 0x51, select: 0x52, anyTrue: 0x53,
  floor: 0x68, negInt: 0xa1, shl: 0xab, shrSigned: 0xac, shrUnsigned: 0xad, addInt: 0xae, subInt: 0xb1, mulInt: 0xb5,
  abs: 0xe0, neg: 0xe1, add: 0xe4, sub: 0xe5, mul: 0xe6, div: 0xe7, min: 0xe8, max: 0xe9, sqrt: 0xe3,
  floatToSigned: 0xf8, floatToUnsigned: 0xf9, signedToFloat: 0xfa, unsignedToFloat: 0xfb,
} as const;

/** Comparisons for f32, i32 and u32 lanes. */
const comparisons: Record<string, readonly [f32: number, i32: number, u32: number]> = {
  '==': [0x41, 0x37, 0x37], '!=': [0x42, 0x38, 0x38], '<': [0x43, 0x39, 0x3a],
  '>': [0x44, 0x3b, 0x3c], '<=': [0x45, 0x3d, 0x3e], '>=': [0x46, 0x3f, 0x40],
};

const floatArithmetic: Partial<Record<Operator, number>> = { '+': simd.add, '-': simd.sub, '*': simd.mul, '/': simd.div };
const intArithmetic: Partial<Record<Operator, number>> = {
  '+': simd.addInt, '-': simd.subInt, '*': simd.mulInt, '&': simd.and, '|': simd.or, '^': simd.xor,
};

const op = { if: 0x04, loop: 0x03, end: 0x0b, branchIf: 0x0d, call: 0x10, get: 0x20, set: 0x21, i32: 0x41, lessThan: 0x48, add: 0x6a, mul: 0x6c } as const;
const NO_RESULT = 0x40;
/** The functions WebAssembly has no instruction for are imported, and come first. */
const IMPORTED = ['exp', 'sin', 'cos'] as const;

const float = (value: number): Operand => ({ bits: floatBits(value) });

/** Lane selections for `i8x16.shuffle`, given as 32-bit words of the two operands. */
const words = (...picks: number[]) => picks.flatMap((word) => [0, 1, 2, 3].map((byte) => word * 4 + byte));

const zero: Operand = { bits: 0 };

/** What an exported function does with its shaders, four invocations at a time. */
export type Part =
  /** Advances particles `first` to `end`, in place. */
  | { does: 'move'; shader: Shader }
  /** Works out where their points lie and what ink they carry. Nothing varies across a point, so one fragment stands for all. */
  | { does: 'place'; vertex: Shader; fragment: Shader }
  /** Makes each pixel from the one in the same place of another picture: from address `first` to `target`, up to `end`. */
  | { does: 'paint'; shader: Shader };

const shadersOf = (part: Part) => (part.does === 'place' ? [part.vertex, part.fragment] : [part.shader]);

/** Where a module keeps things, in bytes. */
export type Places = {
  uniforms: Map<Variable, number>;
  /** For each particle x, y and w of its position and the size of its point; then its colour. */
  points: number;
  inks: number;
  end: number;
};

/**
 * Compiles one function: an ordinary one, called with its arguments' components, or a part, which runs the entry points of its shaders
 * and carries the loop over particles or pixels.
 */
function compileFunction(what: Func | Part, indexOf: Map<Func, number>, at: Places): number[] {
  const [func, part] = 'does' in what ? [null, what] : [what, null];
  const code: number[] = [];
  const locals = new Map<Variable, number[]>();
  const parameters = func ? func.params.reduce((sum, param) => sum + param.type.size, 0) : part!.does === 'paint' ? 3 : 2;
  let count = 0;
  const local = () => parameters + count++;
  const emit = (...bytes: number[]) => void code.push(...bytes);
  const vector = (instruction: number, ...immediates: number[]) => emit(0xfd, ...unsigned(instruction), ...immediates);
  const memory = (offset: number, align = 4) => [align, ...unsigned(offset)];

  const push = (operand: Operand) => {
    if (typeof operand === 'number') return emit(op.get, ...unsigned(operand));
    const { bits } = operand;
    const bytes = [bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, (bits >> 24) & 0xff];
    vector(simd.const, ...bytes, ...bytes, ...bytes, ...bytes);
  };
  /** Pops the vector on the stack into a fresh local. */
  const keep = () => {
    const index = local();
    emit(op.set, ...unsigned(index));
    return index;
  };
  const apply = (instruction: number, ...operands: Operand[]) => {
    operands.forEach(push);
    vector(instruction);
    return keep();
  };
  const shuffle = (a: number, b: number, ...picks: number[]) => {
    push(a);
    push(b);
    vector(simd.shuffle, ...words(...picks));
    return keep();
  };
  /** Four rows of one particle each ↔ four columns of one component each. Its own inverse. */
  const transpose = ([a, b, c, d]: number[]) => {
    const [ab, cd] = [shuffle(a, b, 0, 4, 1, 5), shuffle(c, d, 0, 4, 1, 5)];
    const [AB, CD] = [shuffle(a, b, 2, 6, 3, 7), shuffle(c, d, 2, 6, 3, 7)];
    return [shuffle(ab, cd, 0, 1, 4, 5), shuffle(ab, cd, 2, 3, 6, 7), shuffle(AB, CD, 0, 1, 4, 5), shuffle(AB, CD, 2, 3, 6, 7)];
  };

  /** Pushes the address of lane `lane`'s particle, less the constant offset the access adds. */
  const pushAddress = (index: Operand | null, lane: number) => {
    if (index === null) emit(op.get, 0, op.i32, ...signed(lane), op.add);
    else {
      push(index);
      vector(simd.extractInt, lane);
    }
    emit(op.i32, 16, op.mul);
  };
  const lanes = [0, 1, 2, 3];
  const loadParticles = (index: Operand | null) =>
    transpose(lanes.map((lane) => {
      pushAddress(index, lane);
      vector(simd.load, ...memory(STATE_OFFSET));
      return keep();
    }));
  const storeParticles = (index: Operand | null, components: number[], mask: number | null, offset = STATE_OFFSET) => {
    transpose(components).forEach((row, lane) => {
      pushAddress(index, lane);
      push(row);
      if (mask !== null) {
        pushAddress(index, lane);
        vector(simd.load, ...memory(offset));
        push(shuffle(mask, mask, lane, lane, lane, lane));
        vector(simd.select);
      }
      vector(simd.store, ...memory(offset));
    });
  };
  /** Runs a scalar computation on each lane in turn, for what vectors cannot do. */
  const eachLane = (integer: boolean, scalar: (lane: number) => void) => {
    push(zero);
    for (const lane of lanes) {
      scalar(lane);
      vector(integer ? simd.replaceInt : simd.replaceFloat, lane);
    }
    return keep();
  };

  /** The pixel that a painting shader reads: always the one in its own place, whatever the shader says. */
  let texel: Operand[] | null = null;

  // ── Expressions: one operand for each component ──

  function readVariable(variable: Variable): Operand[] {
    const known = locals.get(variable);
    if (known) return known;
    const { type: { size }, space } = variable;
    if (space === 'uniform') {
      const offset = at.uniforms.get(variable)!;
      return Array.from({ length: size }, (_, k) => {
        emit(op.i32, 0);
        vector(simd.splatLoad, ...memory(offset + k * 4, 2));
        return keep();
      });
    }
    throw new RangeError(`Only the entry point may use ${variable.name}`);
  }

  function binary(operator: Operator, a: Operand, b: Operand, scalar: Expr['type']['scalar']): Operand {
    if (operator === '&&') return apply(simd.and, a, b);
    if (operator === '||') return apply(simd.or, a, b);
    if (operator === '^^') return apply(simd.xor, a, b);
    if (isComparison(operator)) return apply(comparisons[operator][scalar === 'f32' ? 0 : scalar === 'i32' ? 1 : 2], a, b);
    if (operator === '<<' || operator === '>>') {
      const instruction = operator === '<<' ? simd.shl : scalar === 'u32' ? simd.shrUnsigned : simd.shrSigned;
      if (typeof b !== 'number') {
        push(a);
        emit(op.i32, ...signed(b.bits));
        vector(instruction);
        return keep();
      }
      // One instruction shifts all lanes by one amount; lanes that each bring their own go singly.
      const alone = operator === '<<' ? 0x74 : scalar === 'u32' ? 0x76 : 0x75;
      return eachLane(true, (lane) => {
        for (const operand of [a, b]) {
          push(operand);
          vector(simd.extractInt, lane);
        }
        emit(alone);
      });
    }
    return apply((scalar === 'f32' ? floatArithmetic : intArithmetic)[operator]!, a, b);
  }

  function builtin(name: string, args: Operand[][]): Operand[] {
    const [first] = args;
    if (name === 'any') return [first.reduce((a, b) => apply(simd.or, a, b))];
    const dot = (p: Operand[], q: Operand[]) => p.map((a, i) => apply(simd.mul, a, q[i])).reduce((sum, term) => apply(simd.add, sum, term));
    if (name === 'dot') return [dot(first, args[1])];
    if (name === 'length') return [apply(simd.sqrt, dot(first, first))];
    return first.map((x, i) => {
      const y = args[1]?.[i];
      const z = args[2]?.[i];
      switch (name) {
        case 'floor': return apply(simd.floor, x);
        case 'abs': return apply(simd.abs, x);
        case 'sqrt': return apply(simd.sqrt, x);
        case 'fract': return apply(simd.sub, x, apply(simd.floor, x));
        case 'min': return apply(simd.min, x, y);
        case 'max': return apply(simd.max, x, y);
        case 'step': return apply(simd.andnot, float(1), apply(comparisons['<'][0], y, x));
        case 'select':
          for (const operand of [y, x, z]) push(operand);
          vector(simd.select);
          return keep();
        case 'mix': return apply(simd.add, x, apply(simd.mul, apply(simd.sub, y, x), z));
        case 'smoothstep': {
          const ratio = apply(simd.div, apply(simd.sub, z, x), apply(simd.sub, y, x));
          const t = apply(simd.min, apply(simd.max, ratio, float(0)), float(1));
          return apply(simd.mul, apply(simd.mul, t, t), apply(simd.sub, float(3), apply(simd.mul, float(2), t)));
        }
        default: return eachLane(false, (lane) => {
          push(x);
          vector(simd.extractFloat, lane);
          emit(op.call, IMPORTED.indexOf(name as (typeof IMPORTED)[number]));
        });
      }
    });
  }

  function evaluate(expr: Expr): Operand[] {
    const { scalar } = expr.type;
    switch (expr.op) {
      case 'const': return expr.value.map((v) => (scalar === 'f32' ? float(v) : { bits: v | 0 }));
      case 'read': return readVariable(expr.variable);
      case 'element': return loadParticles(evaluate(expr.index)[0]);
      case 'texel': return texel ?? (() => { throw new RangeError('Only the entry point may read a picture'); })();
      case 'swizzle': {
        const of = evaluate(expr.of);
        return expr.indices.map((i) => of[i]);
      }
      case 'negate': return evaluate(expr.of).map((v) => apply(scalar === 'f32' ? simd.neg : simd.negInt, v));
      case 'not': return evaluate(expr.of).map((v) => apply(simd.not, v));
      case 'convert': {
        const from = expr.of.type.scalar;
        const of = evaluate(expr.of);
        // True is a lane of ones: what it keeps of a 1 is the 1.
        if (from === 'bool') return of.map((v) => apply(simd.and, v, scalar === 'f32' ? float(1) : { bits: 1 }));
        if (scalar === 'f32') return of.map((v) => apply(from === 'u32' ? simd.unsignedToFloat : simd.signedToFloat, v));
        if (from !== 'f32') return of;
        return scalar === 'u32'
          ? of.map((v) => apply(simd.floatToUnsigned, apply(simd.min, v, float(LAST_UNSIGNED))))
          : of.map((v) => apply(simd.floatToSigned, apply(simd.min, v, float(LAST_SIGNED))));
      }
      case 'binary': {
        const left = evaluate(expr.left);
        const right = evaluate(expr.right);
        return left.map((a, i) => binary(expr.operator, a, right[i], expr.left.type.scalar));
      }
      case 'builtin': return builtin(expr.name, expr.args.map(evaluate));
      case 'construct': return expr.parts.flatMap(evaluate);
      case 'call': {
        expr.args.flatMap(evaluate).forEach(push);
        emit(op.call, ...unsigned(indexOf.get(expr.callee)!));
        // Results come off the stack last first.
        return Array.from({ length: expr.type.size }, keep).reverse();
      }
    }
  }

  // ── Statements ──

  const results = func?.returns ? Array.from({ length: func.returns.size }, local) : [];
  /** Lanes that have already returned. */
  const gone = local();
  const mayReturn = (statements: Statement[]): boolean =>
    statements.some((statement) => statement.op === 'return' || (statement.op === 'if' && (mayReturn(statement.then) || mayReturn(statement.otherwise))));

  /** Writes only the lanes in `mask`; `null` means all of them. */
  function assign(target: number, value: Operand, mask: number | null) {
    push(value);
    if (mask !== null) {
      push(target);
      push(mask);
      vector(simd.select);
    }
    emit(op.set, ...unsigned(target));
  }

  /** Compiles a block for the lanes in `mask` and returns the mask of those that reach its end. */
  function run(statements: Statement[], mask: number | null): number | null {
    for (const statement of statements) {
      switch (statement.op) {
        case 'set': {
          const { variable, indices } = statement;
          const value = evaluate(statement.value);
          let target = locals.get(variable);
          const fresh = !target; // Its declaration: no lane has an older value to keep.
          if (!target) {
            target = Array.from({ length: variable.type.size }, local);
            locals.set(variable, target);
          }
          // Copy first: `v.xy = v.yx` must read both components before it writes either.
          const copies = value.map((v) => {
            if (typeof v !== 'number' || !target.includes(v)) return v;
            push(v);
            return keep();
          });
          (indices ?? target.map((_, i) => i)).forEach((component, i) => assign(target[component], copies[i], fresh ? null : mask));
          break;
        }
        case 'store':
          storeParticles(evaluate(statement.index)[0], columns(evaluate(statement.value)), mask);
          break;
        case 'return':
          if (statement.value) evaluate(statement.value).forEach((v, i) => assign(results[i], v, mask));
          if (mask !== null) assign(gone, apply(simd.or, gone, mask), null);
          return mask; // Anything after a return in the same block is unreachable.
        case 'if': {
          const condition = evaluate(statement.condition)[0];
          const branch = (body: Statement[], wanted: Operand) => {
            if (!body.length) return;
            push(wanted);
            vector(simd.anyTrue);
            emit(op.if, NO_RESULT);
            push(wanted);
            run(body, keep());
            emit(op.end);
          };
          // Both masks before either branch: the first may assign to the very variable that was tested.
          const taken = mask === null ? condition : apply(simd.and, mask, condition);
          const [left] = statement.otherwise.length ? columns([mask === null ? apply(simd.not, condition) : apply(simd.andnot, mask, condition)]) : [zero];
          branch(statement.then, taken);
          branch(statement.otherwise, left);
          if (mayReturn([statement])) mask = mask === null ? apply(simd.not, gone) : apply(simd.andnot, mask, gone);
          break;
        }
      }
    }
    return mask;
  }

  /** Shuffles need locals: constants are put into one first. */
  function columns(operands: Operand[]) {
    return operands.map((operand) => {
      if (typeof operand === 'number') return operand;
      push(operand);
      return keep();
    });
  }

  /** Runs an entry point: `given` holds its inputs by slot. Returns its outputs by slot; without one it is the particle. */
  function enter(shader: Shader, given: Map<string | undefined, number[]>) {
    push(zero);
    emit(op.set, ...unsigned(gone));
    for (const variable of shader.interface) {
      if (variable.space === 'input') {
        const known = given.get(variable.slot) ?? (variable.slot === undefined && loadParticles(null));
        if (known) locals.set(variable, known);
      } else if (variable.space === 'index') {
        emit(op.get, 0);
        vector(simd.splat);
        vector(simd.const, ...lanes.flatMap((lane) => [lane, 0, 0, 0]));
        vector(simd.addInt);
        locals.set(variable, columns([keep(), zero, zero].slice(0, variable.type.size)));
      } else locals.set(variable, columns(Array<Operand>(variable.type.size).fill(zero)));
    }
    run(shader.entry.body, null);
    return new Map(shader.interface.flatMap((variable) => (variable.space === 'output' ? [[variable.slot, locals.get(variable)!]] : [])));
  }

  /** Bytes to the fractions they stand for, a pixel in each lane, and back. */
  const fractions = (pixels: number) => lanes.map((channel) => {
    push(pixels);
    emit(op.i32, ...signed(channel * 8));
    vector(simd.shrUnsigned);
    return apply(simd.div, apply(simd.unsignedToFloat, apply(simd.and, keep(), { bits: 0xff })), float(255));
  });
  const bytes = (components: number[]) => components.map((value, channel) => {
    const within = apply(simd.min, apply(simd.max, value, float(0)), float(1));
    push(apply(simd.floatToUnsigned, apply(simd.add, apply(simd.mul, within, float(255)), float(0.5))));
    emit(op.i32, ...signed(channel * 8));
    vector(simd.shl);
    return keep();
  }).reduce((a, b) => apply(simd.or, a, b));

  if (part) {
    emit(op.loop, NO_RESULT);
    if (part.does === 'move') {
      // All state is read before any is written.
      const particle = enter(part.shader, new Map()).get(undefined);
      if (particle) storeParticles(null, particle, null);
    } else if (part.does === 'place') {
      const point = enter(part.vertex, new Map());
      const [x, y, , w] = point.get('position')!;
      storeParticles(null, [x, y, w, point.get('size')![0]], null, at.points);
      storeParticles(null, enter(part.fragment, point).get('target')!, null, at.inks);
    } else {
      const made = local();
      push(zero);
      emit(op.set, ...unsigned(made), op.get, 0);
      vector(simd.load, ...memory(0));
      const pixels = keep();
      // Blank stays blank, and most of a picture is.
      push(pixels);
      vector(simd.anyTrue);
      emit(op.if, NO_RESULT);
      texel = fractions(pixels);
      push(bytes(enter(part.shader, new Map()).get('target')!));
      emit(op.set, ...unsigned(made), op.end, op.get, 1);
      push(made);
      vector(simd.store, ...memory(0));
    }
    const step = part.does === 'paint' ? [0, 1] : [0];
    for (const index of step) emit(op.get, index, op.i32, part.does === 'paint' ? 16 : LANES, op.add, op.set, index);
    emit(op.get, 0, op.get, step.length, op.lessThan, op.branchIf, 0, op.end);
  } else {
    let next = 0;
    for (const param of func!.params) locals.set(param, Array.from({ length: param.type.size }, () => next++));
    run(func!.body, null);
    results.forEach(push);
  }
  emit(op.end);

  const body = [...list([[...unsigned(count), V128]]), ...code];
  return [...unsigned(body.length), ...body];
}

/** Puts parts into one module, each under its name, with room for `capacity` particles. */
export function assemble(parts: Record<string, Part>, capacity: number): { bytes: Uint8Array<ArrayBuffer>; at: Places } {
  const shaders = Object.values(parts).flatMap(shadersOf);
  const uniforms = new Map<Variable, number>();
  let below = 0;
  for (const shader of shaders) {
    for (const variable of shader.uniforms) uniforms.set(variable, below + variable.offset);
    below += Math.ceil(shader.uniformSize / 16) * 16;
  }
  if (below > STATE_OFFSET) throw new RangeError('The uniform block does not fit below the particles');
  const block = Math.ceil(capacity / LANES) * LANES * 16;
  const drawn = Object.values(parts).some(({ does }) => does === 'place') ? block : 0;
  const points = STATE_OFFSET + block;
  const at = { uniforms, points, inks: points + drawn, end: points + 2 * drawn };

  const functions = shaders.flatMap((shader) => shader.functions.filter((func) => func !== shader.entry));
  const indexOf = new Map(functions.map((func, i) => [func, IMPORTED.length + i]));
  const signatures = [
    ...functions.map((func) => signature(Array<number>(func.params.reduce((sum, param) => sum + param.type.size, 0)).fill(V128), Array<number>(func.returns?.size ?? 0).fill(V128))),
    ...Object.values(parts).map(({ does }) => signature(Array<number>(does === 'paint' ? 3 : 2).fill(I32), [])),
  ];

  const bytes = Uint8Array.from([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, // "\0asm", version 1.
    ...section(1, list([signature([F32], [F32]), ...signatures])),
    ...section(2, list(IMPORTED.map((name) => [...named('math'), ...named(name), 0x00, 0x00]))),
    ...section(3, list(signatures.map((_, i) => unsigned(i + 1)))),
    ...section(5, list([[0x00, ...unsigned(Math.ceil(at.end / PAGE))]])),
    ...section(7, list([
      ...Object.keys(parts).map((name, i) => [...named(name), 0x00, ...unsigned(IMPORTED.length + functions.length + i)]),
      [...named('memory'), 0x02, 0x00],
    ])),
    ...section(10, list([...functions, ...Object.values(parts)].map((what) => compileFunction(what, indexOf, at)))),
  ]);
  return { bytes, at };
}

/** Compiles a shader into the bytes of a WebAssembly module with room for `capacity` particles. */
export function generate(shader: Shader, capacity: number): Uint8Array<ArrayBuffer> {
  if (shader.stage !== 'update') throw new RangeError('Only shaders that move particles stand alone; the others draw what one of them moved');
  return assemble({ run: { does: 'move', shader } }, capacity).bytes;
}

export type Program = {
  /** Sets one uniform, by the name the shader gives it. */
  set(name: string, value: readonly number[]): void;
  /** The particle buffer, four floats each, live: written before a run, read after it. */
  state: Float32Array<ArrayBuffer>;
  /** Advances particles `first` to `end`, in place. Both are rounded out to whole groups of four. */
  run(first: number, end: number): void;
};

/** What a generated module asks of its host. */
export const imports = { math: { exp, sin, cos } satisfies Record<(typeof IMPORTED)[number], (x: number) => number> };

/** Compiles and starts a shader. Several instances of one module can run with separate memories. */
export async function load(shader: Shader, capacity: number, bytes = generate(shader, capacity)): Promise<Program> {
  return connect(shader, capacity, (await WebAssembly.instantiate(bytes, imports)).instance);
}

/** Writes one uniform of a shader into memory. */
export function write(buffer: ArrayBuffer, shader: Shader, name: string, value: readonly number[], places?: Places['uniforms']) {
  const variable = shader.uniforms.find((uniform) => uniform.name === name);
  if (!variable) throw new RangeError(`The shader has no uniform ${name}`);
  const { scalar, size } = variable.type;
  const offset = places?.get(variable) ?? variable.offset;
  const words = new (scalar === 'f32' ? Float32Array : Uint32Array)(buffer, offset, size);
  for (let k = 0; k < size; k++) words[k] = value[k];
}

/** Gives a started module's memory and entry point their names back. */
export function connect(shader: Shader, capacity: number, instance: WebAssembly.Instance): Program {
  const { memory, run } = instance.exports as { memory: WebAssembly.Memory; run: (first: number, end: number) => void };
  const state = new Float32Array(memory.buffer as ArrayBuffer, STATE_OFFSET, Math.ceil(capacity / LANES) * LANES * 4);

  return {
    state,
    set: (name, value) => write(memory.buffer, shader, name, value),
    run(first, end) {
      if (first < 0 || end * 4 > state.length) throw new RangeError('Particles out of range');
      if (end > first) run(first - (first % LANES), end);
    },
  };
}
