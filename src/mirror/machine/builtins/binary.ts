/**
 * # Programs that are bytes
 *
 * A program may write another one as WebAssembly and start it, as the shaders of this site do. Those bytes are numbers and nothing else, so
 * they are handed to the machine below, which checks them before it runs a single one. What goes in and out of them is numbers as well, and
 * a memory, which both sides see as the same bytes.
 */

import { toNumber } from '../convert.ts';
import { promised } from '../jobs.ts';
import type { Machine } from '../frame.ts';
import { ACCESSOR, CONFIGURABLE, ENUMERABLE, HIDDEN, isCallable, Obj, type Value } from '../values.ts';
import { Row, Store } from './memory.ts';

export function addBinary(machine: Machine) {
  if (typeof WebAssembly === 'undefined') return;
  const { realm } = machine;
  const space = machine.object();
  machine.globals.put('WebAssembly', space, HIDDEN);

  const bytesOf = (value: Value): BufferSource =>
    (value instanceof Row ? (value.items as unknown as Uint8Array<ArrayBuffer>) : value instanceof Store ? value.bytes : machine.fail('TypeError', 'WebAssembly.Module(): Argument 0 must be a buffer source'));

  /** The functions that the program gives to the bytes. They are called with numbers and answer with one. */
  function given(imports: Value): WebAssembly.Imports {
    const found: Record<string, Record<string, (...args: number[]) => number>> = {};
    if (!(imports instanceof Obj)) return found;
    for (const from of imports.keys()) {
      const those = imports.get(machine, from);
      if (!(those instanceof Obj)) continue;
      const functions: (typeof found)[string] = (found[String(from)] = {});
      for (const name of those.keys()) {
        const one = those.get(machine, name);
        if (isCallable(one)) functions[String(name)] = (...args) => toNumber(machine, machine.call(one, undefined, args));
      }
    }
    return found;
  }

  function memory(own: WebAssembly.Memory): Obj {
    const made = new Obj(realm.object, 'Memory');
    let store: Store | null = null;
    // When it grows it gets new bytes, and whoever asks again has to see those.
    const buffer = () => (store?.bytes === own.buffer ? store : (store = new Store(realm.ArrayBuffer, 'ArrayBuffer', own.buffer as ArrayBuffer)));
    made.put('buffer', machine.accessor(machine.native('get buffer', 0, buffer)), CONFIGURABLE | ACCESSOR);
    machine.equip(made, { grow: [1, (_, __, [pages]) => machine.borrow(() => own.grow(toNumber(machine, pages)))] });
    return made;
  }

  /** What the bytes hand out, under its names. */
  function handed(instance: WebAssembly.Instance): Obj {
    const exports = new Obj(null);
    for (const [name, one] of Object.entries(instance.exports)) {
      const value = one instanceof WebAssembly.Memory ? memory(one)
        : typeof one === 'function' ? machine.native(name, one.length, (_, __, args) => machine.borrow(() => one(...args.map((each) => toNumber(machine, each))) as Value))
          : undefined;
      if (value) exports.put(name, value, ENUMERABLE);
    }
    return exports;
  }

  const lines = { Module: machine.object(), Instance: machine.object() };
  const moduleOf = (bytes: Value): Obj => {
    const made = new Obj(lines.Module, 'Module');
    made.inner = machine.borrow(() => new WebAssembly.Module(bytesOf(bytes)));
    return made;
  };
  const instanceOf = (module: Value, imports: Value): Obj => {
    const own = module instanceof Obj && module.inner instanceof WebAssembly.Module ? module.inner : machine.fail('TypeError', 'WebAssembly.Instance(): Argument 0 must be a WebAssembly.Module');
    const made = new Obj(lines.Instance, 'Instance');
    const functions = given(imports);
    made.put('exports', handed(machine.borrow(() => new WebAssembly.Instance(own, functions))), ENUMERABLE);
    return made;
  };
  for (const [name, make] of [['Module', moduleOf], ['Instance', instanceOf]] as const) {
    const maker = machine.native(name, 1, (_, __, [first, second], target) => (target ? make(first, second) : machine.fail('TypeError', `WebAssembly.${name} must be invoked with 'new'`)), true);
    maker.put('prototype', lines[name], 0);
    lines[name].put('constructor', maker, HIDDEN);
    space.put(name, maker, HIDDEN);
  }
  machine.equip(space, {
    instantiate: [1, (_, __, [bytes, imports]) => {
      const made = moduleOf(bytes);
      const both = machine.object();
      both.put('module', made);
      both.put('instance', instanceOf(made, imports));
      return promised(machine, both);
    }],
  });
}
