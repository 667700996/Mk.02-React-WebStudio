/**
 * Objects and their properties.
 *
 * To read `point.x` means to look for a name in a shape, and if it is not there, in that of the object behind. Nearly always the next
 * object that comes to the same place in the program has the same shape as the last, so each of these places keeps in mind what it found.
 */

import { nameOf, toKey } from '../convert.ts';
import type { Frame, Site, StepBody } from '../frame.ts';
import { Accessor, ACCESSOR, CONFIGURABLE, ENUMERABLE, HIDDEN, HOLE, List, Obj, OPEN, PrivateName, WRITABLE, type Key, type Value } from '../values.ts';

/** How a name stands behind an object in a message. */
const reading = (key: Key) => `(reading '${String(key)}')`;

function missing(frame: Frame, value: Value, what: string): never {
  return frame.machine.fail('TypeError', `Cannot ${what.startsWith('(s') ? 'set' : 'read'} properties of ${String(value)} ${what}`);
}

function look(frame: Frame, value: Value, site: Site): Value {
  if (value instanceof Obj) {
    const { shape, holder } = site;
    if (value.shape === shape) {
      if (!holder) return value.values[site.place] as Value;
      if (value.proto === holder && holder.shape === site.holderShape) return holder.values[site.place] as Value;
    }
    return learn(frame, value, site);
  }
  return simply(frame, value, site.key);
}

/** Looks for the property the long way, and keeps in mind where it was if the next can find it there as well. */
function learn(frame: Frame, value: Obj, site: Site): Value {
  const { key } = site;
  if (!value.isStrange && !value.shape.isOwn) {
    const place = value.shape.find(key);
    const holder = place < 0 ? value.proto : value;
    const at = place < 0 && holder && !holder.isStrange ? holder.shape.find(key) : place;
    // A shape that belongs to one object may change without becoming another, so nothing can be said about it.
    if (holder && at >= 0 && (holder === value || !holder.shape.isOwn) && !(holder.shape.flags[at] & ACCESSOR)) {
      site.shape = value.shape;
      site.place = at;
      site.holder = holder === value ? null : holder;
      site.holderShape = holder.shape;
    }
  }
  return value.get(frame.machine, key);
}

/** A simple value has no properties. It borrows those of its kind. */
function simply(frame: Frame, value: Value, key: Key): Value {
  if (typeof value === 'string') {
    if (key === 'length') return value.length;
    if (typeof key === 'number') return value[key];
  }
  if (value === undefined || value === null) missing(frame, value, reading(key));
  return frame.machine.kindOf(value).get(frame.machine, key, value);
}

function read(frame: Frame, value: Value, name: Value): Value {
  if (value instanceof List && typeof name === 'number') {
    const found = value.items[name];
    if (found !== undefined && found !== HOLE) return found;
  }
  // An object may have something to say about how it is turned into a name, but only if there is anything to ask.
  if (value === undefined || value === null) missing(frame, value, reading(toKey(frame.machine, name)));
  const key = toKey(frame.machine, name);
  return value instanceof Obj ? value.get(frame.machine, key) : simply(frame, value, key);
}

function write(frame: Frame, target: Value, key: Key, value: Value) {
  const { machine } = frame;
  if (target === undefined || target === null) missing(frame, target, `(setting '${String(key)}')`);
  const isWritten = target instanceof Obj ? target.set(machine, key, value) : machine.kindOf(target).set(machine, key, value, target);
  if (!isWritten) refused(frame, target, key);
}

function refused(frame: Frame, target: Value, key: Key): never {
  const { machine } = frame;
  if (target instanceof Obj && target.follow !== Obj.prototype.follow) return machine.fail('TypeError', `'set' on proxy: trap returned falsish for property '${String(key)}'`);
  const now = target instanceof Obj ? target.own(key) : null;
  const on = `'${String(key)}' of object '${nameOf(target)}'`;
  if (!(target instanceof Obj)) return machine.fail('TypeError', `Cannot create property '${String(key)}' on ${typeof target} '${String(target)}'`);
  if (now && !(now.flags & ACCESSOR)) return machine.fail('TypeError', `Cannot assign to read only property ${on}`);
  if (!target.isOpen && !now) return machine.fail('TypeError', `Cannot add property ${String(key)}, object is not extensible`);
  return machine.fail('TypeError', `Cannot set property ${String(key)} of ${nameOf(target)} which has only a getter`);
}

function remove(frame: Frame, target: Value, key: Key) {
  const { machine } = frame;
  if (target === undefined || target === null) machine.fail('TypeError', 'Cannot convert undefined or null to object');
  const isKept = target instanceof Obj ? !target.delete(key) : typeof target === 'string' && (key === 'length' || (typeof key === 'number' && key < target.length));
  if (isKept) machine.fail('TypeError', `Cannot delete property '${String(key)}' of ${nameOf(target)}`);
  frame.push(true);
}

function secret(frame: Frame, target: Value, name: PrivateName, doing: string) {
  const found = target instanceof Obj ? target.secrets?.get(name) : undefined;
  if (!found) return frame.machine.fail('TypeError', `Cannot ${doing} private member ${name.name} ${doing === 'read' ? 'from' : 'to'} an object whose class did not declare it`);
  return found;
}

const home = (frame: Frame): Obj | null => (frame.context.callee.home as Obj).proto;
/** The object in which a method is being put together lies under its key and its function. */
function accessor(frame: Frame, flags: number, isGetter: boolean) {
  const turn = frame.pop() as Obj;
  const key = toKey(frame.machine, frame.pop());
  const target = frame.stack[frame.stack.length - 1] as Obj;
  const before = target.own(key)?.value;
  const other = before instanceof Accessor ? before : undefined;
  target.put(key, new Accessor(isGetter ? turn : other?.get, isGetter ? other?.set : turn), flags | CONFIGURABLE | ACCESSOR);
}

export const PROPERTIES = {
  GET(frame, n) {
    const { stack } = frame;
    stack[stack.length - 1] = look(frame, stack[stack.length - 1], frame.code.sites[n]);
  },
  /** Leaves the object where it is, as the one that the method will be called on. */
  GET_METHOD: (frame, n) => frame.push(look(frame, frame.stack[frame.stack.length - 1], frame.code.sites[n])),
  GET_AT(frame) {
    const name = frame.pop();
    frame.push(read(frame, frame.pop(), name));
  },
  GET_METHOD_AT(frame) {
    const name = frame.pop();
    frame.push(read(frame, frame.stack[frame.stack.length - 1], name));
  },
  SET(frame, n) {
    const value = frame.pop();
    const target = frame.pop();
    const site = frame.code.sites[n];
    if (target instanceof Obj && target.shape === site.shape && !site.holder) target.values[site.place] = value;
    else {
      write(frame, target, site.key, value);
      if (target instanceof Obj && !target.isStrange && !target.shape.isOwn) {
        const place = target.shape.find(site.key);
        if (place >= 0 && (target.shape.flags[place] & (WRITABLE | ACCESSOR)) === WRITABLE) {
          site.shape = target.shape;
          site.place = place;
        }
      }
    }
    frame.push(value);
  },
  SET_AT(frame) {
    const value = frame.pop();
    const name = frame.pop();
    const target = frame.pop();
    if (target instanceof List && typeof name === 'number' && target.items[name] !== undefined && target.items[name] !== HOLE) target.items[name] = value;
    else write(frame, target, toKey(frame.machine, name), value);
    frame.push(value);
  },
  DELETE: (frame, n) => remove(frame, frame.pop(), frame.code.sites[n].key),
  DELETE_AT(frame) {
    const name = frame.pop();
    remove(frame, frame.pop(), toKey(frame.machine, name));
  },

  GET_SECRET(frame) {
    const name = frame.pop() as unknown as PrivateName;
    const target = frame.pop();
    const { value } = secret(frame, target, name, 'read');
    if (!(value instanceof Accessor)) return frame.push(value);
    if (!value.get) frame.machine.fail('TypeError', `'${name.name}' was defined without a getter`);
    frame.push(frame.machine.call(value.get, target, []));
  },
  SET_SECRET(frame) {
    const value = frame.pop();
    const name = frame.pop() as unknown as PrivateName;
    const target = frame.pop();
    const found = secret(frame, target, name, 'write');
    if (found.value instanceof Accessor) {
      if (!found.value.set) frame.machine.fail('TypeError', `'${name.name}' was defined without a setter`);
      frame.machine.call(found.value.set, target, [value]);
    } else if (!(found.flags & WRITABLE)) frame.machine.fail('TypeError', `Private method '${name.name}' is not writable`);
    else found.value = value;
    frame.push(value);
  },
  GET_SUPER(frame) {
    const key = toKey(frame.machine, frame.pop());
    frame.push(home(frame)?.get(frame.machine, key, frame.context.self));
  },
  SET_SUPER(frame) {
    const value = frame.pop();
    const key = toKey(frame.machine, frame.pop());
    const holder = home(frame);
    if (holder && !holder.set(frame.machine, key, value, frame.context.self)) refused(frame, frame.context.self, key);
    frame.push(value);
  },

  /** Nothing can be taken out of undefined, not even nothing. */
  IS_THERE(frame) {
    const value = frame.pop();
    if (value === undefined || value === null) frame.machine.fail('TypeError', `Cannot destructure '${String(value)}' as it is ${String(value)}.`);
  },

  OBJECT: (frame) => frame.push(frame.machine.object()),
  PUT(frame, n) {
    const value = frame.pop();
    (frame.stack[frame.stack.length - 1] as Obj).put(frame.code.sites[n].key, value);
  },
  PUT_AT(frame) {
    const value = frame.pop();
    const key = toKey(frame.machine, frame.pop());
    (frame.stack[frame.stack.length - 1] as Obj).put(key, value);
  },
  /** `n`: 1 if it shows when somebody goes through the names, as in an object that is written out. */
  PUT_GETTER: (frame, n) => accessor(frame, n ? ENUMERABLE : 0, true),
  PUT_SETTER: (frame, n) => accessor(frame, n ? ENUMERABLE : 0, false),
  PUT_METHOD(frame) {
    const value = frame.pop();
    const key = toKey(frame.machine, frame.pop());
    (frame.stack[frame.stack.length - 1] as Obj).put(key, value, HIDDEN);
  },
  /** What `__proto__:` does in an object that is written out. */
  SET_LINE(frame) {
    const value = frame.pop();
    if (value === null || value instanceof Obj) (frame.stack[frame.stack.length - 1] as Obj).proto = value;
  },
  SPREAD_INTO(frame) {
    const source = frame.pop();
    frame.machine.copyInto(frame.stack[frame.stack.length - 1] as Obj, source, []);
  },
  /** Everything of an object except the `n` names that lie above it. */
  OMIT(frame, n) {
    const { machine } = frame;
    const names = frame.take(n).map((name) => toKey(machine, name));
    const rest = machine.object();
    machine.copyInto(rest, frame.pop(), names);
    frame.push(rest);
  },

  LIST: (frame, n) => frame.push(frame.machine.list(frame.take(n))),
  APPEND(frame) {
    const value = frame.pop();
    (frame.stack[frame.stack.length - 1] as List).items.push(value);
  },
  APPEND_HOLE: (frame) => void (frame.stack[frame.stack.length - 1] as List).items.push(HOLE),
  APPEND_ALL(frame) {
    const source = frame.pop();
    const { items } = frame.stack[frame.stack.length - 1] as List;
    frame.machine.each(source, (value) => void items.push(value));
  },
  /** The text and the flags are two constants, one behind the other. */
  PATTERN: (frame, n) => frame.push(frame.machine.pattern(frame.code.constants[n] as string, frame.code.constants[n + 1] as string)),
  /** A function that was written without a name takes that of the property. `n`: 1 for a getter, 2 for a setter. */
  NAME_AFTER(frame, n) {
    const turn = frame.stack[frame.stack.length - 1] as Obj;
    const key = toKey(frame.machine, frame.stack[frame.stack.length - 2]);
    const name = typeof key === 'symbol' ? (key.description ? `[${key.description}]` : '') : String(key);
    turn.put('name', ['', 'get ', 'set '][n] + name, CONFIGURABLE);
  },
} satisfies Record<string, StepBody>;

/** The texts of a tagged template: one list, always the same, that nobody can change. */
export function templateOf(frame: Frame, cooked: Value[], raw: Value[]): List {
  const fix = (list: List) => {
    list.items.forEach((value, i) => list.define(i, { value, flags: ENUMERABLE, has: OPEN }));
    list.isOpen = list.isLoose = false;
    return list;
  };
  const list = frame.machine.list(cooked);
  list.put('raw', fix(frame.machine.list(raw)), 0);
  return fix(list);
}
