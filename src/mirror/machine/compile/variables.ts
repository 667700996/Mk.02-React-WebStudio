/**
 * # Where a variable lives
 *
 * Most variables are used by one function only and then stand in its frame, where they cost next to nothing. One that is used by a function
 * further inside may live on after the call that made it, so it gets a cell of its own that both can reach. Which of them need one is seen
 * here, before the first step is written.
 *
 * A variable can also be asked for before it has a value. Where the text shows that this cannot happen, nobody checks.
 */

import { namesOf, type Declared } from '../../language/scope.ts';
import { eachChild, type ClassParts, type Node, type Program } from '../../language/syntax.ts';

/** Stands for a function, or for the part of a class that gives the fields. */
export type Home = object;
export type Variable = {
  name: string;
  home: Home;
  slot: number;
  /** Whether it needs a cell. */
  isShared: boolean;
  /** Whether it may be asked for too early, and so has to begin empty. */
  isEarly: boolean;
  /** Its cell is there before the function begins, because another module may hold it. */
  isLinked: boolean;
  kind: Declared['kind'];
};

const WRAPPERS = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', 'TSNonNullExpression', 'TSInstantiationExpression']);
const FUNCTIONS = new Set(['FunctionExpression', 'ArrowFunctionExpression', 'FunctionDeclaration']);
/** These come into being empty, and only their declaration fills them. */
const LATE = new Set<Declared['kind']>(['const', 'let', 'class', 'import', 'default']);

export type Variables = ReturnType<typeof variablesOf>;

export function variablesOf(program: Program) {
  const homes = new Map<number, Home>();
  /** Declared between the cases of a switch, where what stands above need not have run. */
  const loose = new Set<number>();
  const parts = new Map<ClassParts, { fields: Home; statics: Home }>();

  const visitAll = (nodes: readonly (Node | null)[], home: Home) => {
    for (const node of nodes) if (node) visit(node, home);
  };
  function visitClass(node: ClassParts, home: Home) {
    const own = { fields: {}, statics: {} };
    parts.set(node, own);
    visitAll([node.id, node.superClass], home);
    for (const member of node.body) {
      if (member.type === 'StaticBlock') visitAll(member.body, own.statics);
      else if (member.type !== 'TSIndexSignature') {
        visit(member.key, home);
        if (member.value) visit(member.value, member.type === 'MethodDefinition' ? home : member.static ? own.statics : own.fields);
      }
    }
  }
  function visit(node: Node, home: Home): void {
    if (node.type === 'Identifier' || node.type === 'PrivateIdentifier') return void homes.set(node.at, home);
    if (WRAPPERS.has(node.type)) return visit((node as { expression: Node }).expression, home);
    // What is only declared is given by somebody else.
    if (node.type.startsWith('TS') || ('declare' in node && node.declare)) return;
    if (node.type === 'ClassExpression' || node.type === 'ClassDeclaration') return visitClass(node, home);
    if (node.type === 'SwitchCase') {
      for (const each of node.consequent) if (each.type === 'VariableDeclaration') for (const { id } of each.declarations) loose.add(id.at);
    }
    if (!FUNCTIONS.has(node.type)) return eachChild(node, (child) => visit(child, home));
    if (node.type === 'FunctionDeclaration' && node.id) visit(node.id, home);
    eachChild(node, (child) => void (child === (node as { id?: Node }).id && node.type === 'FunctionDeclaration' ? 0 : visit(child, node)));
  }
  visit(program, program);

  const names = namesOf(program);
  const byHome = new Map<Home, Variable[]>();
  const byDeclared = new Map<Declared, Variable>();
  const at = new Map<number, Variable>();
  const checked = new Set<number>();

  function create(home: Home, name: string, kind: Declared['kind'], isShared = false): Variable {
    const list = byHome.get(home) ?? [];
    byHome.set(home, list);
    const variable = { name, home, slot: list.length, isShared, isEarly: false, isLinked: false, kind };
    list.push(variable);
    return variable;
  }

  for (const declared of names.declarations) {
    const home = declared.kind === 'default' ? program : homes.get(declared.at);
    if (!home || declared.kind === 'type' || declared.kind === 'interface' || declared.kind === 'type parameter') continue;
    const variable = create(home, declared.name, declared.kind);
    if (declared.exported || declared.kind === 'import') variable.isShared = variable.isLinked = true;
    byDeclared.set(declared, variable);
    at.set(declared.at, variable);
  }
  for (const { declaration, at: place } of names.occurrences) {
    const variable = declaration && byDeclared.get(declaration);
    const home = homes.get(place);
    if (!variable || !home) continue;
    at.set(place, variable);
    if (home !== variable.home) variable.isShared = true;
    if (LATE.has(variable.kind) && (home !== variable.home || place < declaration.whole.end || loose.has(declaration.at))) {
      checked.add(place);
      variable.isEarly = true;
    }
  }
  return {
    names,
    /** The variable that a name speaks of, by where the name stands. Nobody has given out what comes from outside. */
    of: (place: number) => at.get(place),
    isChecked: (place: number) => checked.has(place),
    in: (home: Home) => byHome.get(home) ?? [],
    partsOf: (node: ClassParts) => parts.get(node)!,
    /** One that stands in no text, for what the steps themselves have to keep. */
    create,
    defaultOf: () => names.declarations.filter(({ kind }) => kind === 'default').map((each) => byDeclared.get(each)!)[0],
    declaredAs: (declared: Declared) => byDeclared.get(declared),
  };
}
