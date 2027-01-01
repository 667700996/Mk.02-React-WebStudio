/** Classes: a function, the object that its objects look to, and what each of them gets when it is made. */

import type { Frame, StepBody } from '../frame.ts';
import { Accessor, ACCESSOR, Func, HIDDEN, isConstructor, Obj, PrivateName, WRITABLE, type Property, type Value } from '../values.ts';
import { UNSET } from './variables.ts';

const top = (frame: Frame, below = 0) => frame.stack[frame.stack.length - 1 - below];

function addSecret(frame: Frame, target: Obj, name: PrivateName, property: Property) {
  const secrets = (target.secrets ??= new Map());
  if (secrets.has(name)) frame.machine.fail('TypeError', `Cannot initialize ${name.name} twice on the same object`);
  secrets.set(name, property);
}

export const CLASSES = {
  /** What it extends lies on the stack, or nothing. Leaves the class and the object behind its objects. */
  CLASS(frame, n) {
    const { machine } = frame;
    const parent = frame.pop();
    const isAlone = parent === UNSET;
    if (!isAlone && parent !== null && !isConstructor(parent)) machine.fail('TypeError', `Class extends value ${machine.describe(parent)} is not a constructor or null`);
    const line = isAlone ? machine.realm.object : parent === null ? null : (parent as Obj).get(machine, 'prototype');
    if (line !== null && !(line instanceof Obj)) machine.fail('TypeError', `Class extends value does not have valid prototype property ${String(line)}`);
    const made = machine.close(frame, frame.code.codes[n]);
    made.proto = isAlone || parent === null ? machine.realm.function : (parent as Obj);
    const behind = new Obj(line as Obj | null);
    made.put('prototype', behind, 0);
    behind.put('constructor', made, HIDDEN);
    made.home = behind;
    frame.push(made);
    frame.push(behind);
  },
  PRIVATE: (frame, n) => frame.push(new PrivateName(frame.code.constants[n] as string) as unknown as Value),
  /** Class, object behind, and a function that gives the fields. */
  FIELDS(frame) {
    const fields = frame.pop() as Func;
    fields.home = top(frame) as Obj;
    (top(frame, 1) as Func).fields = fields;
  },
  /** The same for what belongs to the class itself, which gets it at once. */
  OWN_FIELDS(frame) {
    const fields = frame.pop() as Func;
    const made = top(frame, 1) as Func;
    fields.home = made;
    frame.machine.call(fields, made, []);
  },
  /** `n`: 0 for a method, 1 for a getter, 2 for a setter, and 3 more if it belongs to the class itself. */
  SECRET_METHOD(frame, n) {
    const turn = frame.pop() as Func;
    const name = frame.pop() as unknown as PrivateName;
    const made = top(frame, 1) as Func;
    const isOwn = n > 2;
    turn.home = top(frame, isOwn ? 1 : 0) as Obj;
    const others = isOwn ? null : made.secretMethods.find((each) => each.name === name);
    const before = (isOwn ? made.secrets?.get(name) : others?.property)?.value;
    const pair = before instanceof Accessor ? before : null;
    const kind = n % 3;
    const property: Property = kind
      ? { value: new Accessor(kind === 1 ? turn : pair?.get, kind === 2 ? turn : pair?.set), flags: ACCESSOR }
      : { value: turn, flags: 0 };
    if (isOwn && pair) made.secrets!.set(name, property);
    else if (isOwn) addSecret(frame, made, name, property);
    else if (others) others.property = property;
    else made.secretMethods.push({ name, property });
  },
  /** A private field of the object that lies below its name and its value. */
  PUT_SECRET(frame) {
    const value = frame.pop();
    const name = frame.pop() as unknown as PrivateName;
    addSecret(frame, top(frame) as Obj, name, { value, flags: WRITABLE });
  },
} satisfies Record<string, StepBody>;
