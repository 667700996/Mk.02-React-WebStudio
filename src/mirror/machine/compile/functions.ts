/** Functions and classes: what happens when one is called, before its first line and after its last. */

import type { BlockStatement, ClassParts, Expression, Parameter, Span } from '../../language/syntax.ts';
import type { FunctionCode } from '../frame.ts';
import type { AnyFunction, Compiler, Parts } from './compiler.ts';
import { isNameless, nameIn } from './expressions.ts';
import type { Home, Variable } from './variables.ts';

const PLAIN = { length: 0, isArrow: false, isAsync: false, isGenerator: false, makes: false, isClass: false, isDerived: false };

export function createFunctions(compiler: Compiler, parts: Parts): Partial<Parts> {
  const { emit, variables } = compiler;

  /** From the arguments to the names of the parameters. */
  function receive(params: readonly Parameter[]) {
    params.forEach((each, i) => {
      const target = each.type === 'TSParameterProperty' ? compiler.fail('A parameter that is a property as well is not run here', each) : each;
      compiler.standingFor(target.type === 'AssignmentPattern' ? target.left : target, () => emit(target.type === 'RestElement' ? 'REST' : 'PARAMETER', i));
      parts.bind(target.type === 'RestElement' ? target.argument : target, true);
    });
  }
  function openAll(home: Home) {
    for (const variable of variables.in(home)) if (variable.kind === 'var' || variable.kind === 'parameter' || variable.kind === 'function') compiler.open(variable, variable.kind === 'parameter' && variable.isEarly);
  }

  function body(node: BlockStatement | Expression) {
    if (node.type === 'BlockStatement') {
      parts.block(node.body);
      emit('UNDEFINED');
    } else parts.expression(node);
    emit('RETURN');
  }

  function write(node: AnyFunction, name: string, kind: Partial<FunctionCode>): FunctionCode {
    if (!node.body) return compiler.fail('This function has no body', node);
    const isArrow = node.type === 'ArrowFunctionExpression';
    const { async: isAsync } = node;
    const isGenerator = !isArrow && node.generator;
    const plain = node.params.findIndex(({ type }) => type === 'AssignmentPattern' || type === 'RestElement');
    const shape = {
      ...PLAIN, name, length: plain < 0 ? node.params.length : plain, isArrow, isAsync, isGenerator, makes: !isArrow && !isAsync && !isGenerator, span: node, ...kind,
    };
    return compiler.within(node, shape, () => {
      openAll(node);
      const own = node.type === 'FunctionExpression' && node.id ? variables.of(node.id.at) : undefined;
      if (own) {
        emit('CALLEE');
        compiler.set(own);
      }
      receive(node.params);
      for (const [parameter, twin] of variables.twinsIn(node)) {
        compiler.get(parameter);
        compiler.set(twin);
      }
      if (isGenerator) {
        emit('START');
        emit('WOKEN');
        emit('DROP');
      }
      body(node.body!);
    });
  }

  const lay = (code: FunctionCode) => emit('CLOSURE', compiler.write.codes.push(code) - 1);
  const closure = (node: AnyFunction, name: string, method?: Span) => lay(write(node, name, method ? { makes: false, span: method } : {}));

  /** The constructor of a class that was written without one. */
  const usual = (node: ClassParts & Span, name: string, isDerived: boolean) =>
    compiler.within({}, { ...PLAIN, name, makes: true, isClass: true, isDerived, span: node }, () => {
      if (isDerived) {
        emit('REST', 0);
        emit('SUPER_LIST');
        emit('DROP');
      }
      emit('UNDEFINED');
      emit('RETURN');
    });

  function classOf(node: ClassParts & Span & { type: string }, name: string) {
    const { fields, statics } = variables.partsOf(node);
    // The methods get hold of it before it has a value. That of a declaration is there since its block began.
    const own = node.id && variables.of(node.id.at);
    if (own && node.type === 'ClassExpression') compiler.open(own, true);
    const isDerived = node.superClass !== null;
    for (const variable of secretsOf(node)) {
      compiler.open(variable, true);
      emit('PRIVATE', compiler.write.keep(variable.name));
      compiler.set(variable);
    }
    if (node.superClass) parts.expression(node.superClass);
    else emit('HOLLOW');
    const first = node.body.find((each) => each.type === 'MethodDefinition' && each.kind === 'constructor');
    const code = first?.type === 'MethodDefinition' && first.value.body ? write(first.value, name, { makes: true, isClass: true, isDerived }) : usual(node, name, isDerived);
    compiler.standingFor(node.superClass ?? node, () => emit('CLASS', compiler.write.codes.push({ ...code, span: node }) - 1));

    /** What is run for each object, and what is run once for the class. */
    const later: Record<'own' | 'shared', (() => void)[]> = { own: [], shared: [] };
    for (const member of node.body) {
      if (member.type === 'StaticBlock') later.shared.push(() => parts.block(member.body));
      if (member.type === 'StaticBlock' || member.type === 'TSIndexSignature') continue;
      const { key, computed } = member;
      const secret = key.type === 'PrivateIdentifier' ? variables.of(key.at)! : null;
      const label = key.type === 'PrivateIdentifier' ? key.name : String(nameIn(key, computed) ?? '');
      if (member.type === 'MethodDefinition') {
        if (member.kind === 'constructor' || !member.value.body) continue;
        const kind = ['method', 'get', 'set'].indexOf(member.kind);
        const full = (kind ? `${member.kind} ` : '') + label;
        const whole = { at: member.at + (member.static ? /^static\s*/.exec(compiler.file.source.slice(member.at))![0].length : 0), end: member.end };
        if (secret) {
          compiler.get(secret);
          closure(member.value, full, whole);
          emit('SECRET_METHOD', kind + (member.static ? 3 : 0));
          continue;
        }
        if (member.static) emit('COPY', 1);
        parts.key(key, computed);
        if (!label) emit('TO_KEY');
        closure(member.value, full, whole);
        emit('AT_HOME', 2);
        if (!label) emit('NAME_AFTER', kind);
        emit((['PUT_METHOD', 'PUT_GETTER', 'PUT_SETTER'] as const)[kind], 0);
        if (member.static) emit('DROP');
        continue;
      }
      if (member.declare) continue;
      const { value } = member;
      const isNamedLater = !secret && nameIn(key, computed) === null;
      // A name that is worked out is worked out only once, when the class is made.
      const named = isNamedLater ? variables.create(compiler.here.home, '', 'const', true) : null;
      if (named) {
        parts.key(key, computed);
        emit('TO_KEY');
        compiler.open(named, true);
        compiler.set(named);
      }
      later[member.static ? 'shared' : 'own'].push(() => compiler.standingFor(member, () => {
        emit('SELF');
        if (secret ?? named) compiler.get((secret ?? named)!);
        else parts.key(key, computed);
        if (value) parts.expression(value, label);
        else emit('UNDEFINED');
        if (named && value && isNameless(value)) emit('NAME_AFTER', 0);
        emit(secret ? 'PUT_SECRET' : 'PUT_AT');
        emit('DROP');
      }));
    }
    const give = (home: Home, runs: (() => void)[]) => lay(compiler.within(home, { ...PLAIN, name: '', span: node }, () => {
      runs.forEach((run) => run());
      emit('UNDEFINED');
      emit('RETURN');
    }));
    if (later.own.length) {
      give(fields, later.own);
      emit('FIELDS');
    }
    if (own) {
      emit('COPY', 1);
      compiler.set(own);
    }
    if (later.shared.length) {
      give(statics, later.shared);
      emit('OWN_FIELDS');
    }
    emit('DROP');
  }
  /** The private names of a class, each once, though a getter and a setter may share one. */
  const secretsOf = (node: ClassParts): Set<Variable> => new Set(node.body.flatMap((member) =>
    ('key' in member && member.key.type === 'PrivateIdentifier' ? [variables.of(member.key.at)!] : [])));

  return { closure, classOf };
}
