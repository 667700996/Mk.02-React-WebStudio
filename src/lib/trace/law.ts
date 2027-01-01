/**
 * # A flow of one's own
 *
 * Everything in the field follows from one function, the potential ψ(p, t): the flow is its curl. Where ψ is smooth, a curl neither
 * bunches particles nor thins them, so another ψ gives another field that works, except that a stream strong enough to cross the canvas
 * leaves the side it comes from emptier. ψ is written once, in either language. The compiler checks it, writes it in the other language,
 * puts it into both shaders and proves that the two still agree.
 *
 * A flow may come from a stranger, in a link. The compiler reads a language without loops, lets a potential know its place and the time
 * and nothing else, and counts what it will cost beforehand.
 */

import { updateVertex } from '../field/shaders.ts';
import { simulate } from '../field/wgsl.ts';
import { compileGlsl } from '../shader/glsl.ts';
import { carry, without } from '../shader/derive.ts';
import type { Expr, Func, Shader } from '../shader/ir.ts';
import { missingAtEnd, ShaderError, tokenize } from '../shader/lexer.ts';
import { compileWgsl } from '../shader/wgsl.ts';
import { writeFunctions } from '../shader/write.ts';
import { prove } from './prove.ts';
import type { Language } from './twin.ts';

/** The text between the brackets of `potential`, in both languages, the two whole shaders, and which was written by hand. */
export type Law = { written: Language; body: Record<Language, string>; source: Record<Language, string>; shader: Record<Language, Shader> };

/** What one may write at most, in characters. */
export const LONGEST = 3000;
/** How much more work than the site's own flow one may be. */
const HEAVIEST = 8;

const HEADS: Record<Language, string> = { wgsl: 'fn potential(p: vec2f, t: f32) -> f32 {', glsl: 'float potential(vec2 p, float t) {' };
export const SHIPPED: Record<Language, string> = { wgsl: simulate, glsl: updateVertex };
const COMPILERS = { wgsl: compileWgsl, glsl: compileGlsl };
/** What a potential may call, besides the built-in functions. */
const LENT = 'snoise';

/** Where the body stands in a source: from after the bracket to before the last. */
function bodyIn(language: Language): [number, number] {
  const source = SHIPPED[language];
  const start = source.indexOf(HEADS[language]) + HEADS[language].length;
  return [start, source.indexOf('\n}', start)];
}

const outdent = (text: string) => text.replace(/^ {2}/gm, '').trim();
const indent = (text: string) => `\n${text.replace(/^(?=.)/gm, '  ')}`;

function put(body: string, language: Language): string {
  const [start, end] = bodyIn(language);
  return SHIPPED[language].slice(0, start) + indent(body) + SHIPPED[language].slice(end);
}

/** The body as the site ships it. */
export const shippedBody = (language: Language) => outdent(SHIPPED[language].slice(...bodyIn(language)));

/** Checks what the compiler would let pass and a potential must not do. */
function inspect(potential: Func, source: string) {
  const fail = (message: string, at: number): never => {
    throw new ShaderError(message, source, at);
  };
  const walk = (part: unknown): void => {
    if (Array.isArray(part)) return part.forEach(walk);
    if (!part || typeof part !== 'object') return;
    const expr = part as Expr;
    if (expr.op === 'element' || (expr.op === 'read' && expr.variable.space !== 'local')) fail('Only p and t are known here', expr.start);
    if (expr.op === 'call' && expr.callee.name !== LENT) fail(`Only ${LENT} and the built-in functions can be called here`, expr.start);
    for (const [key, value] of Object.entries(part)) if (key !== 'callee' && key !== 'variable' && key !== 'type') walk(value);
  };
  walk(potential.body);
}

/** Operations in one step of a shader, those inside each call included. What a rule of the derivative uses twice counts twice. */
function operations(shader: Shader): number {
  const known = new Map<object, number>();
  const count = (part: unknown): number => {
    if (Array.isArray(part)) return part.reduce((sum: number, each) => sum + count(each), 0);
    if (!part || typeof part !== 'object') return 0;
    let sum = known.get(part);
    if (sum === undefined) {
      sum = 'op' in part ? 1 : 0;
      for (const [key, value] of Object.entries(part)) if (key !== 'type' && key !== 'variable') sum += count(key === 'callee' ? (value as Func).body : value);
      known.set(part, sum);
    }
    return sum;
  };
  return count(shader.entry.body);
}

/** The heaviest thing that is ever run of a flow: a step with its derivative. */
const weigh = (glsl: Shader) => operations(carry(without(glsl, 'random2')));
let shippedWeight = 0;

const potentialOf = (shader: Shader) => shader.functions.find(({ name }) => name === 'potential')!;

/** The same function in the other language, as the compiler writes it. */
function translate(shader: Shader, to: Language): string {
  const written = writeFunctions(shader.entry, to, { particle: 'particle', index: '0', result: 'result' }, ({ name }) => name.replace(/\W/g, '_'));
  const from = written.search(/^[^\n]*\bpotential\([^\n]*\{$/m);
  return outdent(written.slice(written.indexOf('{', from) + 1, written.indexOf('\n}', from)));
}

/** Puts a potential in force. Throws a `ShaderError` whose line and column are those of `body` if it will not do. */
export function enact(body: string, language: Language): Law {
  const text = body.replace(/\r\n?/g, '\n').replace(/\t/g, '  ');
  if (text.length > LONGEST) throw new ShaderError(`Too long: ${LONGEST} characters are the most`, text, LONGEST);
  // Where a line ends differs between the languages in these cases, so a comment could hide code from one of them.
  const odd = text.search(/[\\\v\f\u{85}\u{2028}\u{2029}]/u);
  if (odd >= 0) throw new ShaderError('This character is not allowed', text, odd);
  // A bracket too many would end the function, and what follows would be part of the site's own code.
  let depth = 0;
  for (const { text: symbol, start } of tokenize(text)) {
    if (symbol === '{') depth += 1;
    if (symbol === '}') depth -= 1;
    if (depth < 0) throw new ShaderError('This } closes nothing', text, start);
  }
  if (depth) throw new ShaderError('A } is missing', text, text.length);

  const other: Language = language === 'wgsl' ? 'glsl' : 'wgsl';
  const source = put(text, language);
  let shader: Shader;
  try {
    shader = COMPILERS[language](source);
    inspect(potentialOf(shader), source);
  } catch (error) {
    if (!(error instanceof ShaderError)) throw error;
    throw inBody(error, text, language);
  }
  const translated = translate(shader, other);
  const law = {
    written: language,
    body: { [language]: text, [other]: translated },
    source: { [language]: source, [other]: put(translated, other) },
    shader: { [language]: shader },
  } as Law;
  law.shader[other] = COMPILERS[other](law.source[other]);
  shippedWeight ||= weigh(compileGlsl(updateVertex));
  const heavy = weigh(law.shader.glsl) / shippedWeight;
  if (heavy > HEAVIEST) throw new ShaderError(`This would be ${Math.round(heavy).toLocaleString('en-US')} times the work of the site’s own, and ${HEAVIEST} times is the most`, text, 0);
  if (!prove(law.shader.wgsl, law.shader.glsl).proved) throw new Error('The translation could not be proved');
  return law;
}

/** An error of the whole source, told by its place in the part that somebody wrote. */
function inBody({ message, line, column }: ShaderError, text: string, language: Language): ShaderError {
  const before = SHIPPED[language].slice(0, bodyIn(language)[0]).split('\n').length;
  const lines = text.split('\n');
  const at = Math.min(Math.max(1, line - before), lines.length);
  const start = lines.slice(0, at - 1).reduce((sum, each) => sum + each.length + 1, 0);
  const past = line - before > lines.length;
  const within = past ? lines[at - 1].length : Math.min(lines[at - 1].length, Math.max(0, column - 3));
  const said = message.replace(/^\d+:\d+ /, '');
  return new ShaderError((past && missingAtEnd(said, '}', text)) || said, text, start + within);
}

/** What the site ships, in the same form. */
export const shippedLaw = (): Law => ({ written: 'wgsl', body: { wgsl: shippedBody('wgsl'), glsl: shippedBody('glsl') }, source: SHIPPED, shader: { wgsl: compileWgsl(simulate), glsl: compileGlsl(updateVertex) } });

/** Some to begin with. */
export const EXAMPLES: ReadonlyArray<{ name: string; body: string }> = [
  { name: 'Two gyres', body: `// Two eddies side by side, and a wall between them that sways.
let sway = 0.25 * sin(t * 0.6);
let x = p.x * 0.5 + 1.0;
let f = sway * x * x + (1.0 - 2.0 * sway) * x;
return 0.7 * sin(3.14159 * f) * sin(3.14159 * (p.y * 0.5 + 0.5));` },
  { name: 'A jet', body: `// A stream that winds its way between eddies.
let bend = 0.35 * sin(p.x * 2.6 - t * 0.35);
let d = (p.y - bend) / 0.28;
return -0.5 * d / sqrt(1.0 + d * d) + 0.12 * snoise(vec3f(p * 1.3, t * 0.06));` },
  { name: 'Rings', body: `// Rings that turn against each other and drift outwards.
let r = length(p + 0.25 * vec2f(sin(t * 0.21), cos(t * 0.17)));
return 0.16 * sin(r * 9.0 - t * 0.5) + 0.1 * snoise(vec3f(p, t * 0.05));` },
  { name: 'Marble', body: `// Noise bent by noise.
let q = vec2f(snoise(vec3f(p * 0.7, t * 0.04)), snoise(vec3f(p * 0.7 + 9.2, t * 0.04)));
return 0.7 * snoise(vec3f(p * 0.5 + q * 0.6, t * 0.03));` },
];

const KEY = 'flow';

/** A flow as the part of a link after the #. It is never sent to a server. */
export const toHash = (body: string, language: Language) => `#${KEY}=${language}.${encodeURIComponent(body)}`;

/** The flow in such a link, not yet checked, or null. */
export function fromHash(hash: string): { body: string; language: Language } | null {
  const [, language, body] = new RegExp(`^#${KEY}=(wgsl|glsl)\\.(.+)$`).exec(hash) ?? [];
  if (!body) return null;
  try {
    return { language: language as Language, body: decodeURIComponent(body) };
  } catch {
    return null; // Cut off in the middle of a letter.
  }
}
