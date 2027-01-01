/**
 * What TypeScript itself makes of a text, said in the words of src/mirror, so that the two can be held against each other. It is the only
 * place that knows both trees. Where one of them has a node that the other does without, such as the brackets around an expression, the
 * reason is that they are cut differently, and the case is named here once and for all texts.
 */

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { eachChild, type Node } from '../../src/mirror/language/syntax.ts';
import type { Parsed } from '../../src/mirror/language/parse.ts';

export const ROOT = path.resolve(import.meta.dirname, '../..');
const K = ts.SyntaxKind;

/** All programs of this repository, by their paths. Copies that Finder leaves behind are not a part of it. */
export function repository(): Map<string, string> {
  const inside = (folder: string) => readdirSync(path.join(ROOT, folder), { recursive: true }).map((name) => `${folder}/${name}`);
  const files = ['src', 'tests', 'scripts'].flatMap(inside);
  const programs = files.filter((name) => /\.tsx?$/.test(name) && !/ [2-9](?:\.|\/)/.test(name)).sort();
  return new Map(programs.map((name) => [name, readFileSync(path.join(ROOT, name), 'utf8')]));
}

export function read(name: string, text: string): ts.SourceFile {
  return ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
}

/** Mistakes in the form of a text, not those that only the types show. */
export function complaints(file: ts.SourceFile): string[] {
  const { parseDiagnostics } = file as unknown as { parseDiagnostics: ts.Diagnostic[] };
  const found = parseDiagnostics.map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, ' '));
  // `T?` is a type in old comments only. It is read everywhere all the same, and refused in the end.
  const visit = (node: ts.Node) => {
    if (node.kind >= K.JSDocAllType && node.kind <= K.JSDocNamepathType) found.push('This type belongs into a comment.');
    node.forEachChild(visit);
  };
  visit(file);
  return found;
}

const isTagName = (node: ts.Node): boolean =>
  (ts.isPropertyAccessExpression(node.parent) && isTagName(node.parent)) ||
  (ts.isJsxNamespacedName(node.parent) && !ts.isJsxAttribute(node.parent.parent)) ||
  ((ts.isJsxOpeningLikeElement(node.parent) || ts.isJsxClosingElement(node.parent)) && node.parent.tagName === node);
const isAttributeName = (node: ts.Node): boolean =>
  (ts.isJsxAttribute(node.parent) && node.parent.name === node) ||
  (ts.isJsxNamespacedName(node.parent) && ts.isJsxAttribute(node.parent.parent));
/** The word in `as const`, which TypeScript takes for the name of a type. */
const isConst = (node: ts.Node) => ts.isTypeReferenceNode(node) && node.getText() === 'const' &&
  (ts.isAsExpression(node.parent) || ts.isTypeAssertionExpression(node.parent));

function kindOf(node: ts.Node): string {
  const { kind } = node;
  if (kind === K.Identifier || kind === K.ThisKeyword) {
    if (isTagName(node)) return 'tag';
    if (kind === K.ThisKeyword || isConst(node.parent)) return 'keyword';
    return isAttributeName(node) ? 'attribute' : 'name';
  }
  if (kind >= K.FirstKeyword && kind <= K.LastKeyword) return 'keyword';
  if (kind >= K.FirstPunctuation && kind <= K.LastPunctuation) return 'sign';
  if (kind >= K.FirstTemplateToken && kind <= K.LastTemplateToken) return 'template';
  const others: Partial<Record<ts.SyntaxKind, string>> = {
    [K.PrivateIdentifier]: 'private', [K.NumericLiteral]: 'number', [K.BigIntLiteral]: 'bigint', [K.StringLiteral]: 'string',
    [K.RegularExpressionLiteral]: 'pattern', [K.JsxText]: 'text', [K.JsxTextAllWhiteSpaces]: 'text',
  };
  return others[kind] ?? K[kind];
}

/** Every token and every comment, each as its kind and its place. */
export function theirTokens(file: ts.SourceFile): string[] {
  const found: string[] = [];
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false);
  const token = (kind: string) => `${kind} ${last + scanner.getTokenStart()} ${last + scanner.getTokenEnd()}`;
  let last = 0;
  const between = (at: number) => {
    if (at === last) return;
    scanner.setText(file.text.slice(last, at));
    for (let kind = scanner.scan(); kind !== K.EndOfFileToken; kind = scanner.scan()) {
      const isComment = kind === K.SingleLineCommentTrivia || kind === K.MultiLineCommentTrivia || kind === K.ShebangTrivia;
      if (isComment) found.push(token('comment'));
      // In `f<<T>() => void>` its parser takes two signs apart, and forgets the first of them as well.
      else if (kind === K.LessThanToken) found.push(token('sign'));
      else if (kind !== K.WhitespaceTrivia && kind !== K.NewLineTrivia) found.push(token('lost'));
    }
  };
  const visit = (node: ts.Node) => {
    if (node.kind >= K.FirstJSDocNode && node.kind <= K.LastJSDocNode) return;
    const parts = node.kind < K.FirstNode ? [] : node.getChildren(file);
    if (parts.length || node.kind === K.SyntaxList) return parts.forEach(visit);
    const at = node.kind === K.JsxText ? node.pos : node.getStart(file);
    // Where a member of a list is left out, nothing stands.
    if (node.kind === K.OmittedExpression) return;
    // Its parser takes </ for one sign, but forgets that when it is asked for the parts of a tag.
    const isClosing = ts.isJsxClosingElement(node.parent) || ts.isJsxClosingFragment(node.parent);
    if (isClosing && node.kind === K.SlashToken) return;
    between(at);
    last = isClosing && node.kind === K.LessThanToken ? at + 2 : node.end;
    if (node.kind !== K.EndOfFileToken) found.push(`${kindOf(node)} ${at} ${last}`);
  };
  visit(file);
  return found;
}

export function ourTokens({ tokens, comments }: Parsed): string[] {
  const all = [...tokens, ...comments.map((each) => ({ ...each, kind: 'comment' }))].sort((a, b) => a.at - b.at || a.end - b.end);
  return all.map(({ kind, at, end }) => `${kind} ${at} ${end}`);
}

/** Whether an array or an object, or an = in one, stands where something is given to it. */
function isTaken(node: ts.Node): boolean {
  const { parent } = node;
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === K.EqualsToken && parent.left === node) {
    const isInList = ts.isArrayLiteralExpression(parent.parent) || ts.isPropertyAssignment(parent.parent);
    return !isInList || ts.isArrayLiteralExpression(node) || ts.isObjectLiteralExpression(node) || isTaken(parent);
  }
  if (ts.isForOfStatement(parent) || ts.isForInStatement(parent)) return parent.initializer === node;
  if (ts.isPropertyAssignment(parent) && parent.initializer === node) return isTaken(parent.parent);
  if (ts.isArrayLiteralExpression(parent)) return isTaken(parent);
  return (ts.isSpreadElement(parent) || ts.isSpreadAssignment(parent)) && isTaken(parent.parent);
}

const LOGICAL = [K.AmpersandAmpersandToken, K.BarBarToken, K.QuestionQuestionToken];
/** Nodes that need no second look, by their names there and here. */
const ALIKE = new Map<ts.SyntaxKind, string>(Object.entries({
  PropertyAccessExpression: 'MemberExpression', ElementAccessExpression: 'MemberExpression', NewExpression: '', AwaitExpression: '',
  YieldExpression: '', TaggedTemplateExpression: '', TypeOfExpression: 'UnaryExpression typeof', VoidExpression: 'UnaryExpression void',
  DeleteExpression: 'UnaryExpression delete', PostfixUnaryExpression: 'UpdateExpression', ConditionalExpression: '',
  ArrowFunction: 'ArrowFunctionExpression', FunctionExpression: '', ClassExpression: '', NonNullExpression: 'TSNonNullExpression',
  AsExpression: 'TSAsExpression', SatisfiesExpression: 'TSSatisfiesExpression', TypeAssertionExpression: 'TSTypeAssertion',
  MetaProperty: '', SuperKeyword: 'Super', ThisKeyword: 'ThisExpression', ArrayLiteralExpression: 'Array',
  ObjectLiteralExpression: 'Object', ArrayBindingPattern: 'Array', ObjectBindingPattern: 'Object', SpreadElement: 'Spread',
  SpreadAssignment: 'Spread', PropertyAssignment: 'Property', ShorthandPropertyAssignment: 'Property', ImportAttribute: 'Property',
  PropertyDeclaration: 'PropertyDefinition', Constructor: 'MethodDefinition', ClassStaticBlockDeclaration: 'StaticBlock',
  TemplateExpression: 'TemplateLiteral', TemplateHead: 'TemplateElement', TemplateMiddle: 'TemplateElement',
  TemplateTail: 'TemplateElement', JsxElement: 'JSXElement', JsxOpeningElement: 'JSXOpeningElement', JsxClosingElement: 'JSXClosingElement',
  JsxFragment: 'JSXFragment', JsxText: 'JSXText', JsxAttribute: 'JSXAttribute', JsxSpreadAttribute: 'JSXSpreadAttribute',
  JsxNamespacedName: 'JSXNamespacedName', VariableStatement: 'VariableDeclaration', FunctionDeclaration: '', ClassDeclaration: '',
  ExpressionStatement: '', EmptyStatement: '', DebuggerStatement: '', ReturnStatement: '', ThrowStatement: '', LabeledStatement: '',
  BreakStatement: '', ContinueStatement: '', IfStatement: '', SwitchStatement: '', CaseClause: 'SwitchCase', DefaultClause: 'SwitchCase',
  TryStatement: '', CatchClause: '', WhileStatement: '', DoStatement: 'DoWhileStatement', ForStatement: '', ForInStatement: '',
  ForOfStatement: '', ImportDeclaration: '', ImportSpecifier: '', NamespaceImport: 'ImportNamespaceSpecifier', ExportSpecifier: '',
  ExportAssignment: 'ExportDefaultDeclaration', TypeAliasDeclaration: 'TSTypeAliasDeclaration',
  InterfaceDeclaration: 'TSInterfaceDeclaration', EnumDeclaration: 'TSEnumDeclaration', EnumMember: 'TSEnumMember',
  ModuleDeclaration: 'TSModuleDeclaration', TypeParameter: 'TSTypeParameter', QualifiedName: 'TSQualifiedName',
  PropertySignature: 'TSPropertySignature', MethodSignature: 'TSMethodSignature', CallSignature: 'TSCallSignatureDeclaration',
  ConstructSignature: 'TSConstructSignatureDeclaration', IndexSignature: 'TSIndexSignature', LiteralType: 'TSLiteralType',
  TemplateLiteralType: 'TSTemplateLiteralType', ThisType: 'TSThisType', TypeReference: 'TSTypeReference', TypeQuery: 'TSTypeQuery',
  TypeLiteral: 'TSTypeLiteral', MappedType: 'TSMappedType', FunctionType: 'TSFunctionType', ConstructorType: 'TSConstructorType',
  UnionType: 'TSUnionType', IntersectionType: 'TSIntersectionType', ConditionalType: 'TSConditionalType', InferType: 'TSInferType',
  TypeOperator: 'TSTypeOperator', ArrayType: 'TSArrayType', IndexedAccessType: 'TSIndexedAccessType', TupleType: 'TSTupleType',
  OptionalType: 'TSOptionalType', RestType: 'TSRestType', NamedTupleMember: 'TSNamedTupleMember', TypePredicate: 'TSTypePredicate',
}).map(([theirs, ours]) => [K[theirs as keyof typeof K], ours || theirs] as const));
/** Nodes that only TypeScript makes, and never for more than the place of something else. */
const ONLY_THEIRS = new Set([
  K.SourceFile, K.ParenthesizedExpression, K.ParenthesizedType, K.ComputedPropertyName, K.TemplateSpan, K.TemplateLiteralTypeSpan,
  K.HeritageClause, K.CaseBlock, K.ModuleBlock, K.OmittedExpression, K.JsxAttributes, K.JsxOpeningFragment, K.JsxClosingFragment,
  K.NamedImports, K.NamedExports, K.NamespaceExport, K.ImportClause, K.ImportAttributes, K.SemicolonClassElement, K.EndOfFileToken,
  K.AssertsKeyword,
]);

/** What a node of theirs is called here, or null if there is none for it. */
function nameOf(node: ts.Node): string | string[] | null {
  const { kind, parent } = node;
  const isInClass = parent && ts.isClassLike(parent);
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) return isConst(parent) ? null : `Name ${node.text}`;
  if (kind === K.ThisKeyword && isTagName(node)) return 'Name this';
  if (ts.isStringLiteral(node)) return `Literal ${JSON.stringify(ts.isJsxAttribute(parent) ? node.getText().slice(1, -1) : node.text)}`;
  if (ts.isNumericLiteral(node)) return `Literal ${Number(node.text)}`;
  if (ts.isBigIntLiteral(node)) return `Literal ${BigInt(node.text.slice(0, -1))}n`;
  if (kind === K.RegularExpressionLiteral) return 'Literal pattern';
  if (kind === K.TrueKeyword || kind === K.FalseKeyword || kind === K.NullKeyword) return `Literal ${node.getText()}`;
  if (ts.isNoSubstitutionTemplateLiteral(node)) return ['TemplateElement', ...(ts.isLiteralTypeNode(parent) ? [] : ['TemplateLiteral'])];
  if (parent && ts.isImportTypeNode(parent) && parent.argument === node) return null;
  if (ts.isLiteralTypeNode(node) && ts.isNoSubstitutionTemplateLiteral(node.literal)) return 'TSTemplateLiteralType';
  if (ts.isTypeReferenceNode(node) && isConst(node)) return null;
  if (ts.isImportTypeNode(node)) return node.isTypeOf ? 'TSTypeQuery' : 'TSImportType';
  if (ts.isPropertyAccessExpression(node)) {
    if (isTagName(node)) return 'JSXMemberExpression';
    const user = ts.findAncestor(node, (each) => !ts.isPropertyAccessExpression(each));
    if (user && isPromise(user)) return 'TSQualifiedName';
  }
  if (isPromise(node)) return 'TSTypeReference';
  if (ts.isExpressionWithTypeArguments(node)) return ts.isHeritageClause(parent) ? null : 'TSInstantiationExpression';
  if (ts.isCallExpression(node)) return node.expression.kind === K.ImportKeyword ? 'ImportExpression' : 'CallExpression';
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken;
    if (operator.kind === K.CommaToken) {
      return ts.isBinaryExpression(parent) && parent.operatorToken.kind === K.CommaToken ? null : 'SequenceExpression';
    }
    if (operator.kind === K.EqualsToken && isTaken(node.left) && isTaken(node)) return null;
    const isAssignment = operator.kind >= K.FirstAssignment && operator.kind <= K.LastAssignment;
    return `${isAssignment ? 'Assignment' : LOGICAL.includes(operator.kind) ? 'Logical' : 'Binary'}Expression ${operator.getText()}`;
  }
  if (ts.isPrefixUnaryExpression(node)) {
    if (ts.isLiteralTypeNode(parent)) return null;
    const sign = ts.tokenToString(node.operator)!;
    return sign.length > 1 ? 'UpdateExpression' : `UnaryExpression ${sign}`;
  }
  if (ts.isMethodDeclaration(node) || ts.isAccessor(node)) {
    return isInClass ? 'MethodDefinition' : ts.isObjectLiteralExpression(parent) ? 'Property' : 'TSMethodSignature';
  }
  if (ts.isBindingElement(node)) return node.dotDotDotToken ? 'Spread' : ts.isObjectBindingPattern(parent) ? 'Property' : null;
  if (ts.isParameter(node)) return node.dotDotDotToken ? 'Spread' : ts.getModifiers(node)?.length ? 'TSParameterProperty' : null;
  if (ts.isVariableDeclaration(node)) return ts.isCatchClause(parent) ? null : 'VariableDeclarator';
  if (ts.isVariableDeclarationList(node)) return ts.isVariableStatement(parent) ? null : 'VariableDeclaration';
  if (ts.isBlock(node)) return ts.isClassStaticBlockDeclaration(parent) ? null : 'BlockStatement';
  if (ts.isJsxSelfClosingElement(node)) return ['JSXElement', 'JSXOpeningElement'];
  if (ts.isJsxExpression(node)) return node.dotDotDotToken ? 'JSXSpreadChild' : 'JSXExpressionContainer';
  if (ts.isExportDeclaration(node)) {
    return node.exportClause && ts.isNamedExports(node.exportClause) ? 'ExportNamedDeclaration' : 'ExportAllDeclaration';
  }
  if (ts.isToken(node) && ts.isTypeNode(node)) return `TSKeyword ${node.getText()}`;
  if (ALIKE.has(kind)) return ALIKE.get(kind)!;
  return ONLY_THEIRS.has(kind) || ts.isToken(node) ? null : `unknown ${K[kind]}`;
}

/** What a class or an interface says it is like, and not what a class is made from. */
const isPromise = (node: ts.Node) => ts.isExpressionWithTypeArguments(node) && isLikeness(node.parent);
const isLikeness = (parent: ts.Node) =>
  ts.isHeritageClause(parent) && (parent.token === K.ImplementsKeyword || ts.isInterfaceDeclaration(parent.parent));

/** Every node that both trees have, with its kind, its place, and what it says. */
export function theirNodes(file: ts.SourceFile): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    const at = node.kind === K.JsxText ? node.pos : node.getStart(file);
    for (const name of [nameOf(node) ?? []].flat()) found.push(`${at} ${node.end} ${name}`);
    node.forEachChild(visit);
  };
  visit(file);
  return found.sort();
}

const RENAMED: Record<string, string> = {
  ArrayExpression: 'Array', ArrayPattern: 'Array', ObjectExpression: 'Object', ObjectPattern: 'Object', SpreadElement: 'Spread',
  RestElement: 'Spread',
};
const ONLY_OURS = new Set(['Program', 'ChainExpression', 'AssignmentPattern', 'JSXEmptyExpression', 'ImportDefaultSpecifier']);

export function ourNodes({ program }: Parsed): string[] {
  const found: string[] = [];
  const say = (node: Node): string => {
    if (node.type === 'Identifier' || node.type === 'PrivateIdentifier' || node.type === 'JSXIdentifier') return `Name ${node.name}`;
    if (node.type === 'Literal') {
      const { value, regex } = node;
      if (regex) return 'Literal pattern';
      return `Literal ${typeof value === 'string' ? JSON.stringify(value) : value}${typeof value === 'bigint' ? 'n' : ''}`;
    }
    if (node.type === 'TSKeyword') return `TSKeyword ${node.word}`;
    if ('operator' in node && !/^(?:Update|TS)/.test(node.type)) return `${node.type} ${node.operator}`;
    return RENAMED[node.type] ?? node.type;
  };
  const visit = (node: Node, parent: Node | null) => {
    let { at } = node;
    // There a declaration that is given away begins with that word. Here it stands in a node of its own.
    const isWrapped = (each: Node | null) =>
      (each?.type === 'ExportNamedDeclaration' && each.declaration !== null) ||
      (each?.type === 'ExportDefaultDeclaration' && each.declaration.type.endsWith('Declaration'));
    if (isWrapped(parent)) at = parent!.at;
    const isMethod = node.type === 'FunctionExpression' &&
      (parent?.type === 'MethodDefinition' || (parent?.type === 'Property' && (parent.method || parent.kind !== 'init')));
    const isWord = (parent?.type === 'MetaProperty' && node === parent.meta) ||
      (parent?.type === 'MethodDefinition' && parent.kind === 'constructor' && node === parent.key);
    const isQuery = parent?.type === 'TSTypeQuery' && node.type === 'TSImportType';
    if (!isWrapped(node) && !isMethod && !isWord && !isQuery && !ONLY_OURS.has(node.type)) found.push(`${at} ${node.end} ${say(node)}`);
    eachChild(node, (child) => visit(child, node));
  };
  visit(program, null);
  return found.sort();
}

/** The first thing in which two lists differ, with the text around it. */
export function difference(ours: readonly string[], theirs: readonly string[], text: string, place = 0): string | null {
  const i = ours.findIndex((each, n) => each !== theirs[n]);
  const n = i < 0 ? ours.length : i;
  if (n === theirs.length && i < 0) return null;
  const at = Math.min(...[ours[n], theirs[n]].map((each) => (each ? Number(each.split(' ')[place]) : Infinity)));
  return `ours: ${ours[n]}, theirs: ${theirs[n]}, at ${JSON.stringify(text.slice(at, at + 60))}`;
}
