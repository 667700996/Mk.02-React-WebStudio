/**
 * # The shape of a program
 *
 * A text that has been read is a tree, and this file lists everything that can grow on it. The parts that run are named and divided as in
 * ESTree, the common tree of tools for JavaScript, so that an interpreter can go through them later. The parts that only speak of types
 * begin with TS. They are kept as far as names can hide in them, and no further: a question mark behind a property leaves no trace.
 *
 * Every node knows from which character to which it stands. Brackets around an expression make no node, but they do count for what stands
 * around them.
 */

/** From one character of the text up to another. */
export type Span = { at: number; end: number };

type Is<Name extends string, Parts = unknown> = Span & { type: Name } & Parts;

/** `annotation`: where a name is given out, the type that is written behind it. */
export type Identifier = Is<'Identifier', { name: string; annotation: Type | null }>;
export type PrivateIdentifier = Is<'PrivateIdentifier', { /** With its #. */ name: string }>;
export type Literal = Is<'Literal', {
  value: string | number | bigint | boolean | null;
  raw: string;
  regex: { pattern: string; flags: string } | null;
}>;
export type TemplateElement = Is<'TemplateElement', {
  /** `cooked` is null where an escape means nothing, which only a tag may be given. */
  value: { raw: string; cooked: string | null };
  tail: boolean;
}>;
export type TemplateLiteral = Is<'TemplateLiteral', { quasis: TemplateElement[]; expressions: Expression[] }>;

export type Key = Expression | PrivateIdentifier;
export type SpreadElement = Is<'SpreadElement', { argument: Expression }>;
export type Property = Is<'Property', {
  key: Key;
  value: Expression | Binding;
  kind: 'init' | 'get' | 'set';
  method: boolean;
  /** `{ x }`: key and value are the same node, or the value gives that node a default. */
  shorthand: boolean;
  computed: boolean;
}>;

export type Signature = { typeParameters: TypeParameter[]; params: Parameter[]; returnType: Type | null };
type FunctionParts = Signature & { id: Identifier | null; async: boolean; generator: boolean };
/** Without a body it only says how the function can be called. */
export type FunctionExpression = Is<'FunctionExpression', FunctionParts & { body: BlockStatement | null }>;
export type ArrowFunctionExpression = Is<'ArrowFunctionExpression', Signature & { async: boolean; body: BlockStatement | Expression }>;
export type FunctionDeclaration = Is<'FunctionDeclaration', FunctionParts & { body: BlockStatement | null; declare: boolean }>;

export type ClassParts = {
  id: Identifier | null;
  typeParameters: TypeParameter[];
  superClass: Expression | null;
  superTypeArguments: Type[];
  implements: Type[];
  body: ClassMember[];
};
export type ClassExpression = Is<'ClassExpression', ClassParts>;
export type ClassDeclaration = Is<'ClassDeclaration', ClassParts & { declare: boolean }>;
export type MethodKind = 'constructor' | 'method' | 'get' | 'set';
export type ClassMember =
  | Is<'MethodDefinition', { key: Key; value: FunctionExpression; kind: MethodKind; computed: boolean; static: boolean }>
  | Is<'PropertyDefinition', {
    key: Key; annotation: Type | null; value: Expression | null; computed: boolean; static: boolean; declare: boolean;
  }>
  | Is<'StaticBlock', { body: Statement[] }>
  | IndexSignature;

/** What can stand to the left of =. */
export type Binding =
  | Identifier
  | MemberExpression
  | ObjectPattern
  | ArrayPattern
  | AssignmentPattern
  | RestElement
  | Extract<Expression, { type: 'TSAsExpression' | 'TSSatisfiesExpression' | 'TSTypeAssertion' | 'TSNonNullExpression' }>;
export type ObjectPattern = Is<'ObjectPattern', { properties: (Property | RestElement)[]; annotation: Type | null }>;
export type ArrayPattern = Is<'ArrayPattern', { elements: (Binding | null)[]; annotation: Type | null }>;
export type AssignmentPattern = Is<'AssignmentPattern', { left: Binding; right: Expression }>;
export type RestElement = Is<'RestElement', { argument: Binding; annotation: Type | null }>;
/** `constructor(private x)` gives the object a property as well. */
export type Parameter = Binding | Is<'TSParameterProperty', { parameter: Binding }>;

export type MemberExpression = Is<'MemberExpression', { object: Expression | Super; property: Key; computed: boolean; optional: boolean }>;
export type Argument = Expression | SpreadElement;
export type Super = Is<'Super'>;

export type Expression =
  | Identifier
  | Literal
  | TemplateLiteral
  | FunctionExpression
  | ArrowFunctionExpression
  | ClassExpression
  | MemberExpression
  | Is<'CallExpression', { callee: Expression | Super; typeArguments: Type[]; arguments: Argument[]; optional: boolean }>
  | Is<'ThisExpression'>
  | Is<'ArrayExpression', { elements: (Argument | null)[] }>
  | Is<'ObjectExpression', { properties: (Property | SpreadElement)[] }>
  | Is<'UnaryExpression', { operator: string; argument: Expression }>
  | Is<'UpdateExpression', { operator: string; prefix: boolean; argument: Expression }>
  | Is<'BinaryExpression', { left: Expression | PrivateIdentifier; operator: string; right: Expression }>
  | Is<'LogicalExpression', { left: Expression; operator: string; right: Expression }>
  | Is<'AssignmentExpression', { left: Binding; operator: string; right: Expression }>
  | Is<'ConditionalExpression', { test: Expression; consequent: Expression; alternate: Expression }>
  | Is<'NewExpression', { callee: Expression; typeArguments: Type[]; arguments: Argument[] }>
  /** As far as `?.` skips when there is nothing to go on with. */
  | Is<'ChainExpression', { expression: Expression }>
  | Is<'SequenceExpression', { expressions: Expression[] }>
  | Is<'YieldExpression', { argument: Expression | null; delegate: boolean }>
  | Is<'AwaitExpression', { argument: Expression }>
  | Is<'TaggedTemplateExpression', { tag: Expression; typeArguments: Type[]; quasi: TemplateLiteral }>
  | Is<'ImportExpression', { source: Expression; options: Expression | null }>
  | Is<'MetaProperty', { meta: Identifier; property: Identifier }>
  | Is<'TSAsExpression', { expression: Expression; /** Null for `as const`. */ annotation: Type | null }>
  | Is<'TSSatisfiesExpression', { expression: Expression; annotation: Type }>
  | Is<'TSTypeAssertion', { annotation: Type | null; expression: Expression }>
  | Is<'TSNonNullExpression', { expression: Expression }>
  | Is<'TSInstantiationExpression', { expression: Expression; typeArguments: Type[] }>
  | JSXElement
  | JSXFragment;

export type JSXName = Is<'JSXIdentifier', { name: string }>;
export type JSXTag =
  | JSXName
  | Is<'JSXMemberExpression', { object: JSXTag; property: JSXName }>
  | Is<'JSXNamespacedName', { namespace: JSXName; name: JSXName }>;
export type JSXAttribute =
  | Is<'JSXAttribute', { name: JSXTag; value: Literal | JSXContainer | JSXElement | JSXFragment | null }>
  | Is<'JSXSpreadAttribute', { argument: Expression }>;
export type JSXContainer = Is<'JSXExpressionContainer', { expression: Expression | Is<'JSXEmptyExpression'> }>;
export type JSXChild =
  /** Entities such as &amp; stay as they are written, here and in attributes. */
  | Is<'JSXText', { raw: string }>
  | Is<'JSXSpreadChild', { expression: Expression }>
  | JSXContainer
  | JSXElement
  | JSXFragment;
export type JSXElement = Is<'JSXElement', {
  openingElement: Is<'JSXOpeningElement', { name: JSXTag; typeArguments: Type[]; attributes: JSXAttribute[]; selfClosing: boolean }>;
  children: JSXChild[];
  closingElement: Is<'JSXClosingElement', { name: JSXTag }> | null;
}>;
export type JSXFragment = Is<'JSXFragment', { children: JSXChild[] }>;

export type VariableDeclaration = Is<'VariableDeclaration', {
  kind: 'var' | 'let' | 'const';
  declarations: Is<'VariableDeclarator', { id: Binding; init: Expression | null }>[];
  declare: boolean;
}>;
export type BlockStatement = Is<'BlockStatement', { body: Statement[] }>;
export type Declaration =
  | VariableDeclaration
  | FunctionDeclaration
  | ClassDeclaration
  | Is<'TSTypeAliasDeclaration', { id: Identifier; typeParameters: TypeParameter[]; annotation: Type }>
  | Is<'TSInterfaceDeclaration', { id: Identifier; typeParameters: TypeParameter[]; extends: Type[]; body: TypeMember[] }>
  | Is<'TSEnumDeclaration', { id: Identifier; members: EnumMember[]; declare: boolean }>
  /** `global` widens the world outside, and a text for a name speaks of another module. */
  | Is<'TSModuleDeclaration', { id: Identifier | Literal; body: Statement[]; global: boolean; declare: boolean }>;
export type EnumMember = Is<'TSEnumMember', { id: Identifier | Literal; initializer: Expression | null }>;

type Head = VariableDeclaration | Binding;
export type SwitchCase = Is<'SwitchCase', { test: Expression | null; consequent: Statement[] }>;
export type CatchClause = Is<'CatchClause', { param: Binding | null; body: BlockStatement }>;
export type Statement =
  | Declaration
  | BlockStatement
  | ModuleStatement
  | Is<'ExpressionStatement', { expression: Expression }>
  | Is<'EmptyStatement'>
  | Is<'DebuggerStatement'>
  | Is<'ReturnStatement', { argument: Expression | null }>
  | Is<'ThrowStatement', { argument: Expression }>
  | Is<'LabeledStatement', { label: Identifier; body: Statement }>
  | Is<'BreakStatement' | 'ContinueStatement', { label: Identifier | null }>
  | Is<'IfStatement', { test: Expression; consequent: Statement; alternate: Statement | null }>
  | Is<'SwitchStatement', { discriminant: Expression; cases: SwitchCase[] }>
  | Is<'TryStatement', { block: BlockStatement; handler: CatchClause | null; finalizer: BlockStatement | null }>
  | Is<'WhileStatement', { test: Expression; body: Statement }>
  | Is<'DoWhileStatement', { body: Statement; test: Expression }>
  | Is<'ForStatement', {
    init: VariableDeclaration | Expression | null; test: Expression | null; update: Expression | null; body: Statement;
  }>
  | Is<'ForInStatement', { left: Head; right: Expression; body: Statement }>
  | Is<'ForOfStatement', { left: Head; right: Expression; body: Statement; await: boolean }>;

/** A name of another module may be a text of any kind. What is only of the kind `type` is gone when the program runs. */
export type ModuleName = Identifier | Literal;
export type ImportSpecifier =
  | Is<'ImportSpecifier', { importKind: 'type' | 'value'; imported: ModuleName; local: Identifier }>
  | Is<'ImportDefaultSpecifier' | 'ImportNamespaceSpecifier', { local: Identifier }>;
export type ExportSpecifier = Is<'ExportSpecifier', { exportKind: 'type' | 'value'; local: ModuleName; exported: ModuleName }>;
type ModuleStatement =
  | Is<'ImportDeclaration', { importKind: 'type' | 'value'; specifiers: ImportSpecifier[]; source: Literal; attributes: Property[] }>
  | Is<'ExportNamedDeclaration', {
      exportKind: 'type' | 'value';
      declaration: Declaration | null;
      specifiers: ExportSpecifier[];
      source: Literal | null;
      attributes: Property[];
    }>
  | Is<'ExportDefaultDeclaration', { declaration: Declaration | Expression }>
  | Is<'ExportAllDeclaration', { exportKind: 'type' | 'value'; exported: ModuleName | null; source: Literal; attributes: Property[] }>;
export type Program = Is<'Program', { body: Statement[] }>;

export type TypeParameter = Is<'TSTypeParameter', { name: Identifier; constraint: Type | null; default: Type | null }>;
export type EntityName = Identifier | Is<'TSQualifiedName', { left: EntityName; right: Identifier }>;
export type IndexSignature = Is<'TSIndexSignature', { parameter: Identifier; annotation: Type | null }>;
export type TypeMember =
  | Is<'TSPropertySignature', { key: Key; computed: boolean; annotation: Type | null }>
  | Is<'TSMethodSignature', Signature & { key: Key; computed: boolean }>
  | Is<'TSCallSignatureDeclaration' | 'TSConstructSignatureDeclaration', Signature>
  | IndexSignature;
export type ImportType = Is<'TSImportType', { source: Literal; qualifier: EntityName | null; typeArguments: Type[] }>;

export type Type =
  | Is<'TSKeyword', { word: string }>
  | Is<'TSLiteralType', { literal: Literal }>
  | Is<'TSTemplateLiteralType', { quasis: TemplateElement[]; types: Type[] }>
  | Is<'TSThisType'>
  | Is<'TSTypeReference', { name: EntityName; typeArguments: Type[] }>
  /** `typeof x`: a value, asked for its type. */
  | Is<'TSTypeQuery', { name: EntityName | ImportType; typeArguments: Type[] }>
  | ImportType
  | Is<'TSTypeLiteral', { members: TypeMember[] }>
  | Is<'TSMappedType', { parameter: TypeParameter; nameType: Type | null; annotation: Type | null }>
  | Is<'TSFunctionType' | 'TSConstructorType', Signature>
  | Is<'TSUnionType' | 'TSIntersectionType', { types: Type[] }>
  | Is<'TSConditionalType', { check: Type; extends: Type; trueType: Type; falseType: Type }>
  | Is<'TSInferType', { parameter: TypeParameter }>
  | Is<'TSTypeOperator', { operator: string; annotation: Type }>
  | Is<'TSArrayType', { element: Type }>
  | Is<'TSIndexedAccessType', { object: Type; index: Type }>
  | Is<'TSTupleType', { elements: Type[] }>
  | Is<'TSOptionalType' | 'TSRestType', { annotation: Type }>
  | Is<'TSNamedTupleMember', { label: Identifier; element: Type; rest: boolean }>
  /** `x is T`, `asserts x`. */
  | Is<'TSTypePredicate', { parameter: Identifier | Is<'TSThisType'>; annotation: Type | null }>;

export type Node =
  | Program | Statement | Expression | Binding | Parameter | PrivateIdentifier | TemplateElement | SpreadElement | Property | Super
  | ClassMember | EnumMember | SwitchCase | CatchClause | VariableDeclaration['declarations'][number] | ImportSpecifier | ExportSpecifier
  | JSXTag | JSXAttribute | JSXContainer | JSXChild | JSXContainer['expression']
  | JSXElement['openingElement'] | NonNullable<JSXElement['closingElement']>
  | TypeParameter | EntityName | TypeMember | Type;

/** Hands over the nodes right below one, in the order of its parts, and one that serves as two of them only once. */
export function eachChild(node: Node, visit: (child: Node) => void) {
  const parts = node as unknown as Record<string, unknown>;
  let last: unknown = null;
  for (const name in parts) {
    const part = parts[name];
    if (typeof part !== 'object' || part === null || part === last || (name === 'key' && parts.shorthand)) continue;
    if (Array.isArray(part)) {
      for (const member of part as (Node | null)[]) if (member) visit(member);
    } else if ('type' in part) visit(part as Node);
    last = part;
  }
}

/** Where the largest thing ends that begins at a place. */
export function endsOf(program: Program): ReadonlyMap<number, number> {
  const ends = new Map<number, number>();
  const visit = (node: Node) => {
    if (!ends.has(node.at)) ends.set(node.at, node.end);
    eachChild(node, visit);
  };
  program.body.forEach(visit);
  return ends;
}
