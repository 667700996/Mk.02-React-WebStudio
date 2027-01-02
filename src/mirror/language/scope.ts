/**
 * # What a name means
 *
 * A name belongs to the innermost place around it that gives it out: a block, a loop, a function, a class, the module. TypeScript keeps two
 * lists in each of these places, one of values and one of types, so that `Point` may be both, and where a name stands says which of the
 * two is asked. A class, an enum and an import are in both lists.
 *
 * A name may be used before the line that gives it out, inside a function that runs later for example. So the tree is gone through only
 * once and all uses are put aside with the place where they stand. When every place is complete they are looked up, from the inside out.
 * What nobody has given out is free: it comes from the world outside, like Math.
 */

import {
  eachChild, type Binding, type ClassParts, type Declaration, type EntityName, type JSXTag, type ModuleName, type Node, type Parameter,
  type Program, type Signature, type Span, type Statement, type Type, type TypeParameter,
} from './syntax.ts';

type DeclaredKind =
  | 'const' | 'let' | 'var' | 'function' | 'class' | 'parameter' | 'catch' | 'import' | 'enum' | 'member' | 'namespace' | 'private'
  | 'type' | 'interface' | 'type parameter'
  /** What a module gives as its default without a name. The word `export` stands for the name. */
  | 'default';

export type Declared = Span & {
  name: string;
  kind: DeclaredKind;
  /** The whole declaration, while `at` and `end` are those of the name. */
  whole: Span;
  exported: boolean;
  /** Whether a function is behind it, written out right there. */
  isFunction: boolean;
};

/** Which list is asked. `holder`: before a point in a type, where only something with members makes sense. */
export type Space = 'value' | 'type' | 'any' | 'holder';

/** A use of a name. A second declaration of the same thing counts as a use of the first. */
type Occurrence = Span & { name: string; space: Space; declaration: Declared | null };

export type Names = {
  /** Both in the order of the text. */
  declarations: Declared[];
  occurrences: Occurrence[];
  /** What is asked of an imported name behind a point. */
  members: (Span & { of: Occurrence; name: string; space: Space })[];
  /** What others can import from the module, by the name they know it under: all that it gives away of its own. */
  given: ReadonlyMap<string, Given>;
};

/** The same name can stand for a value and for a type. */
export type Given = { value: Declared | null; type: Declared | null };

type Scope = {
  outer: Scope | null;
  values: Map<string, Declared> | null;
  types: Map<string, Declared> | null;
  /** Where a `var` ends up, however many blocks it stands in. */
  isBody: boolean;
  /** Names the parameters of the function right inside it. */
  isHead: boolean;
};

const TYPES: ReadonlySet<DeclaredKind> = new Set(['type', 'interface', 'type parameter'] as const);
const BOTH: ReadonlySet<DeclaredKind> = new Set(['class', 'enum', 'import'] as const);
const HOLDERS: ReadonlySet<DeclaredKind> = new Set(['import', 'enum', 'namespace'] as const);

const DECLARATIONS = new Set([
  'VariableDeclaration', 'FunctionDeclaration', 'ClassDeclaration', 'TSTypeAliasDeclaration', 'TSInterfaceDeclaration', 'TSEnumDeclaration',
  'TSModuleDeclaration',
]);
const isDeclaration = (node: Node): node is Declaration => DECLARATIONS.has(node.type);

function find(from: Scope, name: string, space: Space): Declared | null {
  for (let scope: Scope | null = from; scope; scope = scope.outer) {
    const value = space === 'type' ? undefined : scope.values?.get(name);
    const found = value ?? (space === 'value' ? undefined : scope.types?.get(name));
    if (found && (space !== 'holder' || HOLDERS.has(found.kind))) return found;
  }
  return null;
}

/** An expression from somewhere else. Its names mean what they would mean if it stood in the place of another, from `at` to `end`. */
export type Visitor = Span & { node: Node };

export function namesOf(program: Program, visitor: Visitor | null = null): Names {
  const declarations: Declared[] = [];
  const occurrences: Occurrence[] = [];
  const members: Names['members'] = [];
  const given = new Map<string, Given>();
  /** By occurrence: where it stands. */
  const places: Scope[] = [];
  const imports = program.body.flatMap((each) => (each.type === 'ImportDeclaration' ? each.specifiers : []));
  const imported = new Set(imports.map(({ local }) => local.name));
  const top: Scope = { outer: null, values: new Map(), types: new Map(), isBody: true, isHead: false };
  let scope = top;
  /** Where `infer` puts its names: they are known only if the condition holds. */
  let inferred = top;

  function inside(run: () => void, isBody = false, isHead = false): Scope {
    const outer = scope;
    const inner = (scope = { outer, values: null, types: null, isBody, isHead });
    run();
    scope = outer;
    return inner;
  }

  function note({ name, at, end }: Span & { name: string }, space: Space, declaration: Declared | null = null) {
    if (name === 'this') return;
    occurrences.push({ name, at, end, space, declaration });
    places.push(scope);
  }

  type Named = Span & { name: string };
  function declare({ name, at, end }: Named, kind: DeclaredKind, whole: Span, exported = false, where = scope): Declared | null {
    if (name === 'this') return null;
    let home = where;
    if (kind === 'var') {
      while (!home.isBody) home = home.outer!;
      if (home.outer?.isHead && home.outer.values?.has(name)) home = home.outer;
    }
    const values = TYPES.has(kind) ? null : (home.values ??= new Map());
    const types = values && !BOTH.has(kind) ? null : (home.types ??= new Map());
    const earlier = values?.get(name) ?? types?.get(name);
    if (earlier && (values?.has(name) ?? true) && (types?.has(name) ?? true)) {
      note({ name, at, end }, values ? 'value' : 'type', earlier);
      return earlier;
    }
    const declared: Declared = { name, kind, at, end, whole, exported, isFunction: kind === 'function' };
    declarations.push(declared);
    if (values && !values.has(name)) values.set(name, declared);
    if (types && !types.has(name)) types.set(name, declared);
    return declared;
  }

  let isHere = false;
  /** Lets the visitor in, if this is where it is to stand. */
  function receive({ at, end }: Span) {
    if (isHere || at !== visitor?.at || end !== visitor.end) return;
    isHere = true;
    visit(visitor.node);
  }

  const visitAll = (nodes: readonly (Node | null)[]) => {
    for (const node of nodes) if (node) visit(node);
  };
  const maybe = (node: Node | null) => node && visit(node);

  /** Gives out all names of a pattern. */
  function give(pattern: Binding, kind: DeclaredKind, whole: Span, exported = false) {
    if (pattern.type === 'Identifier') {
      declare(pattern, kind, whole, exported);
      receive(pattern);
      maybe(pattern.annotation);
    } else if (pattern.type === 'AssignmentPattern') {
      give(pattern.left, kind, whole, exported);
      visit(pattern.right);
    } else if (pattern.type === 'ArrayPattern') {
      for (const element of pattern.elements) if (element) give(element, kind, whole, exported);
      maybe(pattern.annotation);
    } else if (pattern.type === 'RestElement') {
      give(pattern.argument, kind, whole, exported);
      maybe(pattern.annotation);
    } else if (pattern.type === 'ObjectPattern') {
      for (const property of pattern.properties) {
        if (property.type === 'RestElement') give(property, kind, whole, exported);
        else {
          if (property.computed) visit(property.key);
          give(property.value as Binding, kind, whole, exported);
        }
      }
      maybe(pattern.annotation);
    }
  }

  function parameter(node: Parameter) {
    const target = node.type === 'TSParameterProperty' ? node.parameter : node;
    const annotation = 'annotation' in target ? target.annotation : null;
    give(target, 'parameter', { at: node.at, end: annotation ? annotation.end : node.end });
  }

  function typeParameter({ name, at, end, constraint, default: usual }: TypeParameter, where = scope) {
    declare(name, 'type parameter', { at, end }, false, where);
    maybe(constraint);
    maybe(usual);
  }

  /** The limits of type parameters stand in front of the parameters and do not know them, so they have a place of their own. */
  const callable = (node: Signature & { body?: Node | null }): Scope => (node.typeParameters.length ? inside(() => {
    node.typeParameters.forEach((each) => typeParameter(each));
    called(node);
  }) : called(node));
  const called = (node: Signature & { body?: Node | null }) => inside(() => {
    node.params.forEach(parameter);
    maybe(node.returnType);
    const { body } = node;
    if (body?.type === 'BlockStatement') inside(() => visitAll(body.body), true);
    else if (body) visit(body);
  }, false, true);

  const classParts = (node: ClassParts, isExpression: boolean) => inside(() => {
    if (node.id && isExpression) declare(node.id, 'class', node.id);
    node.typeParameters.forEach((each) => typeParameter(each));
    maybe(node.superClass);
    visitAll(node.superTypeArguments);
    visitAll(node.implements);
    for (const member of node.body) {
      if (member.type === 'StaticBlock') inside(() => visitAll(member.body), true);
      else if (member.type === 'TSIndexSignature') visit(member);
      else {
        const { key } = member;
        if (key.type === 'PrivateIdentifier') declare(key, 'private', member);
        else if (member.computed) visit(key);
        if (member.type === 'MethodDefinition') callable(member.value);
        else {
          maybe(member.annotation);
          maybe(member.value);
        }
      }
    }
  });

  function declaration(node: Declaration, whole: Span, exported: boolean) {
    switch (node.type) {
      case 'VariableDeclaration':
        for (const each of node.declarations) {
          const first = declarations.length;
          give(each.id, node.kind, node.declarations.length > 1 ? each : whole, exported);
          if (each.init?.type === 'ArrowFunctionExpression' || each.init?.type === 'FunctionExpression') {
            if (declarations.length > first && each.id.type === 'Identifier') declarations[first].isFunction = true;
          }
          maybe(each.init);
        }
        return;
      case 'FunctionDeclaration':
      case 'ClassDeclaration': {
        const isFunction = node.type === 'FunctionDeclaration';
        if (node.id) declare(node.id, isFunction ? 'function' : 'class', whole, exported);
        if (isFunction) callable(node);
        else classParts(node, false);
        return;
      }
      case 'TSTypeAliasDeclaration':
      case 'TSInterfaceDeclaration':
        declare(node.id, node.type === 'TSInterfaceDeclaration' ? 'interface' : 'type', whole, exported);
        inside(() => {
          node.typeParameters.forEach((each) => typeParameter(each));
          if (node.type === 'TSTypeAliasDeclaration') return visit(node.annotation);
          visitAll(node.extends);
          visitAll(node.body);
        });
        return;
      case 'TSEnumDeclaration':
        declare(node.id, 'enum', whole, exported);
        inside(() => {
          for (const { id, at, end, initializer } of node.members) {
            if (id.type === 'Identifier') declare(id, 'member', { at, end });
            maybe(initializer);
          }
        });
        return;
      case 'TSModuleDeclaration':
        if (!node.global && node.id.type === 'Identifier') declare(node.id, 'namespace', whole, exported);
        inside(() => visitAll(node.body), true);
    }
  }

  function exported(node: Extract<Statement, { type: 'ExportNamedDeclaration' | 'ExportDefaultDeclaration' }>) {
    const first = declarations.length;
    const isDefault = node.type === 'ExportDefaultDeclaration';
    const inner = node.declaration;
    if (isDefault && inner && inner.type !== 'Identifier' && !(isDeclaration(inner) && 'id' in inner && inner.id)) {
      declare({ name: 'default', at: node.at, end: node.at + 'export'.length }, 'default', node, true);
    }
    if (inner && isDeclaration(inner)) declaration(inner, node, true);
    else if (inner) visit(inner);
    // The names of another module are nothing that could be found here.
    else if (!isDefault && !node.source) for (const { local } of node.specifiers) if (local.type === 'Identifier') note(local, 'any');
    if (scope !== top) return;
    for (const each of declarations.slice(first)) {
      const isValue = top.values!.get(each.name) === each;
      const isType = top.types!.get(each.name) === each;
      if (!isValue && !isType) continue;
      const name = isDefault ? 'default' : each.name;
      const before = given.get(name);
      given.set(name, { value: isValue ? each : (before?.value ?? null), type: isType ? each : (before?.type ?? null) });
    }
  }

  /** Gives away what the module has already, which may be written further down. */
  function giveAway(local: ModuleName, name: string) {
    if (local.type !== 'Identifier') return;
    const both = { value: top.values!.get(local.name) ?? null, type: top.types!.get(local.name) ?? null };
    for (const declared of [both.value, both.type]) if (declared) declared.exported = true;
    given.set(name, both);
  }

  function entity(node: EntityName, space: Space) {
    if (node.type === 'Identifier') note(node, space);
    else {
      entity(node.left, space === 'value' ? 'value' : 'holder');
      member(node.left, node.right, space);
    }
  }

  function member(object: Node, { name, at, end }: Span & { name: string }, space: Space) {
    if (object.type !== 'Identifier' && object.type !== 'JSXIdentifier') return;
    if (imported.has(object.name)) members.push({ of: occurrences[occurrences.length - 1], name, at, end, space });
  }

  function tag(node: JSXTag, isWhole = true) {
    if (node.type === 'JSXMemberExpression') {
      tag(node.object, false);
      return member(node.object, node.property, 'value');
    }
    // A small letter or a hyphen makes it an element of the page.
    if (node.type === 'JSXIdentifier' && !(isWhole && /^[a-z]|-/.test(node.name))) note(node, 'value');
  }

  function visit(node: Node): void {
    receive(node);
    switch (node.type) {
      case 'Identifier':
      case 'PrivateIdentifier':
        return note(node, 'value');
      case 'MemberExpression':
        visit(node.object);
        if (node.computed || node.property.type === 'PrivateIdentifier') return visit(node.property);
        return member(node.object, node.property as Span & { name: string }, 'value');
      case 'Property':
        if (node.computed) visit(node.key);
        return visit(node.value);
      case 'ArrowFunctionExpression':
      case 'TSFunctionType':
      case 'TSConstructorType':
      case 'TSCallSignatureDeclaration':
      case 'TSConstructSignatureDeclaration':
        callable(node);
        return;
      case 'FunctionExpression': {
        const { id } = node;
        if (!id) callable(node);
        else inside(() => {
          declare(id, 'function', node);
          callable(node);
        });
        return;
      }
      case 'ClassExpression':
        classParts(node, true);
        return;
      case 'BlockStatement':
        inside(() => visitAll(node.body));
        return;
      case 'ForStatement':
      case 'ForInStatement':
      case 'ForOfStatement':
        inside(() => eachChild(node, visit));
        return;
      case 'SwitchStatement':
        visit(node.discriminant);
        inside(() => visitAll(node.cases));
        return;
      case 'CatchClause':
        inside(() => {
          if (node.param) give(node.param, 'catch', node.param);
          visit(node.body);
        });
        return;
      case 'LabeledStatement':
        return visit(node.body);
      case 'BreakStatement':
      case 'ContinueStatement':
      case 'MetaProperty':
      case 'ExportAllDeclaration':
        return;
      case 'ImportDeclaration':
        for (const each of node.specifiers) declare(each.local, 'import', each);
        return;
      case 'ExportNamedDeclaration':
      case 'ExportDefaultDeclaration':
        return exported(node);
      case 'JSXOpeningElement':
        tag(node.name);
        visitAll(node.typeArguments);
        return visitAll(node.attributes);
      case 'JSXClosingElement':
        return tag(node.name);
      case 'JSXAttribute':
        maybe(node.value);
        return;
      case 'TSTypeReference':
      case 'TSTypeQuery':
        if (node.name.type === 'TSImportType') visit(node.name);
        else entity(node.name, node.type === 'TSTypeQuery' ? 'value' : 'type');
        return visitAll(node.typeArguments);
      case 'TSImportType':
        return visitAll(node.typeArguments);
      case 'TSPropertySignature':
        if (node.computed) visit(node.key);
        maybe(node.annotation);
        return;
      case 'TSMethodSignature':
        if (node.computed) visit(node.key);
        callable(node);
        return;
      case 'TSIndexSignature':
        inside(() => {
          give(node.parameter, 'parameter', node.parameter);
          maybe(node.annotation);
        });
        return;
      case 'TSMappedType':
        inside(() => {
          typeParameter(node.parameter);
          maybe(node.nameType);
          maybe(node.annotation);
        });
        return;
      case 'TSInferType':
        return typeParameter(node.parameter, inferred);
      case 'TSConditionalType':
        return conditional(node);
      case 'TSNamedTupleMember':
        return visit(node.element);
      default:
        return isDeclaration(node) ? declaration(node, node, false) : eachChild(node, visit);
    }
  }

  function conditional(node: Extract<Type, { type: 'TSConditionalType' }>) {
    visit(node.check);
    const outer = inferred;
    const holds = (inferred = inside(() => {}));
    visit(node.extends);
    inferred = outer;
    const here = scope;
    scope = holds;
    visit(node.trueType);
    scope = here;
    visit(node.falseType);
  }

  visitAll(program.body);
  occurrences.forEach((each, i) => (each.declaration ??= find(places[i], each.name, each.space)));
  for (const node of program.body) {
    if (node.type === 'ExportDefaultDeclaration' && node.declaration.type === 'Identifier') giveAway(node.declaration, 'default');
    if (node.type !== 'ExportNamedDeclaration' || node.source) continue;
    for (const { local, exported: name } of node.specifiers) giveAway(local, name.type === 'Identifier' ? name.name : String(name.value));
  }
  return { declarations, occurrences, members, given };
}
