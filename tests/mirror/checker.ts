/**
 * Where TypeScript's own checker says that a name is defined, in the words of src/atlas. It works from the whole program and its types,
 * while the linker has only the texts, so that what both agree on cannot be a mistake they share.
 */

import path from 'node:path';
import ts from 'typescript';
import type { LinkedFile } from '../../src/atlas/linker.ts';
import { ROOT } from './judge.ts';

/** `texts`: programs that are not on the disk, or are to be read as they were. */
export function programOf(texts: ReadonlyMap<string, string>, options: ts.CompilerOptions = {}): ts.Program {
  const { config } = ts.readConfigFile(path.join(ROOT, 'tsconfig.json'), ts.sys.readFile);
  const settings = { ...ts.convertCompilerOptionsFromJson(config.compilerOptions, ROOT).options, incremental: false, ...options };
  const host = ts.createCompilerHost(settings, true);
  const given = new Map([...texts].map(([name, text]) => [path.join(ROOT, name), text]));
  const { readFile, fileExists } = host;
  host.readFile = (name) => given.get(name) ?? readFile(name);
  // A folder that nobody asks about cannot be missing.
  host.directoryExists = undefined;
  host.fileExists = (name) => given.has(name) || fileExists(name);
  host.getSourceFile = (name, target) => {
    const text = host.readFile(name);
    return text === undefined ? undefined : ts.createSourceFile(name, text, target, true);
  };
  return ts.createProgram([...given.keys()], settings, host);
}

/** Names that belong to a value or a type, and not to the place where they stand: what they are only shows once the type is known. */
function isMember(node: ts.Node, checker: ts.TypeChecker): boolean {
  const { parent } = node;
  if (ts.isPrivateIdentifier(node)) return false;
  if ((ts.isPropertyAccessExpression(parent) && parent.name === node) || (ts.isQualifiedName(parent) && parent.right === node)) {
    const holder = ts.isQualifiedName(parent) ? parent.left : parent.expression;
    return !ts.isIdentifier(holder) || !isModule(holder, checker);
  }
  if (ts.isBindingElement(parent)) return parent.propertyName === node;
  if (ts.isJsxOpeningLikeElement(parent) || ts.isJsxClosingElement(parent)) return /^[a-z]|-/.test(node.getText());
  const owns = ts.isClassElement(parent) || ts.isTypeElement(parent) || ts.isObjectLiteralElement(parent) ||
    ts.isMetaProperty(parent) || ts.isNamedTupleMember(parent) || ts.isImportAttribute(parent);
  if (owns && !ts.isShorthandPropertyAssignment(parent)) return (parent as ts.NamedDeclaration).name === node;
  if (ts.isExportSpecifier(parent)) return parent.name === node && !!parent.propertyName;
  if (ts.isTypeReferenceNode(parent)) return node.getText() === 'const';
  return ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent) || ts.isJsxNamespacedName(parent) ||
    ts.isNamespaceExport(parent) || node.getText() === 'global';
}

function isModule(node: ts.Node, checker: ts.TypeChecker): boolean {
  const declarations = symbolOf(node, checker)?.declarations ?? [];
  return declarations.some((each) => ts.isSourceFile(each) && !each.fileName.endsWith('.json'));
}

function symbolOf(node: ts.Node, checker: ts.TypeChecker): ts.Symbol | undefined {
  const { parent } = node;
  const symbol = ts.isShorthandPropertyAssignment(parent) && parent.name === node ? checker.getShorthandAssignmentValueSymbol(parent)
    : ts.isExportSpecifier(parent) ? checker.getExportSpecifierLocalTargetSymbol(parent) : checker.getSymbolAtLocation(node);
  return symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

const isTypeOnly = (node: ts.Node) =>
  ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeParameterDeclaration(node);

/** Where a declaration has its name, as the linker would say it. */
function placeOf(declaration: ts.Declaration): string {
  const file = declaration.getSourceFile();
  const name = path.relative(ROOT, file.fileName);
  if (ts.isSourceFile(declaration)) return `${name} 0 0`;
  const own = ts.getNameOfDeclaration(declaration);
  const isNamed = own && !ts.isExportAssignment(declaration);
  const at = isNamed ? own.getStart(file) : declaration.getStart(file);
  return `${name} ${at} ${isNamed ? own.end : at + 'export'.length}`;
}

export type Verdict = { compared: number; inside: number; wrong: string[] };

/** Holds every name of a file against what the linker made of it: what it leads to, and that nothing else was taken for a name. */
export function compareNames(
  file: ts.SourceFile, checker: ts.TypeChecker, linked: LinkedFile, files: { has(path: string): boolean },
): Verdict {
  const isHere = (each: ts.Node) => files.has(path.relative(ROOT, each.getSourceFile().fileName));
  const ours = new Map(linked.declarations.map(({ at, end }) => [at, `${linked.path} ${at} ${end}`]));
  // The name of an import is given out here, but it leads to where it comes from.
  for (const { at, target } of linked.occurrences) ours.set(at, target ? `${target.path} ${target.at} ${target.end}` : 'outside');
  for (const { kind, at } of linked.declarations) if (kind === 'default') ours.delete(at);
  const verdict: Verdict = { compared: 0, inside: 0, wrong: [] };
  const visit = (node: ts.Node) => {
    node.forEachChild(visit);
    if ((!ts.isIdentifier(node) && !ts.isPrivateIdentifier(node)) || node.getText() === 'this' || isMember(node, checker)) return;
    const found = symbolOf(node, checker)?.declarations?.filter(isHere) ?? [];
    const isType = ts.isPartOfTypeNode(node) || isTypeOnly(node.parent);
    const theirs = (found.find((each) => isTypeOnly(each) === isType) ?? found[0]) as ts.Declaration | undefined;
    const at = node.getStart(file);
    const [mine, yours] = [ours.get(at) ?? 'nothing', theirs ? placeOf(theirs) : 'outside'];
    verdict.compared += 1;
    if (theirs) verdict.inside += 1;
    if (mine !== yours) verdict.wrong.push(`${linked.path} ${at} ${node.getText()}: ours ${mine}, theirs ${yours}`);
    ours.delete(at);
  };
  visit(file);
  for (const [at, place] of ours) verdict.wrong.push(`${linked.path} ${at}: ours ${place}, theirs no name`);
  return verdict;
}
