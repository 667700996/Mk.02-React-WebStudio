/** Statements. Each leaves the stack as it found it. */

import type { Binding, Statement, VariableDeclaration } from '../../language/syntax.ts';
import type { Label } from './writer.ts';
import type { Compiler, Parts } from './compiler.ts';
import { placesIn, type Variable } from './variables.ts';

/** These take their names themselves, for `break` and for `continue`. What is named twice hands the first name on. */
const LOOPS = new Set<Statement['type']>(['ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement', 'SwitchStatement', 'LabeledStatement']);

export function createStatements(compiler: Compiler, parts: Parts): Partial<Parts> {
  const { emit, variables } = compiler;
  const write = () => compiler.write;
  const label = () => write().label();

  const namesOf = (node: VariableDeclaration): Variable[] => node.declarations.flatMap(({ id }) => placesIn(id).map((at) => variables.of(at)!));
  const inner = (node: Statement): Statement => ((node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration') && node.declaration
    ? (node.declaration as Statement) : node);

  /** Given by somebody else, and only declared here. */
  const isForeign = (node: Statement) => 'declare' in node && node.declare === true;

  /** Opens the variables of a block. Its functions are there from the beginning. */
  function open(body: readonly Statement[]) {
    const nodes = body.map(inner).filter((each) => !isForeign(each));
    for (const node of nodes) {
      if (node.type === 'VariableDeclaration' && node.kind !== 'var') namesOf(node).forEach((each) => compiler.open(each, true));
      if ((node.type === 'ClassDeclaration' || node.type === 'FunctionDeclaration') && node.id) compiler.open(variables.of(node.id.at)!, true);
    }
    for (const node of nodes) {
      if (node.type !== 'FunctionDeclaration' || !node.body) continue;
      // It is made here, but what stands for it is where it is written.
      compiler.standingFor(node, () => parts.closure(node, node.id?.name ?? 'default'));
      compiler.set(node.id ? variables.of(node.id.at)! : variables.defaultOf());
    }
  }
  function block(body: readonly Statement[]) {
    open(body);
    for (const each of body) statement(each);
  }

  function declare(node: VariableDeclaration) {
    for (const { id, init } of node.declarations) {
      if (init) parts.expression(init, id.type === 'Identifier' ? id.name : '');
      else if (node.kind === 'var') continue;
      else emit('UNDEFINED');
      parts.bind(id, true);
    }
  }

  /** What a loop takes up in each round: a new variable, or something that is there already. */
  function take(head: VariableDeclaration | Binding) {
    if (head.type !== 'VariableDeclaration') return parts.bind(head, false);
    if (head.kind !== 'var') namesOf(head).forEach((each) => compiler.open(each, true));
    parts.bind(head.declarations[0].id, true);
  }

  function jumpOut(node: Extract<Statement, { type: 'BreakStatement' | 'ContinueStatement' }>) {
    const isBreak = node.type === 'BreakStatement';
    const control = compiler.leaveUpTo(({ labels, exit, again, isOpen }) =>
      (node.label ? labels.includes(node.label.name) && (isBreak ? exit : again) !== null : isBreak ? isOpen : again !== null));
    if (!control) return compiler.fail('There is nothing around this that could be left', node);
    if (isBreak) control.leave();
    write().jump('JUMP', (isBreak ? control.exit : control.again)!);
  }

  function goBack(node: Extract<Statement, { type: 'ReturnStatement' }>) {
    const { here } = compiler;
    if (node.argument) parts.expression(node.argument);
    else emit('UNDEFINED');
    if (here.isAsync && here.isGenerator) {
      emit('AWAIT');
      emit('WOKEN');
    }
    if (here.controls.length) {
      // What is tidied up on the way uses the stack, so the value waits elsewhere.
      const kept = variables.create(here.home, '', 'var');
      compiler.set(kept);
      compiler.leaveUpTo(() => false);
      compiler.get(kept);
    }
    emit('RETURN');
  }

  function attempt({ block: tried, handler, finalizer }: Extract<Statement, { type: 'TryStatement' }>) {
    const [thrown, always, end] = [label(), label(), label()];
    const catching = () => {
      if (!handler) return block(tried.body);
      const [caught, over] = [label(), label()];
      write().jump('TRY', caught);
      compiler.inside({ leave: () => emit('END_TRY') }, () => block(tried.body));
      emit('END_TRY');
      write().jump('JUMP', over);
      write().put(caught);
      if (handler.param) {
        placesIn(handler.param).forEach((at) => compiler.open(variables.of(at)!, true));
        parts.bind(handler.param, true);
      } else emit('DROP');
      block(handler.body.body);
      write().put(over);
    };
    if (!finalizer) return catching();
    /** Below the way back lies what was thrown, or something in its place. */
    const visit = () => {
      emit('UNDEFINED');
      write().jump('VISIT', always);
      emit('DROP');
    };
    write().jump('TRY_ALWAYS', thrown);
    compiler.inside({ leave: () => {
      emit('END_TRY');
      visit();
    } }, catching);
    emit('END_TRY');
    visit();
    write().jump('JUMP', end);
    write().put(thrown);
    write().jump('VISIT', always);
    emit('THROW_ON');
    write().put(always);
    compiler.inside({ leave: () => {
      emit('DROP');
      emit('DROP');
    } }, () => block(finalizer.body));
    emit('COME_BACK');
    write().put(end);
  }

  function choose({ discriminant, cases }: Extract<Statement, { type: 'SwitchStatement' }>, labels: string[]) {
    const exit = label();
    parts.expression(discriminant);
    const doors = cases.map(label);
    compiler.inside({ labels, exit, isOpen: true }, () => {
      open(cases.flatMap(({ consequent }) => consequent));
      cases.forEach(({ test }, i) => {
        if (!test) return;
        parts.expression(test);
        // With `switch (true)` it is the case that asks.
        compiler.standingFor(discriminant.type === 'Literal' ? test : discriminant, () => void write().jump('CASE', doors[i]));
      });
      emit('DROP');
      const usual = cases.findIndex(({ test }) => !test);
      write().jump('JUMP', usual < 0 ? exit : doors[usual]);
      cases.forEach(({ consequent }, i) => {
        write().put(doors[i]);
        consequent.forEach((each) => statement(each));
      });
    });
    write().put(exit);
  }

  function goThrough(node: Extract<Statement, { type: 'ForOfStatement' | 'ForInStatement' }>, labels: string[]) {
    const isWaiting = node.type === 'ForOfStatement' && node.await;
    const [again, exit, over, thrown] = [label(), label(), label(), label()];
    if (node.left.type === 'VariableDeclaration' && node.left.kind !== 'var') for (const each of namesOf(node.left)) if (each.isEarly) compiler.open(each, true);
    parts.expression(node.right);
    if (isWaiting) emit('WALK_ASKING', 1);
    else emit(node.type === 'ForInStatement' ? 'WALK_NAMES' : 'WALK');
    write().jump('TRY_ALWAYS', thrown);
    write().put(again);
    if (isWaiting) {
      emit('ASK');
      emit('AWAIT');
      emit('WOKEN');
    }
    compiler.standingFor({ at: node.at, end: node.body.at }, () => write().jump(isWaiting ? 'UNPACK' : 'STEP', over));
    const leave = () => {
      emit('END_TRY');
      if (!isWaiting) return emit('CLOSE');
      const closed = label();
      write().jump('ASK_TO_CLOSE', closed);
      emit('AWAIT');
      emit('WOKEN');
      emit('CHECK_CLOSED');
      write().put(closed);
    };
    compiler.inside({ labels, exit, again, isOpen: true, leave }, () => {
      take(node.left);
      statement(node.body);
    });
    write().jump('JUMP', again);
    write().put(over);
    emit('END_TRY');
    emit('DROP');
    write().jump('JUMP', exit);
    write().put(thrown);
    if (isWaiting) {
      const closed = label();
      write().jump('ASK_TO_CLOSE_THROWN', closed);
      emit('AWAIT');
      emit('FORGET');
      write().put(closed);
      emit('THROW_ON');
    } else emit('CLOSE_AND_THROW');
    write().put(exit);
  }

  function repeat(node: Extract<Statement, { type: 'ForStatement' }>, labels: string[]) {
    const { init, test, update } = node;
    const [first, again, exit] = [label(), label(), label()];
    const own = init?.type === 'VariableDeclaration' && init.kind !== 'var' ? namesOf(init) : [];
    own.forEach((each) => compiler.open(each, true));
    if (init?.type === 'VariableDeclaration') declare(init);
    else if (init) parts.effect(init);
    // What was made while they began keeps the variables of then. The first round has its own already.
    const renew = () => own.forEach((each) => each.isShared && emit('RENEW', each.slot));
    renew();
    write().put(first);
    if (test) {
      parts.expression(test);
      write().jump('JUMP_UNLESS', exit);
    }
    compiler.inside({ labels, exit, again, isOpen: true }, () => statement(node.body));
    write().put(again);
    renew();
    if (update) parts.effect(update);
    write().jump('JUMP', first);
    write().put(exit);
  }

  function loop(node: Extract<Statement, { type: 'WhileStatement' | 'DoWhileStatement' }>, labels: string[]) {
    const [first, again, exit]: Label[] = [label(), label(), label()];
    const isLate = node.type === 'DoWhileStatement';
    write().put(first);
    const ask = () => {
      write().put(again);
      parts.expression(node.test);
      write().jump(isLate ? 'JUMP_IF' : 'JUMP_UNLESS', isLate ? first : exit);
    };
    if (!isLate) ask();
    compiler.inside({ labels, exit, again, isOpen: true }, () => statement(node.body));
    if (isLate) ask();
    else write().jump('JUMP', again);
    write().put(exit);
  }

  function statement(node: Statement, labels: string[] = []): void {
    compiler.standingFor(node, () => {
      switch (node.type) {
        case 'ExpressionStatement':
          return parts.effect(node.expression);
        case 'VariableDeclaration':
          return node.declare ? undefined : declare(node);
        case 'BlockStatement':
          return block(node.body);
        case 'IfStatement': {
          const [other, end] = [label(), label()];
          parts.expression(node.test);
          write().jump('JUMP_UNLESS', other);
          statement(node.consequent);
          if (node.alternate) write().jump('JUMP', end);
          write().put(other);
          if (node.alternate) statement(node.alternate);
          return write().put(end);
        }
        case 'ForStatement':
          return repeat(node, labels);
        case 'ForInStatement':
        case 'ForOfStatement':
          return goThrough(node, labels);
        case 'WhileStatement':
        case 'DoWhileStatement':
          return loop(node, labels);
        case 'SwitchStatement':
          return choose(node, labels);
        case 'LabeledStatement': {
          const names = [...labels, node.label.name];
          if (LOOPS.has(node.body.type)) return statement(node.body, names);
          // Something with a name that is no loop can only be left.
          const exit = label();
          compiler.inside({ labels: names, exit }, () => statement(node.body));
          return write().put(exit);
        }
        case 'BreakStatement':
        case 'ContinueStatement':
          return jumpOut(node);
        case 'ReturnStatement':
          return goBack(node);
        case 'ThrowStatement':
          parts.expression(node.argument);
          return emit('THROW');
        case 'TryStatement':
          return attempt(node);
        case 'ClassDeclaration':
          if (node.declare) return;
          parts.classOf(node, node.id?.name ?? 'default');
          return compiler.set(node.id ? variables.of(node.id.at)! : variables.defaultOf());
        case 'ExportNamedDeclaration':
          return node.declaration ? statement(node.declaration) : undefined;
        case 'ExportDefaultDeclaration': {
          const { declaration } = node;
          if (declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration') return statement(declaration);
          if (declaration.type.startsWith('TS') || declaration.type === 'VariableDeclaration') return;
          parts.expression(declaration as Parameters<Parts['expression']>[0], 'default');
          // What already has a name is handed out under that, and nothing has to be kept twice.
          return declaration.type === 'Identifier' ? emit('DROP') : compiler.set(variables.defaultOf());
        }
        case 'TSEnumDeclaration':
        case 'TSModuleDeclaration':
          return 'declare' in node && node.declare ? undefined : compiler.fail('Only what goes away with the types is known here, and this does not', node);
      }
    });
  }

  return { statement, block };
}
