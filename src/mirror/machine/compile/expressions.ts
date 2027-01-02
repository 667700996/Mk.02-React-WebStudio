/** Expressions. Each leaves exactly one value on the stack. */

import { SourceError } from '../../language/lexer.ts';
import type { Argument, Expression, Key, Node, PrivateIdentifier, Property, SpreadElement, Super } from '../../language/syntax.ts';
import type { Label } from './writer.ts';
import type { Step } from '../steps.ts';
import { keyOf, type Key as Name } from '../values.ts';
import type { AnyFunction, Compiler, Parts } from './compiler.ts';

const BINARY: Record<string, Step> = {
  '+': 'ADD', '-': 'SUBTRACT', '*': 'MULTIPLY', '/': 'DIVIDE', '%': 'REMAINDER', '**': 'POWER', '&': 'BIT_AND', '|': 'BIT_OR', '^': 'BIT_XOR',
  '<<': 'SHIFT_LEFT', '>>': 'SHIFT_RIGHT', '>>>': 'SHIFT_RIGHT_FILL', '<': 'LESS', '<=': 'LESS_OR_SAME', '>': 'MORE', '>=': 'MORE_OR_SAME',
  '===': 'SAME', '!==': 'NOT_SAME', '==': 'EQUAL', '!=': 'NOT_EQUAL', in: 'IN', instanceof: 'INSTANCE_OF',
};
const UNARY: Record<string, Step> = { '-': 'NEGATE', '+': 'TO_NUMBER', '~': 'FLIP', '!': 'NOT', typeof: 'TYPE_OF' };
const SHORT: Record<string, Step> = { '||': 'OR', '&&': 'AND', '??': 'IF_NONE' };

/** An expression without the words about its type. */
export function bare(node: Expression): Expression {
  return node.type === 'TSAsExpression' || node.type === 'TSSatisfiesExpression' || node.type === 'TSNonNullExpression' || node.type === 'TSTypeAssertion'
    || node.type === 'TSInstantiationExpression' ? bare(node.expression) : node;
}
const isFunction = (node: Node): node is AnyFunction => node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression';
/** Whether it has no name of its own and takes that of whatever it is given to. */
export const isNameless = (node: Node) => node.type === 'ArrowFunctionExpression' || ((node.type === 'FunctionExpression' || node.type === 'ClassExpression') && !node.id);
/** The name of a property if the text says it outright. */
export function nameIn(key: Key, isComputed: boolean): Name | null {
  if (key.type === 'Literal' && (typeof key.value === 'string' || typeof key.value === 'number')) return keyOf(key.value);
  return !isComputed && key.type === 'Identifier' ? keyOf(key.name) : null;
}

export function createExpressions(compiler: Compiler, parts: Parts): Partial<Parts> {
  const { emit, variables } = compiler;
  const write = () => compiler.write;
  /** Where the chains end that one is inside of. */
  const chains: Label[] = [];

  function expression(node: Expression, name = '') {
    compiler.standingFor(node, () => {
      leave(node, name);
      if (node.type !== 'Literal' && !isFunction(node) && !node.type.startsWith('TS')) compiler.note(node);
    });
  }

  /** Nobody wants the value, so some of the work can be spared. */
  function effect(node: Expression) {
    const inner = bare(node);
    if (inner.type === 'UpdateExpression' && !compiler.isWatched) return compiler.standingFor(inner, () => {
      step(inner, true);
      emit('DROP');
    });
    expression(inner);
    emit('DROP');
  }

  function step(node: Extract<Expression, { type: 'UpdateExpression' }>, isPrefix = node.prefix) {
    const { argument, operator } = node;
    const place = parts.place(argument as never);
    place.load();
    if (!isPrefix) {
      emit('TO_NUMERIC');
      // What is told is what it was before, so that is what can be another.
      compiler.beforeGiving(node, () => emit('TO_NUMERIC'));
      emit('COPY', 0);
      emit('SINK', place.size + 1);
    }
    emit(operator === '++' ? 'UP' : 'DOWN');
    if (isPrefix) compiler.beforeGiving(node);
    place.store();
    if (!isPrefix) emit('DROP');
  }

  function identifier(node: { at: number; name: string }) {
    const variable = variables.of(node.at);
    if (variable) compiler.get(variable, variables.isChecked(node.at));
    else if (node.name === 'undefined') emit('UNDEFINED');
    else if (node.name === 'arguments') emit('ARGUMENTS');
    else write().named('GET_GLOBAL', keyOf(node.name));
  }

  function key(node: Key, isComputed: boolean) {
    const name = nameIn(node, isComputed);
    if (name !== null) write().constant(name);
    else expression(node as Expression);
  }
  const secret = (node: PrivateIdentifier) => {
    const variable = variables.of(node.at);
    if (!variable) throw new SourceError(`#${node.name} is not known here`, '', node.at);
    compiler.get(variable, false);
  };

  function member(node: Extract<Expression, { type: 'MemberExpression' }>, isCalled = false) {
    const { object, property, computed } = node;
    if (object.type === 'Super') {
      if (isCalled) emit('SELF');
      key(property, computed);
      return emit('GET_SUPER');
    }
    expression(object);
    if (node.optional) write().jump('SKIP', chains.at(-1)!);
    if (property.type === 'PrivateIdentifier') {
      if (isCalled) emit('COPY', 0);
      secret(property);
      return emit('GET_SECRET');
    }
    const name = nameIn(property, computed);
    if (name !== null) write().named(isCalled ? 'GET_METHOD' : 'GET', name);
    else {
      expression(property);
      emit(isCalled ? 'GET_METHOD_AT' : 'GET_AT');
    }
  }

  /** Leaves what is called, and below it the one it is called on. */
  function callee(node: Expression | Super) {
    const inner = node.type === 'Super' ? node : bare(node);
    const isChain = inner.type === 'ChainExpression';
    const asked = isChain ? inner.expression : inner;
    if (asked.type !== 'MemberExpression') {
      emit('UNDEFINED');
      return expression(inner as Expression);
    }
    const ask = () => compiler.standingFor(asked, () => {
      member(asked, true);
      compiler.note(asked);
    });
    if (!isChain) return ask();
    // In brackets a chain ends before the call, which goes on even if there is nothing to be called.
    const end = write().label();
    chain(() => {
      ask();
      write().jump('JUMP', end);
    });
    emit('UNDEFINED');
    write().put(end);
  }

  /** Lays down the arguments one by one, or as a list if nobody can say how many there are. */
  function pass(list: readonly Argument[], plain: Step, whole: Step, extra = 0) {
    if (list.every((each) => each.type !== 'SpreadElement')) {
      for (const each of list) expression(each as Expression);
      return emit(plain, list.length + extra);
    }
    emit('LIST', 0);
    list.forEach(append);
    emit(whole);
  }
  function append(node: Argument) {
    expression(node.type === 'SpreadElement' ? node.argument : node);
    emit(node.type === 'SpreadElement' ? 'APPEND_ALL' : 'APPEND');
  }

  function property(node: Property | SpreadElement) {
    if (node.type === 'SpreadElement') {
      expression(node.argument);
      return emit('SPREAD_INTO');
    }
    const value = node.value as Expression;
    const name = nameIn(node.key, node.computed);
    const isMethod = node.method || node.kind !== 'init';
    if (!isMethod && name === '__proto__' && !node.shorthand && !node.computed) {
      expression(value);
      return emit('SET_LINE');
    }
    const isBound = name === null || isMethod;
    if (isBound) {
      key(node.key, node.computed);
      if (name === null) emit('TO_KEY');
    }
    const prefix = node.kind === 'init' ? '' : `${node.kind} `;
    if (isMethod) {
      parts.closure(value as AnyFunction, prefix + String(name ?? ''), node);
      emit('AT_HOME', 2);
    } else expression(value, String(name ?? ''));
    if (name === null && (isMethod || isNameless(value))) emit('NAME_AFTER', ['init', 'get', 'set'].indexOf(node.kind));
    if (node.kind !== 'init') emit(node.kind === 'get' ? 'PUT_GETTER' : 'PUT_SETTER', 1);
    else if (isBound) emit('PUT_AT');
    else write().named('PUT', name!);
  }

  function assignment(node: Extract<Expression, { type: 'AssignmentExpression' }>) {
    const { left, operator, right } = node;
    const name = left.type === 'Identifier' ? left.name : '';
    if (operator === '=' && (left.type === 'ArrayPattern' || left.type === 'ObjectPattern')) {
      expression(right);
      emit('COPY', 0);
      return parts.bind(left, false);
    }
    const place = parts.place(left);
    const store = () => {
      compiler.beforeGiving(node);
      place.store();
    };
    if (operator === '=') {
      expression(right, name);
      return store();
    }
    place.load();
    const short = SHORT[operator.slice(0, -1)];
    if (!short) {
      expression(right);
      emit(BINARY[operator.slice(0, -1)]);
      return store();
    }
    const [kept, end] = [write().label(), write().label()];
    write().jump(short, kept);
    expression(right, name);
    store();
    write().jump('JUMP', end);
    write().put(kept);
    if (place.size) emit('SINK', place.size);
    for (let i = 0; i < place.size; i++) emit('DROP');
    write().put(end);
  }

  function remove(node: Expression) {
    const inner = node.type === 'ChainExpression' ? node.expression : bare(node);
    if (inner.type !== 'MemberExpression' || inner.object.type === 'Super') {
      effect(inner);
      return write().constant(true);
    }
    expression(inner.object);
    if (inner.optional) write().jump('SKIP', chains.at(-1)!);
    const name = nameIn(inner.property, inner.computed);
    if (name !== null) return write().named('DELETE', name);
    expression(inner.property as Expression);
    emit('DELETE_AT');
  }

  /** Runs what belongs to a chain, which ends here if there is nothing to go on with. */
  function chain(run: () => void) {
    const end = write().label();
    chains.push(end);
    run();
    chains.pop();
    write().put(end);
  }

  function leave(node: Expression, name: string): void {
    switch (node.type) {
      case 'Identifier':
        return identifier(node);
      case 'Literal':
        return node.regex ? write().pattern(node.regex.pattern, node.regex.flags) : write().constant(node.value);
      case 'TemplateLiteral':
        write().constant(node.quasis[0].value.cooked!);
        node.expressions.forEach((each, i) => {
          expression(each);
          emit('TO_TEXT');
          emit('ADD');
          const text = node.quasis[i + 1].value.cooked!;
          if (!text) return;
          write().constant(text);
          emit('ADD');
        });
        return;
      case 'TaggedTemplateExpression': {
        callee(node.tag);
        const texts = node.quasi.quasis.map(({ value }) => value);
        write().template(texts.map(({ cooked }) => cooked), texts.map(({ raw }) => raw));
        node.quasi.expressions.forEach((each) => expression(each));
        return emit('CALL', texts.length);
      }
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        return parts.closure(node, node.type === 'FunctionExpression' && node.id ? node.id.name : name);
      case 'ClassExpression':
        return parts.classOf(node, node.id?.name ?? name);
      case 'MemberExpression':
        return member(node);
      case 'ChainExpression':
        return chain(() => expression(node.expression));
      case 'CallExpression':
        if (node.callee.type === 'Super') return pass(node.arguments, 'SUPER', 'SUPER_LIST');
        callee(node.callee);
        if (node.optional) write().jump('SKIP_CALL', chains.at(-1)!);
        // If it is no function, the message speaks of this part only.
        return compiler.standingFor(node.callee, () => pass(node.arguments, 'CALL', 'CALL_LIST'));
      case 'NewExpression':
        expression(node.callee);
        return compiler.standingFor(node.callee, () => pass(node.arguments, 'NEW', 'NEW_LIST'));
      case 'ThisExpression':
        return emit('SELF');
      case 'ArrayExpression':
        if (node.elements.every((each) => each && each.type !== 'SpreadElement')) {
          for (const each of node.elements) expression(each as Expression);
          return emit('LIST', node.elements.length);
        }
        emit('LIST', 0);
        for (const each of node.elements) {
          if (each) append(each);
          else emit('APPEND_HOLE');
        }
        return;
      case 'ObjectExpression':
        emit('OBJECT');
        return node.properties.forEach(property);
      case 'UnaryExpression': {
        const { operator, argument } = node;
        if (operator === 'delete') return argument.type === 'ChainExpression' ? chain(() => remove(argument)) : remove(argument);
        if (operator === 'void') {
          effect(argument);
          return emit('UNDEFINED');
        }
        const inner = bare(argument);
        if (operator === 'typeof' && inner.type === 'Identifier' && !variables.of(inner.at)) write().named('FIND_GLOBAL', keyOf(inner.name));
        else expression(argument);
        return emit(UNARY[operator]);
      }
      case 'UpdateExpression':
        return step(node);
      case 'BinaryExpression':
        if (node.left.type === 'PrivateIdentifier') secret(node.left);
        else expression(node.left);
        expression(node.right);
        return emit(BINARY[node.operator]);
      case 'LogicalExpression': {
        const end = write().label();
        expression(node.left);
        write().jump(SHORT[node.operator], end);
        expression(node.right);
        return write().put(end);
      }
      case 'AssignmentExpression':
        return assignment(node);
      case 'ConditionalExpression': {
        const [other, end] = [write().label(), write().label()];
        expression(node.test);
        write().jump('JUMP_UNLESS', other);
        expression(node.consequent, name);
        write().jump('JUMP', end);
        write().put(other);
        expression(node.alternate, name);
        return write().put(end);
      }
      case 'SequenceExpression':
        node.expressions.slice(0, -1).forEach(effect);
        return expression(node.expressions.at(-1)!, name);
      case 'AwaitExpression':
        expression(node.argument);
        emit('AWAIT');
        return emit('WOKEN');
      case 'YieldExpression':
        return yielding(node);
      case 'MetaProperty':
        return emit(node.meta.name === 'new' ? 'TARGET' : 'OBJECT');
      case 'TSAsExpression':
      case 'TSSatisfiesExpression':
      case 'TSTypeAssertion':
      case 'TSNonNullExpression':
      case 'TSInstantiationExpression':
        return expression(node.expression, name);
      case 'ImportExpression':
        expression(node.source);
        return emit('BRING');
      case 'JSXElement':
      case 'JSXFragment':
        return compiler.fail('Tags are not run here', node);
    }
  }

  function yielding(node: Extract<Expression, { type: 'YieldExpression' }>) {
    const { isAsync } = compiler.here;
    if (node.argument) expression(node.argument);
    else emit('UNDEFINED');
    if (node.delegate) {
      const end = write().label();
      emit('WALK_ASKING', isAsync ? 1 : 0);
      emit('UNDEFINED');
      if (isAsync) {
        const again = write().label();
        write().put(again);
        emit('HAND_ON_LATER');
        emit('AWAIT');
        emit('WOKEN');
        write().jump('TAKE_LATER', end);
        emit('YIELD');
        // The inner iterator is told to end with what that came to.
        const goOn = write().label();
        write().jump('UNLESS_ENDED', goOn);
        emit('AWAIT');
        emit('END_ALL_THE_SAME');
        write().put(goOn);
        write().jump('JUMP', again);
      } else write().jump('HAND_ON', end);
      write().put(end);
      emit('SINK', 1);
      return emit('DROP');
    }
    if (isAsync) {
      emit('AWAIT');
      emit('WOKEN');
    }
    emit('YIELD');
    if (isAsync) endLater();
    emit('WOKEN');
  }
  /** What a generator is told to end with may be a promise. How it was woken otherwise is left for the next step to see. */
  function endLater() {
    const goOn = write().label();
    write().jump('UNLESS_ENDED', goOn);
    emit('AWAIT');
    emit('WOKEN');
    emit('LEAVE');
    write().put(goOn);
  }

  return { expression, effect, key };
}
