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
import { IT, type Guest } from './guest.ts';
import { eachChild, type ArrowFunctionExpression, type Binding, type ClassParts, type Node, type Program, type Span } from '../../language/syntax.ts';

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
  /** Whether it can only be given a value where it is declared. */
  isFixed: boolean;
  /** Its cell is there before the function begins, because another module may hold it. */
  isLinked: boolean;
  kind: Declared['kind'];
};

const WRAPPERS = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', 'TSNonNullExpression', 'TSInstantiationExpression']);
const FUNCTIONS = new Set(['FunctionExpression', 'ArrowFunctionExpression', 'FunctionDeclaration']);
/** These come into being empty, and only their declaration fills them. */
const LATE = new Set<Declared['kind']>(['const', 'let', 'class', 'import', 'default']);

export type Variables = ReturnType<typeof variablesOf>;

/** The names of a pattern, by where they stand. */
export function placesIn(pattern: Binding): number[] {
  switch (pattern.type) {
    case 'Identifier':
      return [pattern.at];
    case 'AssignmentPattern':
      return placesIn(pattern.left);
    case 'RestElement':
      return placesIn(pattern.argument);
    case 'ArrayPattern':
      return pattern.elements.flatMap((each) => (each ? placesIn(each) : []));
    case 'ObjectPattern':
      return pattern.properties.flatMap((each) => placesIn(each.type === 'RestElement' ? each : (each.value as Binding)));
    default:
      return [];
  }
}

export function variablesOf(program: Program, guest: Guest | null = null) {
  const homes = new Map<number, Home>();
  /** Declared between the cases of a switch, where what stands above need not have run. */
  const loose = new Set<number>();
  const parts = new Map<ClassParts, { fields: Home; statics: Home }>();
  /** Where a class ends, by where its name stands. */
  const insides = new Map<number, number>();
  /** The names that functions have only inside themselves. */
  const ownNames = new Set<number>();
  /** Where a `var` is declared, and where the body of each function begins that works something out for its parameters. */
  const loud = new Set<number>();
  const bodies = new Map<Home, number>();
  /** What a loop goes through is worked out when its variable is there and has no value yet: where that ends, by where the name stands. */
  const heads = new Map<number, number>();
  const caught: (Span & { name: string; param: number })[] = [];

  const visitAll = (nodes: readonly (Node | null)[], home: Home) => {
    for (const node of nodes) if (node) visit(node, home);
  };
  function visitClass(node: ClassParts & Span, home: Home) {
    if (node.id) insides.set(node.id.at, node.end);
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
  let guestHome: Home | null = null;
  function visit(node: Node, home: Home): void {
    if (guest && !guestHome && node.at === guest.at && node.end === guest.end) {
      guestHome = home;
      visit(guest.node, home);
    }
    if (node.type === 'Identifier' || node.type === 'PrivateIdentifier') return void homes.set(node.at, home);
    if (WRAPPERS.has(node.type)) return visit((node as { expression: Node }).expression, home);
    // What is only declared is given by somebody else.
    if (node.type.startsWith('TS') || ('declare' in node && node.declare)) return;
    if (node.type === 'ClassExpression' || node.type === 'ClassDeclaration') return visitClass(node, home);
    if (node.type === 'SwitchCase') {
      for (const each of node.consequent) if (each.type === 'VariableDeclaration') for (const { id } of each.declarations) loose.add(id.at);
    }
    if (node.type === 'VariableDeclaration' && node.kind === 'var') for (const { id } of node.declarations) for (const place of placesIn(id)) loud.add(place);
    if ((node.type === 'ForOfStatement' || node.type === 'ForInStatement') && node.left.type === 'VariableDeclaration' && node.left.kind !== 'var') {
      for (const place of placesIn(node.left.declarations[0].id)) heads.set(place, node.right.end);
    }
    if (node.type === 'CatchClause' && node.param?.type === 'Identifier') caught.push({ name: node.param.name, param: node.param.at, at: node.body.at, end: node.body.end });
    if (!FUNCTIONS.has(node.type)) return eachChild(node, (child) => visit(child, home));
    const { params, body } = node as ArrowFunctionExpression;
    if (body && params.some(({ type }) => type !== 'Identifier')) bodies.set(node, body.at);
    if (node.type === 'FunctionExpression' && node.id) ownNames.add(node.id.at);
    if (node.type === 'FunctionDeclaration' && node.id) visit(node.id, home);
    eachChild(node, (child) => void (child === (node as { id?: Node }).id && node.type === 'FunctionDeclaration' ? 0 : visit(child, node)));
  }
  visit(program, program);

  const names = namesOf(program, guest);
  const byHome = new Map<Home, Variable[]>();
  const byDeclared = new Map<Declared, Variable>();
  const at = new Map<number, Variable>();
  const checked = new Set<number>();
  const fixed = new Set<number>();

  function create(home: Home, name: string, kind: Declared['kind'], isShared = false): Variable {
    const list = byHome.get(home) ?? [];
    byHome.set(home, list);
    const variable = { name, home, slot: list.length, isShared, isEarly: false, isFixed: kind === 'const' || kind === 'import', isLinked: false, kind };
    list.push(variable);
    return variable;
  }

  for (const declared of names.declarations) {
    const home = declared.kind === 'default' ? program : homes.get(declared.at);
    if (!home || declared.kind === 'type' || declared.kind === 'interface' || declared.kind === 'type parameter') continue;
    const variable = create(home, declared.name, declared.kind);
    if (declared.exported || declared.kind === 'import') variable.isShared = variable.isLinked = true;
    if (ownNames.has(declared.at)) variable.isFixed = true;
    // What gives an object its fields is a function of its own, and it asks for the private names whether the text does so or not.
    if (declared.name.startsWith('#')) variable.isShared = true;
    byDeclared.set(declared, variable);
    at.set(declared.at, variable);
  }
  // A `var` with the name of a parameter is usually that parameter. If a function among the parameters may have got hold of it, it is another
  // variable, which begins with the same value.
  const twins = new Map<Variable, Variable>();
  for (const { declaration, at: place } of names.occurrences) {
    const variable = declaration && byDeclared.get(declaration);
    if (variable?.kind === 'parameter' && loud.has(place) && bodies.has(variable.home) && !twins.has(variable)) twins.set(variable, create(variable.home, variable.name, 'var'));
  }
  /** What a guest finds under its own name for the value that it stands for. */
  const it = guest && guestHome && create(guestHome, IT, 'const', true);
  for (const { declaration, name, at: text } of names.occurrences) {
    const isGuest = guest !== null && text >= guest.node.at && (declaration?.at ?? 0) < guest.node.at;
    if (isGuest && it && name === IT) {
      at.set(text, it);
      fixed.add(text);
      continue;
    }
    // A guest speaks of a variable from where it is a guest.
    const place = isGuest ? guest.at : text;
    const given = declaration && byDeclared.get(declaration);
    const variable: Variable | null | undefined = given && place >= (bodies.get(given.home) ?? Infinity) ? (twins.get(given) ?? given) : given;
    const home = homes.get(text);
    if (!variable || !home) continue;
    at.set(text, variable);
    if (home !== variable.home) variable.isShared = true;
    const isEarly = place < Math.max(declaration!.whole.end, heads.get(declaration!.at) ?? 0);
    // Inside of itself a class has its name for good.
    if (variable.isFixed || place < (insides.get(declaration!.at) ?? 0)) fixed.add(text);
    if (variable.kind === 'parameter' ? isEarly : LATE.has(variable.kind) && (home !== variable.home || isEarly || isGuest || loose.has(declaration!.at))) {
      checked.add(text);
      variable.isEarly = true;
    }
  }
  // A `var` with the name of what was caught is declared for the whole function, but the value that it is given there goes to what was caught.
  for (const { name, param, at: from, end } of caught) {
    for (const place of loud) if (place > from && place < end && at.get(place)?.name === name && homes.get(place) === homes.get(param)) at.set(place, at.get(param)!);
  }
  return {
    names,
    it,
    /** The variable that a name speaks of, by where the name stands. Nobody has given out what comes from outside. */
    of: (place: number) => at.get(place),
    isChecked: (place: number) => checked.has(place),
    /** Whether the variable cannot be given another value there. */
    isFixed: (place: number) => fixed.has(place),
    in: (home: Home) => byHome.get(home) ?? [],
    partsOf: (node: ClassParts) => parts.get(node)!,
    /** The parameters of a function that a variable in its body begins with. */
    twinsIn: (home: Home) => [...twins].filter(([parameter]) => parameter.home === home),
    /** One that stands in no text, for what the steps themselves have to keep. */
    create,
    defaultOf: () => names.declarations.filter(({ kind }) => kind === 'default').map((each) => byDeclared.get(each)!)[0],
    declaredAs: (declared: Declared) => byDeclared.get(declared),
  };
}
