/**
 * # Somebody else's shader
 *
 * The GLSL front end reads what this site's particles are written in, and no more. This one reads a fragment shader that a visitor
 * brings: with loops, matrices, macros, `?:`, parameters that are handed back, and the rest of the built-in functions. The result goes to
 * the interpreter, which then explains any pixel of it.
 *
 * One rule stands: it must be plain beforehand how often a loop runs at most (see `rounds.ts`), so that a page never runs a shader without
 * an end. From that follows the most work that a pixel can be, and there is a limit to it.
 */

import { describeType, sameType, type, type Expr, type Fragment, type Func, type Statement, type Type, type Variable, type WiderStatement } from './ir.ts';
import { DEEPEST, ShaderError, TOO_DEEP } from './lexer.ts';
import type { Values } from './library.ts';
import { preprocess } from './preprocess.ts';
import { RESERVED_GLSL } from './reserved.ts';
import { constantOf, countRounds } from './rounds.ts';
import { createFrontend, type Frontend } from './statements.ts';
import { createWider, NO_PICTURE, typeNamed } from './wider.ts';

/** Operations that a pixel may cost if every loop runs to its end. */
const MOST_WORK = 400_000;
/** A page has to typeset it, and a link may bring anything. */
const MOST_LINES = 1200;
const MOST_TEXT = 40_000;

const PRECISION = /^(?:highp|mediump|lowp)$/;
/** Words that a later GLSL took: names are free to use them in this one. */
const RESERVED: ReadonlySet<string> = new Set([...RESERVED_GLSL].filter((word) => !/^(?:buffer|shared|precise)$/.test(word)));

/** What the page can tell a shader, under the names in use. Places are in pixels, y up. */
const GIVEN: Array<[names: RegExp, what: Given]> = [
  [/^(?:u_|i|u)?resolution$/i, 'resolution'], [/^(?:u_|i|u)?(?:global)?time$/i, 'time'], [/^(?:u_|i|u)?(?:pointer|mouse)$/i, 'pointer'], [/^(?:u_|i|u)?frame$/i, 'frame'],
];
export type Given = 'resolution' | 'time' | 'pointer' | 'frame';
export const givenBy = (name: string) => GIVEN.find(([names]) => names.test(name))?.[1];

/** Shadertoy's shaders use these without a word. */
const TOY = [['iResolution', type('f32', 3)], ['iTime', type('f32')], ['iMouse', type('f32', 4)], ['iFrame', type('i32')]] as const;

const FROM_PLACE = 'All that this shader is handed is the place of its pixel. For a place from 0 to 1 write gl_FragCoord.xy / u_resolution.xy';

/** Goes through everything that can be called: nothing may call itself or go too deep, and whatever was promised has to be there. */
function checkCalls(functions: Iterable<Func>, constants: Statement[], promised: ReadonlySet<Func>, fail: (message: string, at: number) => never) {
  const [open, done] = [new Set<Func>(), new Set<Func>()];
  const seek = (part: unknown, depth: number): void => {
    if (typeof part !== 'object' || part === null) return;
    const node = part as { op?: string; start: number; callee: Func };
    if (node.op && depth > DEEPEST) fail(TOO_DEEP, node.start);
    if (node.op === 'call') follow(node.callee);
    for (const [key, value] of Object.entries(part)) if (!/^(?:variable|type|callee|counter|back)$/.test(key)) seek(value, node.op ? depth + 1 : depth);
  };
  const follow = (func: Func) => {
    if (done.has(func)) return;
    if (promised.has(func)) fail(`${func.name} is promised here and used, but never written`, func.start);
    if (open.has(func)) fail(`${func.name} calls itself on some way, and GLSL has no recursion`, func.start);
    open.add(func);
    seek(func.body, 0);
    done.add(func);
  };
  seek(constants, 0);
  for (const func of functions) if (!promised.has(func)) follow(func);
}

/** Operations in a part of the tree, with every loop run to its end and every call written out. */
function workOf(root: unknown): number {
  const known = new Map<object, number>();
  const visit = (part: unknown): number => {
    if (typeof part !== 'object' || part === null) return 0;
    if (Array.isArray(part)) return part.reduce((sum: number, each) => sum + visit(each), 0);
    const node = part as { op?: string; rounds?: number };
    if (known.has(node)) return known.get(node)!;
    let sum = node.op ? 1 : 0;
    for (const [key, value] of Object.entries(node)) if (!/^(?:variable|type|counter|back|params)$/.test(key)) sum += visit(value);
    if (node.op === 'loop') sum *= node.rounds!;
    known.set(node, sum);
    return sum;
  };
  return visit(root);
}

/** `trusted`: written by this page itself, so it may be as long as it likes. */
export function compileFragment(source: string, trusted = false): Fragment {
  if (!trusted && (source.length > MOST_TEXT || source.split('\n').length > MOST_LINES)) throw new ShaderError(`A shader may have ${MOST_LINES.toLocaleString('en-US')} lines and ${MOST_TEXT.toLocaleString('en-US')} letters here`, source, 0);
  /** The value of each constant that can be known by reading. */
  const settled = new Map<Variable, Values>();
  let loops = 0;
  /** The functions of the language that were written out for a call. */
  const natives: Func[] = [];
  const settledAs = (expr: Expr) => constantOf(expr, (variable) => settled.get(variable));

  const wider = createWider({
    fail: (message, at) => front.cursor.fail(message, at),
    constantOf: settledAs,
    output: () => connected.find(({ space }) => space === 'output')?.name,
    made: (func) => natives.push(func),
  });

  /** `float a = 1.0, b;` The type has been read. Without a value a variable is there and does nothing yet. */
  function declare({ cursor, define, local, given, settle }: Frontend, declared: Type, constant: boolean, start: number): Statement[] {
    const made: Statement[] = [];
    do {
      const own = made.length ? cursor.token.start : start;
      const name = cursor.name();
      if (cursor.is('[')) cursor.fail('Arrays are not followed here');
      const variable = local(name, declared, constant);
      if (cursor.accept('=')) {
        const value = settle(given(), declared.scalar);
        if (!sameType(declared, value.type)) cursor.fail(`${name} is ${describeType(declared)}, its value ${describeType(value.type)}`, value.start);
        const known = constant && settledAs(value);
        if (known) settled.set(variable, known);
        made.push({ start: own, end: cursor.last, op: 'set', variable, indices: null, value, how: 'born' });
      } else if (constant) cursor.fail(`${name} is constant and needs a value`);
      define(name, variable);
    } while (cursor.accept(','));
    cursor.expect(';');
    // All of them end with the line, so that something can be put after it.
    return made.map((each) => ({ ...each, end: cursor.last }));
  }

  /** What is done for its effect: a change or a call, or several with commas between them. */
  function actions(front: Frontend): Statement[] {
    const { cursor } = front;
    const made: Array<Statement | WiderStatement> = [];
    do {
      const { start, kind } = cursor.token;
      if (kind !== 'name' || cursor.after.text !== '(') {
        const each = front.assignment('');
        // One macro may stand for several of them, and then none has a place of its own.
        made.push(start < (made.at(-1)?.end ?? 0) && each.op === 'set' ? { ...each, how: 'unseen' } : each);
        continue;
      }
      const call = front.expression();
      if (call.op !== 'call') cursor.fail('This does nothing', start);
      made.push({ start, end: cursor.last, op: 'do', call });
    } while (cursor.accept(','));
    return made as Statement[];
  }

  const declares = ({ cursor: { token, after } }: Frontend) => token.kind === 'name' && (token.text === 'const' || PRECISION.test(token.text) || (typeNamed(token.text) !== undefined && after.text !== '('));
  function declaration(front: Frontend): Statement[] {
    const { start } = front.cursor.token;
    const constant = front.cursor.accept('const');
    return declare(front, takeType(), constant, start);
  }
  /** Statements that end with a semicolon, which is a part of the only one. */
  function ended({ cursor }: Frontend, made: Statement[]): Statement[] {
    cursor.expect(';');
    return made.length === 1 ? [{ ...made[0], end: cursor.last }] : made;
  }

  /** `for`, `while` and `do`: the same with more or less of a head. How often it runs is found out when all is read. */
  function loop(front: Frontend, returns: Type | null): Statement[] {
    const { cursor, scopes } = front;
    let { start } = cursor.token;
    const { text: word } = cursor.next();
    const made: Extract<WiderStatement, { op: 'loop' }> = { start, end: start, op: 'loop', first: [], condition: { start, end: start, op: 'const', type: type('bool'), value: [1] }, next: [], body: [], late: word === 'do', rounds: 0, counter: null };
    const ask = (close: string) => {
      made.condition = front.sequence();
      if (!sameType(made.condition.type, type('bool'))) cursor.fail('A condition must be a bool', made.condition.start);
      cursor.expect(close);
    };
    const round = () => {
      loops += 1;
      made.body = cursor.is('{') ? front.block(returns) : front.enclosed(returns);
      loops -= 1;
    };
    scopes.push(new Map());
    if (made.late) {
      round();
      ({ start } = cursor.token); // It is asked down here, so here is its line.
      cursor.expect('while');
    }
    cursor.expect('(');
    if (word === 'for') {
      if (!cursor.accept(';')) made.first = declares(front) ? declaration(front) : ended(front, actions(front));
      if (cursor.is(';')) made.condition = { ...made.condition, start: cursor.next().start, end: cursor.last - 1 };
      else ask(';');
      if (!cursor.is(')')) made.next = actions(front);
      cursor.expect(')');
    } else ask(')');
    if (made.late) cursor.expect(';');
    Object.assign(made, { start, end: cursor.last });
    if (!made.late) round();
    scopes.pop();
    return [made as unknown as Statement];
  }

  const front = createFrontend(source, {
    typeNamed,
    abstractLiterals: false,
    overloads: true,
    reserved: RESERVED,
    kept: /^(gl_|_?webgl_)|__/,
    texel: '',
    tokens: preprocess(source),
    wider,
    declaration: () => null,
    statement(front, returns) {
      const { cursor } = front;
      const { start, text, kind } = cursor.token;
      if (declares(front)) return declaration(front);
      if (cursor.is('{')) return front.block(returns);
      if (cursor.accept(';')) return [];
      if (kind === 'name' && /^(?:for|while|do)$/.test(text)) return loop(front, returns);
      if (cursor.is('discard')) cursor.fail('Every pixel has a colour here, so none can be discarded');
      if (cursor.is('switch')) cursor.fail('switch is not followed here; if does the same');
      if (cursor.is('break') || cursor.is('continue')) {
        if (!loops) cursor.fail(`${text} belongs in a loop`);
        cursor.next();
        cursor.expect(';');
        return [{ start, end: cursor.last, op: 'leave', how: text as 'break' | 'continue' } satisfies WiderStatement as unknown as Statement];
      }
      if (cursor.is('if') || cursor.is('return')) return null;
      return ended(front, actions(front));
    },
  });
  const { cursor, define, defineFunction, local } = front;
  const uniforms: Variable[] = [];
  const constants: Statement[] = [];
  const connected: Variable[] = [];

  function takeType(): Type {
    while (PRECISION.test(cursor.token.text)) cursor.next();
    const declared = typeNamed(cursor.token.text);
    if (!declared) return cursor.fail(cursor.is('struct') ? 'Structs are not followed here' : `Expected a type, found ${cursor.token.text}`);
    cursor.next();
    return declared;
  }

  const connect = (name: string, declared: Type, space: 'input' | 'output', slot: string): Variable => {
    const variable: Variable = { name, type: declared, space, offset: 0, constant: false, slot };
    connected.push(variable);
    return variable;
  };
  const give = (name: string, declared: Type, at: number) => {
    const what = givenBy(name) ?? cursor.fail(`Nobody here has a value for ${name}. There is u_resolution, u_time, u_pointer and u_frame`, at);
    const most = { resolution: 3, time: 1, pointer: 4, frame: 1 }[what];
    if (declared.columns || declared.scalar === 'bool' || declared.size > most || (declared.size === 1) !== (most === 1)) cursor.fail(`${name} is not ${describeType(declared)} here`, at);
    const variable: Variable = { name, type: declared, space: 'uniform', offset: uniforms.length * 16, constant: true };
    uniforms.push(variable);
    define(name, variable);
  };

  define('gl_FragCoord', { ...connect('gl_FragCoord', type('f32', 4), 'input', 'place'), constant: true });
  const toy = /\bmainImage\s*\(/.test(source) && !/\bvoid\s+main\s*\(/.test(source);
  if (toy) for (const [name, declared] of TOY) give(name, declared, 0);

  while (cursor.token.kind !== 'end') {
    const { start } = cursor.token;
    if (cursor.accept(';')) continue;
    if (cursor.accept('precision')) {
      takeType();
      cursor.expect(';');
      continue;
    }
    if (cursor.accept('layout')) while (!cursor.accept(')')) if (cursor.next().kind === 'end') cursor.fail('Expected )');
    if (cursor.accept('uniform')) {
      const declared = /^sampler/.test(cursor.token.text) ? cursor.fail(`A sampler reads a picture, and ${NO_PICTURE}`) : takeType();
      do give(cursor.token.text, declared, cursor.token.start);
      while (cursor.next() && cursor.accept(','));
      cursor.expect(';');
      continue;
    }
    if (/^(?:in|varying|attribute)$/.test(cursor.token.text)) cursor.fail(FROM_PLACE);
    if (cursor.accept('out')) {
      const declared = takeType();
      if (!sameType(declared, type('f32', 4)) || connected.length > 1) cursor.fail('A shader gives one vec4 here, its colour', start);
      const name = cursor.name();
      define(name, connect(name, declared, 'output', 'target'));
      cursor.expect(';');
      continue;
    }
    if (cursor.accept('const')) {
      constants.push(...declare(front, takeType(), true, start));
      continue;
    }

    const returns = cursor.accept('void') ? null : takeType();
    const at = cursor.token.start;
    const name = cursor.name();
    if (!cursor.is('(')) cursor.fail('A variable that every function can change is not followed here; make it const, or hand it over', at);
    const params: Variable[] = [];
    cursor.expect('(');
    if (cursor.is('void')) cursor.next();
    if (!cursor.accept(')')) {
      do {
        cursor.accept('const');
        const handed = cursor.accept('in') ? undefined : cursor.accept('out') ? 'out' : cursor.accept('inout') ? 'inout' : undefined;
        const declared = takeType();
        // Whoever does not use a parameter need not name it.
        const called = cursor.is(',') || cursor.is(')') ? '' : cursor.name();
        params.push({ ...local(called, declared, false), ...(handed && { handed }) });
        if (cursor.is('[')) cursor.fail('Arrays are not followed here');
      } while (cursor.accept(','));
      cursor.expect(')');
    }
    const entry = name === (toy ? 'mainImage' : 'main');
    if (cursor.accept(';')) {
      if (!entry) front.promise(name, params, returns, start);
      continue;
    }
    if (entry && toy) {
      if (params.length !== 2 || params[0].handed !== 'out' || !sameType(params[0].type, type('f32', 4)) || !sameType(params[1].type, type('f32', 2))) cursor.fail('Expected mainImage(out vec4 colour, in vec2 place)', at);
      params.splice(0, 2, connect(params[0].name, params[0].type, 'output', 'target'), connect(params[1].name, params[1].type, 'input', 'corner'));
    }
    defineFunction(name, params, returns, start, entry);
  }

  const functions = [...front.functions.values()].flat().filter((func) => !front.promised.has(func)).concat(natives);
  checkCalls([...front.functions.values()].flat(), constants, front.promised, cursor.fail);
  for (const func of functions) countRounds(func.body, settled, cursor.fail);
  const entry = front.functions.get(toy ? 'mainImage' : 'main')?.[0] ?? cursor.fail('There is no main function yet', 0);
  if (!connected.some(({ space }) => space === 'output')) cursor.fail('Nothing is given out yet. Write out vec4 colour; above, and set it in main', entry.start);
  const work = workOf([constants, entry]);
  if (work > MOST_WORK && !trusted) cursor.fail(`This may take ${work.toLocaleString('en-US')} operations for one pixel. The most here is ${MOST_WORK.toLocaleString('en-US')}`, entry.start);
  return { language: 'glsl', stage: 'own', source, functions, entry, interface: connected, returnSlot: null, uniforms, resources: [], uniformSize: uniforms.length * 16, constants, work };
}

/** What the page tells a shader about a moment. Sizes and places in pixels. */
export type Moment = { width: number; height: number; time: number; frame: number; pointer: { x: number; y: number } };

/** The value of each of its uniforms, and where its pixel is, for the interpreter. */
export function invocationFor({ uniforms }: Fragment, { width, height, time, frame, pointer }: Moment, x: number, y: number) {
  const values: Record<Given, number[]> = { resolution: [width, height, 1], time: [time], pointer: [pointer.x, pointer.y, 0, 0], frame: [frame] };
  return {
    uniforms: Object.fromEntries(uniforms.map(({ name, type: { size } }) => [name, values[givenBy(name)!].slice(0, size)])),
    // The centre of the pixel, at half the depth, as on a triangle that covers the picture.
    inputs: { place: [x + 0.5, y + 0.5, 0.5, 1], corner: [x + 0.5, y + 0.5] },
  };
}
