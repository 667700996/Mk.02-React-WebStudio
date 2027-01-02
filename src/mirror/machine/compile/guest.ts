/**
 * # Something else in the place of a value
 *
 * Whoever asks what would be if a value were another one writes down that other one as an expression: `it + 1`, `[]`, `!it`, or anything
 * that could stand there. It is not put into the text of the file. The text stays as it is, and so does every step that is written for it. The
 * expression is read behind the end of the file, as a guest. Only its names are looked up as though it stood where the value does, so it
 * can speak of every variable that is known there, and under `it` it finds the value whose place it takes.
 *
 * The program is the same with a guest and without one until the machine says that its time has come. This makes two runs comparable: what
 * is different between them is different because of the guest, as nothing else is.
 */

import { SourceError } from '../../language/lexer.ts';
import { parse } from '../../language/parse.ts';
import { eachChild, type Expression, type Node, type Span } from '../../language/syntax.ts';

/** `place`: the number of the expression among those of the file that tell their value, and `text`: what is to be there instead. */
export type Change = Span & { place: number; text: string };
/** The change as an expression, which begins behind the end of the file. */
export type Guest = Span & { place: number; node: Expression; /** The text of the file with that of the guest behind it. */ source: string };

/** Under this name a guest finds the value that would have been there. */
export const IT = 'it';

const FUNCTIONS = /^(Arrow)?Function|^Class/;
/** Why some things cannot be said there. A function is stopped halfway or knows a parent only if it was written so, and no guest can change that. */
const REFUSED: Partial<Record<Node['type'], string>> = { AwaitExpression: 'Nothing can be waited for here', YieldExpression: 'Nothing can be waited for here', Super: 'super cannot be used here' };
function refusedIn(node: Node, isOutermost = true): Node | null {
  if (node.type === 'Super' || (isOutermost && node.type in REFUSED)) return node;
  // An arrow has nothing of its own but that it may wait.
  const isArrow = node.type === 'ArrowFunctionExpression';
  let found: Node | null = null;
  if (isArrow || !FUNCTIONS.test(node.type)) eachChild(node, (child) => void (found ??= refusedIn(child, isOutermost && !isArrow)));
  return found;
}
/** What is wrong with a guest, in the words of a reader, if that was found only when it was put in its place. `from`: where its text begins. */
export function refusalOf(error: unknown, text: string, from: number): unknown {
  // How deep one can go is only found out by going too far.
  if (error instanceof RangeError) return new SourceError('This is nested too deep to be run', text, 0);
  return error instanceof SourceError ? new SourceError(error.reason, text, error.at - from) : error;
}

/** Throws a SourceError, whose place is one in the text of the change, if that is no expression. */
export function guestOf(source: string, { at, end, place, text }: Change, jsx: boolean): Guest {
  const before = `${source}\n(`;
  const fail = (words: string, from: number): never => {
    throw new SourceError(words, text, Math.max(0, Math.min(text.length, from - before.length)));
  };
  if (!text.trim()) fail('There is nothing to put there', before.length);
  const read = (open = '(', close = ')', blame = '') => {
    try {
      // A comment at its end must not swallow the bracket.
      return parse(`${' '.repeat(source.length + 1)}${open}${text}\n${close}`, jsx).program.body;
    } catch (error) {
      // Nobody wrote the bracket that stands behind it.
      if (!(error instanceof SourceError)) throw error;
      const letter = error.at - before.length;
      if (blame || !error.reason.startsWith('Expected')) return fail(blame || error.reason, error.at);
      return fail(letter > text.length ? 'Something is missing at the end' : isWhole(text.slice(0, letter)) ? 'This is more than one expression' : error.reason, error.at);
    }
  };
  const isWhole = (part: string) => {
    try {
      const [only, more] = parse(`(${part}\n)`, jsx).program.body;
      return only?.type === 'ExpressionStatement' && !more;
    } catch {
      return false;
    }
  };
  const [first, second] = read();
  if (first?.type !== 'ExpressionStatement' || second) return fail('This is more than one expression', second?.at ?? before.length);
  // Whoever closes the bracket and opens another one is found out by one of another kind.
  read('[', ']', 'A bracket is closed here that was never opened');
  let refused: Node | null = null;
  try {
    refused = refusedIn(first.expression);
  } catch (error) {
    throw refusalOf(error, text, 0);
  }
  if (refused) fail(REFUSED[refused.type]!, refused.at);
  return { at, end, place, node: first.expression, source: `${before}${text}\n)` };
}
