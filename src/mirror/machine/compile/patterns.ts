/** What can stand to the left of =, from a single name to an object that is taken apart. */

import type { ArrayPattern, Binding, Expression, ObjectPattern } from '../../language/syntax.ts';
import type { Step } from '../steps.ts';
import type { Compiler, Parts, Place } from './compiler.ts';
import { bare, isNameless, nameIn } from './expressions.ts';
import { keyOf } from '../values.ts';

export function createPatterns(compiler: Compiler, parts: Parts): Partial<Parts> {
  const { emit, variables } = compiler;
  const write = () => compiler.write;
  const copies = (count: number) => {
    for (let i = 0; i < count; i++) emit('COPY', count - 1);
  };
  /** Something that is read and written by one step each, with `size` values for both. */
  const pair = (size: number, read: () => void, store: () => void): Place => ({
    size,
    read,
    load() {
      copies(size);
      read();
    },
    store,
  });

  function place(target: Binding, isNew = false): Place {
    const node = bare(target as Expression);
    if (node.type === 'Identifier') {
      const variable = variables.of(node.at);
      const read = () => parts.expression(node);
      return {
        size: 0,
        read,
        load: read,
        store() {
          emit('COPY', 0);
          if (!variable) return write().named('SET_GLOBAL', keyOf(node.name));
          if (!isNew && variables.isChecked(node.at)) {
            compiler.get(variable, true);
            emit('DROP');
          }
          if (!isNew && (variable.kind === 'const' || variable.kind === 'import')) emit('IS_FIXED');
          // The name of a function inside itself can be written, which does nothing.
          else compiler.set(variable);
        },
      };
    }
    if (node.type !== 'MemberExpression') return compiler.fail('Nothing can be given to this', node);
    const { object, property, computed } = node;
    const step = (name: Step) => () => emit(name);
    if (object.type === 'Super') {
      parts.key(property, computed);
      return pair(1, step('GET_SUPER'), step('SET_SUPER'));
    }
    parts.expression(object);
    if (property.type === 'PrivateIdentifier') {
      compiler.get(variables.of(property.at)!);
      return pair(2, step('GET_SECRET'), step('SET_SECRET'));
    }
    const name = nameIn(property, computed);
    if (name !== null) return pair(1, () => write().named('GET', name), () => write().named('SET', name));
    parts.expression(property);
    return pair(2, step('GET_AT'), step('SET_AT'));
  }

  /**
   * Gives a value to one target, which may have another value in reserve. What the target needs is laid down first. `value` then adds the
   * value and is told how many lie on top of what it knew.
   */
  function give(target: Binding, isNew: boolean, value: (above: number) => void) {
    const [inner, usual] = target.type === 'AssignmentPattern' ? [target.left, target.right] : [target, null];
    const isPattern = inner.type === 'ArrayPattern' || inner.type === 'ObjectPattern';
    const where = isPattern ? null : place(inner, isNew);
    value(where?.size ?? 0);
    if (usual) {
      const end = write().label();
      write().jump('IF_MISSING', end);
      parts.expression(usual, inner.type === 'Identifier' && isNameless(usual) ? inner.name : '');
      write().put(end);
    }
    if (!where) return bind(inner, isNew);
    if (isNew) compiler.note(inner);
    where.store();
    emit('DROP');
  }

  function takeApartList({ elements }: ArrayPattern, isNew: boolean) {
    const [thrown, end] = [write().label(), write().label()];
    emit('WALK');
    write().jump('TRY_ALWAYS', thrown);
    compiler.inside({ leave: () => {
      emit('END_TRY');
      emit('CLOSE');
    } }, () => {
      for (const element of elements) {
        if (!element) {
          emit('NEXT', 0);
          emit('DROP');
        } else if (element.type === 'RestElement') give(element.argument, isNew, (above) => emit('REMAINING', above));
        else give(element, isNew, (above) => emit('NEXT', above));
      }
    });
    emit('END_TRY');
    emit('CLOSE');
    write().jump('JUMP', end);
    write().put(thrown);
    emit('CLOSE_AND_THROW');
    write().put(end);
  }

  /** The names that were taken have to be kept for what is left over, and lie between the object and what comes next. */
  function takeApartObject({ properties }: ObjectPattern, isNew: boolean) {
    const hasRest = properties.at(-1)?.type === 'RestElement';
    if (!properties.length || (properties.length === 1 && hasRest)) {
      // Taking nothing out of nothing is a mistake all the same.
      emit('COPY', 0);
      emit('IS_THERE');
    }
    let kept = 0;
    for (const each of properties) {
      if (each.type === 'RestElement') {
        give(each.argument, isNew, (above) => {
          for (let i = 0; i <= kept; i++) emit('COPY', kept + above);
          emit('OMIT', kept);
        });
        continue;
      }
      const name = nameIn(each.key, each.computed);
      if (name === null || hasRest) {
        emit('COPY', kept);
        emit('IS_THERE');
        parts.key(each.key, each.computed);
        emit('TO_KEY');
        kept++;
        give(each.value as Binding, isNew, (above) => {
          emit('COPY', kept + above);
          emit('COPY', above + 1);
          emit('GET_AT');
        });
        if (hasRest) continue;
        emit('DROP');
        kept--;
      } else {
        give(each.value as Binding, isNew, (above) => {
          emit('COPY', kept + above);
          write().named('GET', name);
        });
      }
    }
    for (let i = 0; i <= kept; i++) emit('DROP');
  }

  function bind(pattern: Binding, isNew: boolean) {
    compiler.standingFor(pattern, () => {
      if (pattern.type === 'ArrayPattern') return takeApartList(pattern, isNew);
      if (pattern.type === 'ObjectPattern') return takeApartObject(pattern, isNew);
      // The value is there already, below whatever the target lays down.
      give(pattern, isNew, (above) => {
        if (above) emit('LIFT', above);
      });
    });
  }

  return { place, bind };
}
