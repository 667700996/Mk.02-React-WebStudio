/** A whole module in steps, with a list of what it needs and what it gives away. */

import { parse } from '../../language/parse.ts';
import type { ModuleName, Program, Statement } from '../../language/syntax.ts';
import type { FunctionCode, SourceFile } from '../frame.ts';
import { createCompiler } from './compiler.ts';
import { guestOf, refusalOf, type Change, type Guest } from './guest.ts';
import { createExpressions } from './expressions.ts';
import { createFunctions } from './functions.ts';
import { createPatterns } from './patterns.ts';
import { createStatements } from './statements.ts';
import { variablesOf, type Variable } from './variables.ts';

export type ModuleCode = {
  file: SourceFile;
  code: FunctionCode;
  /** The modules it needs, in the order in which it names them. */
  needs: string[];
  /** Its own variables that stand for one of another module. `name`: null for the module as a whole. */
  imports: { variable: Variable; from: string; name: string | null }[];
  /** What others can ask it for: a variable of its own, or something that it only hands on. */
  exports: Map<string, Variable | { from: string; name: string | null }>;
  /** Modules of which it hands on everything. */
  handsOn: string[];
};

const textOf = (name: ModuleName) => (name.type === 'Identifier' ? name.name : String(name.value));

/** `isWatched`: whether every expression tells what it came to. `change`: what may take the place of one of them, if the machine says so. */
export function compileModule(path: string, source: string, isWatched = false, change: Change | null = null): ModuleCode {
  const isJsx = path.endsWith('x');
  const { program } = parse(source, isJsx);
  if (!change) return write(path, source, program, isWatched, null);
  const guest = guestOf(source, change, isJsx);
  try {
    return write(path, source, program, isWatched, guest);
  } catch (error) {
    throw refusalOf(error, change.text, guest.source.length - change.text.length - 2);
  }
}

function write(path: string, source: string, program: Program, isWatched: boolean, guest: Guest | null): ModuleCode {
  const file: SourceFile = { path, source: guest?.source ?? source, spans: [] };
  const variables = variablesOf(program, guest);
  const compiler = createCompiler(file, variables, isWatched, guest);
  for (const create of [createExpressions, createPatterns, createFunctions, createStatements]) Object.assign(compiler.parts, create(compiler, compiler.parts));

  const needs: string[] = [];
  const need = (source: { value: unknown }) => {
    const from = String(source.value);
    if (!needs.includes(from)) needs.push(from);
    return from;
  };
  const imports: ModuleCode['imports'] = [];
  const exports: ModuleCode['exports'] = new Map();
  const handsOn: string[] = [];
  const visit = (node: Statement) => {
    if (node.type === 'ImportDeclaration' && node.importKind === 'value') {
      const values = node.specifiers.filter((each) => each.type !== 'ImportSpecifier' || each.importKind === 'value');
      if (node.specifiers.length && !values.length) return;
      const from = need(node.source);
      for (const each of values) {
        const name = each.type === 'ImportSpecifier' ? textOf(each.imported) : each.type === 'ImportDefaultSpecifier' ? 'default' : null;
        imports.push({ variable: variables.of(each.local.at)!, from, name });
      }
    } else if (node.type === 'ExportAllDeclaration' && node.exportKind === 'value') {
      const from = need(node.source);
      if (node.exported) exports.set(textOf(node.exported), { from, name: null });
      else handsOn.push(from);
    } else if (node.type === 'ExportNamedDeclaration' && node.source && node.exportKind === 'value') {
      const from = need(node.source);
      for (const each of node.specifiers) if (each.exportKind === 'value') exports.set(textOf(each.exported), { from, name: textOf(each.local) });
    }
  };
  program.body.forEach(visit);
  for (const [name, { value }] of variables.names.given) {
    const variable = value && variables.declaredAs(value);
    if (variable) exports.set(name, variable);
  }

  const code = compiler.within(program, {
    name: path, length: 0, isArrow: false, isAsync: true, isGenerator: false, makes: false, isClass: false, isDerived: false, span: program,
  }, () => {
    for (const variable of variables.in(program)) if (variable.kind === 'var') compiler.open(variable, false);
    compiler.parts.block(program.body);
    compiler.emit('UNDEFINED');
    compiler.emit('RETURN');
  });
  return { file, code, needs, imports, exports, handsOn };
}
