/**
 * # Macros and other directives
 *
 * Shaders in the wild begin with `#define`. This is the part of the preprocessor that they use: macros with and without arguments, and
 * `#if` with sums and comparisons of whole numbers. What a macro stands for takes the place of its name, but says it is from there: a
 * value computed inside it is shown where the macro is used.
 *
 * The other directives speak to a compiler, and here that is this one. What changes nothing is let through, and the rest is refused.
 */

import { operate } from './interpret.ts';
import type { Operator } from './ir.ts';
import { DEEPEST, ShaderError, TOO_DEEP, tokenize, wholeOf, type Token } from './lexer.ts';

type Macro = { params: string[] | null; body: Token[] };

/** Macros can double themselves at every step. This is where that ends. */
const MOST = 40_000;

/** Extensions that WebGL 2 has made a part of the language: to ask for one changes nothing. */
const BUILT_IN = /^GL_(?:OES_standard_derivatives|EXT_(?:shader_texture_lod|draw_buffers|frag_depth))$/;

/** How strongly an operator of `#if` holds, and what it does. */
const RANKS: Record<string, number> = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
const calculate = (sign: string, a: number, b: number): number => {
  switch (sign) {
    case '||': return Number(!!a || !!b);
    case '&&': return Number(!!a && !!b);
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return Math.trunc(a / b);
    case '%': return a % b;
    default: return operate(sign as Operator, a, b, 'i32');
  }
};

/** The tokens that remain for the parser: no comments, no directives, no macros. */
export function preprocess(source: string): Token[] {
  /** What every GPU defines by itself. */
  const macros = new Map<string, Macro>(
    [['GL_ES', '1'], ['__VERSION__', '300'], ['GL_FRAGMENT_PRECISION_HIGH', '1']].map(([name, text]) => [name, { params: null, body: [{ kind: 'number', text, start: 0, end: 0 }] }]),
  );
  const out: Token[] = [];
  let steps = 0;
  /** Macros within macros, at the moment. */
  let within = 0;
  /** For each `#if` around: whether its part counts, and whether an earlier one did. */
  const open: Array<{ on: boolean; done: boolean }> = [];
  const fail = (message: string, at: number): never => {
    throw new ShaderError(message, source, at);
  };

  /** The answer to an `#if`: macros are replaced, `defined` is asked, and any other name counts as 0. */
  function holds(text: string, start: number): boolean {
    const asked = text.replace(/\bdefined\s*(?:\(\s*(\w+)\s*\)|(\w+))/g, (_, a, b) => (macros.has(a ?? b) ? '1' : '0'));
    const tokens: Token[] = [];
    expand(tokenize(asked), [], { kind: 'name', text: '#if', start, end: start }, (token) => tokens.push(token));
    let at = 0;
    const no = (): never => fail('This condition cannot be read', start);
    let depth = 0;
    function operand(): number {
      if (++depth > DEEPEST) fail(TOO_DEEP, start);
      const answer = part();
      depth -= 1;
      return answer;
    }
    function part(): number {
      const { kind, text: word } = tokens[at++] ?? no();
      if (word === '(') {
        const inner = sum(1);
        return tokens[at++]?.text === ')' ? inner : no();
      }
      if (kind === 'symbol') return word === '!' ? Number(!operand()) : word === '-' ? -operand() : word === '+' ? operand() : no();
      return kind === 'name' ? 0 : kind === 'number' && !Number.isNaN(wholeOf(word)) ? wholeOf(word) : no();
    }
    function sum(least: number): number {
      let left = operand();
      for (let rank; (rank = RANKS[tokens[at]?.text ?? ''] ?? 0) >= least; ) {
        const { text: sign } = tokens[at++];
        left = calculate(sign, left, sum(rank + 1));
      }
      return left;
    }
    const answer = sum(1);
    return tokens[at]?.kind === 'end' ? answer !== 0 : no();
  }

  function directive({ text, start }: Token) {
    const [, word = '', rest = ''] = /^#\s*(\w*)\s*(.*)$/.exec(text.replace(/\\\r?\n/g, ' ').replace(/\/\/.*|\/\*.*?\*\//g, ' ').trim()) ?? [];
    const counts = open.every(({ on }) => on);
    const top = open.at(-1);
    switch (word) {
      case 'if': case 'ifdef': case 'ifndef': {
        // Inside a part that is left out nothing is asked.
        const on = counts && (word === 'if' ? holds(rest, start) : macros.has(rest) === (word === 'ifdef'));
        return void open.push({ on, done: on || !counts });
      }
      case 'elif': case 'else':
        if (!top) return fail(`#${word} without #if`, start);
        top.on = !top.done && (word === 'else' || holds(rest, start));
        top.done ||= top.on;
        return;
      case 'endif':
        return void (open.pop() ?? fail('#endif without #if', start));
    }
    if (!counts) return;
    if (word === 'define') {
      const [, name, list, body] = /^(\w+)(?:\(([^)]*)\))?(.*)$/.exec(rest) ?? fail('Expected a name', start);
      const params = list === undefined ? null : list.trim() ? list.split(',').map((param) => param.trim()) : [];
      const tokens = tokenize(body).filter(({ kind }) => kind !== 'comment' && kind !== 'end');
      if (tokens.some(({ kind }) => kind === 'directive')) fail('# and ## in a macro are not understood', start);
      macros.set(name, { params, body: tokens });
    } else if (word === 'undef') macros.delete(rest);
    else if (word === 'extension') extension(rest, start);
    else if (word === 'version') {
      if (!/^300\s+es$/.test(rest)) fail(`#version ${rest} is another language than the one a browser takes here. Write #version 300 es, or leave it out`, start);
      if (out.length) fail('#version has to come before everything else', start);
    } else if (word === 'error') fail(`This shader refuses to be compiled: ${rest || 'it says #error'}`, start);
    else if (word === 'include') fail('#include has no other file to read here. Paste its text in this place', start);
    // A hint to some compiler, and line numbers for another text than this one.
    else if (!/^(?:pragma|line)?$/.test(word)) fail(`#${word} is not a directive of GLSL`, start);
  }

  /** Of extensions a shader may only ask for what it can have, or say that it can do without. */
  function extension(rest: string, start: number) {
    const [, name = '', how = ''] = /^(\w+)\s*:\s*(require|enable|warn|disable)$/.exec(rest) ?? fail('Expected an extension and what to do with it, as in #extension GL_OES_standard_derivatives : enable', start);
    if (name === 'all' && /^[re]/.test(how)) fail(`#extension all can be told to warn or to disable, not to ${how}`, start);
    if (how === 'require' && !BUILT_IN.test(name)) fail(`This shader cannot do without ${name}, and there are no extensions here`, start);
  }

  /** Replaces macros in a list of tokens. `from`: where all of them are said to be, once one macro is around. */
  function expand(tokens: Token[], hidden: readonly string[], from: Token | null, give: (token: Token) => void) {
    if (++within > DEEPEST) fail(TOO_DEEP, (from ?? tokens[0]).start);
    for (let i = 0; i < tokens.length; i++) {
      if (++steps > MOST) fail('These macros grow without end', (from ?? tokens[i]).start);
      const token = tokens[i];
      const macro = token.kind === 'name' && !hidden.includes(token.text) ? macros.get(token.text) : undefined;
      if (token.kind === 'directive' && !from) {
        directive(token);
        continue;
      }
      if (!from && open.some(({ on }) => !on)) continue;
      if (!macro || (macro.params && tokens[i + 1]?.text !== '(')) {
        give(from ? { ...token, start: from.start, end: from.end } : token);
        continue;
      }
      const args: Token[][] = [];
      let last = i;
      if (macro.params) {
        let depth = 0;
        for (last = i + 1; ; last++) {
          const each = tokens[last] ?? fail(`${token.text} is never closed`, (from ?? token).start);
          if (/^[([]$/.test(each.text)) depth += 1;
          if (/^[)\]]$/.test(each.text)) depth -= 1;
          if (depth === 0) break;
          if (depth === 1 && (each.text === ',' || last === i + 1)) args.push([]);
          else args.at(-1)!.push(each);
        }
        if (args.length === 1 && !args[0].length) args.pop();
        if (args.length !== macro.params.length) fail(`${token.text} takes ${macro.params.length} arguments`, (from ?? token).start);
      }
      const place = from ?? { ...token, end: tokens[last].end };
      const body = macro.body.flatMap((each) => {
        const which = each.kind === 'name' && macro.params ? macro.params.indexOf(each.text) : -1;
        if (which < 0) return [each];
        const given: Token[] = [];
        expand(args[which], hidden, place, (one) => given.push(one));
        return given;
      });
      expand(body, [...hidden, token.text], place, give);
      i = last;
    }
    within -= 1;
  }

  expand(tokenize(source).filter(({ kind }) => kind !== 'comment'), [], null, (token) => out.push(token));
  if (open.length) fail('#if without #endif', source.length);
  return out;
}
