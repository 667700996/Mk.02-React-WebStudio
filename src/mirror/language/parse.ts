/**
 * # Reading a program
 *
 * The parser is written in parts, one for each kind of thing that can stand in a program, and they call each other in every direction: a
 * statement holds expressions, one of those a function, and that has statements again. So the parts know only a list of what can be read,
 * and here the list is filled in.
 *
 * Every text comes to an end, and to one of two: a tree with all its tokens, or an error that says in words what is wrong and where.
 */

import { createCursor, type Grammar } from './cursor.ts';
import { createExpressions } from './expressions.ts';
import { createFunctions } from './functions.ts';
import { createJsx } from './jsx.ts';
import { SourceError, type Token } from './lexer.ts';
import { createLiterals } from './literals.ts';
import { createModules } from './modules.ts';
import { createPatterns } from './patterns.ts';
import { createStatements } from './statements.ts';
import type { Program, Span } from './syntax.ts';
import { createTypes } from './types.ts';

const PARTS = [
  createLiterals, createPatterns, createFunctions, createExpressions, createTypes, createJsx, createStatements, createModules,
];

export type Parsed = { program: Program; tokens: Token[]; comments: Span[] };

/** `jsx`: whether the text may have tags, as in files that end in .tsx. */
export function parse(source: string, jsx = false): Parsed {
  let place = () => 0;
  try {
    const cursor = createCursor(source, jsx);
    place = () => cursor.token.at;
    const grammar = {} as Grammar;
    for (const create of PARTS) Object.assign(grammar, create(cursor, grammar));
    const body = grammar.statements(true);
    if (cursor.token.kind !== 'end') cursor.fail(`${cursor.found()} closes nothing`);
    if (cursor.defaults.length) cursor.fail('A default makes sense only where an object is taken apart', cursor.defaults[0]);
    return { program: { type: 'Program', at: 0, end: source.length, body }, tokens: cursor.tokens, comments: cursor.comments };
  } catch (error) {
    // How deep one can go is only found out by going too far.
    if (error instanceof RangeError) throw new SourceError('This is nested too deep to be read', source, place());
    throw error;
  }
}
