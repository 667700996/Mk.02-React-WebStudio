/**
 * # WGSL front end
 *
 * Reads one entry point of a WGSL module: a compute shader that updates a storage buffer of `vec4f` in place, or a vertex or fragment
 * shader that draws it. The uniform struct is laid out here by WGSL's own alignment rules, so the byte offsets that `webgpu.ts` writes by
 * hand can be checked against the shader that reads them.
 */

import type { Struct } from './expressions.ts';
import { type, type Shader, type Stage, type Type, type Variable } from './ir.ts';
import { RESERVED_WGSL } from './reserved.ts';
import { createFrontend } from './statements.ts';

const types: Record<string, Type> = {
  f32: type('f32'), i32: type('i32'), u32: type('u32'), bool: type('bool'),
  vec2f: type('f32', 2), vec3f: type('f32', 3), vec4f: type('f32', 4),
  vec2u: type('u32', 2), vec3u: type('u32', 3), vec4u: type('u32', 4), vec2i: type('i32', 2),
  'vec2<bool>': type('bool', 2), 'vec3<bool>': type('bool', 3), 'vec4<bool>': type('bool', 4),
};

const typeNamed = (name: string) => (Object.hasOwn(types, name) ? types[name] : undefined);

/** A `vec3f` aligns like a `vec4f` but is 12 bytes long: the rule that catches everyone once. */
const alignment = ({ size }: Type) => (size === 1 ? 4 : size === 2 ? 8 : 16);

const stages: Record<string, Stage> = { compute: 'update', vertex: 'vertex', fragment: 'fragment' };

type Field = { name: string; type: Type; offset: number; slot?: string };

/** `entryName`: which of the module's entry points is meant; its compute shader when left out. */
export function compileWgsl(source: string, entryName?: string): Shader {
  const front = createFrontend(source, {
    typeNamed,
    abstractLiterals: true,
    overloads: false,
    reserved: RESERVED_WGSL,
    kept: /^(__|_$)/,
    texel: 'textureLoad',
    declaration({ cursor, initialise, giveBack }) {
      const { start } = cursor.token;
      const constant = cursor.is('let');
      if (!cursor.accept('let') && !cursor.accept('var')) return null;
      const name = cursor.name();
      const typed = cursor.accept(':');
      if (typed && given && cursor.accept(given.name)) {
        // `var out: Varyings;`: each field is an output of the entry point from the start.
        cursor.expect(';');
        giveBack(name, spread(name, given.fields, 'output', connected));
        return [];
      }
      return [initialise(name, typed ? takeType() : null, constant, start)];
    },
  });
  const { cursor, define, defineFunction, local } = front;
  const structs = new Map<string, { fields: Field[]; size: number }>();
  let uniforms: Variable[] = [];
  let uniformSize = 0;
  const resources: Variable[] = [];
  let found: Pick<Shader, 'entry' | 'stage' | 'interface' | 'returnSlot'> | null = null;
  /** The inputs and outputs of the entry point being read, and the struct it gives back. */
  let connected: Variable[] = [];
  let given: { name: string; fields: Field[] } | null = null;

  /** A struct becomes one variable for each of its fields, called `name.field`. */
  function spread(name: string, fields: Field[], space: 'input' | 'output' | 'uniform', into: Variable[]): Struct {
    const variables = fields.map((field): Variable => ({ ...field, name: `${name}.${field.name}`, space, constant: space !== 'output' }));
    into.push(...variables);
    return { struct: new Map(fields.map((field, i) => [field.name, variables[i]])) };
  }

  function takeType(): Type {
    const declared = typeNamed(cursor.token.text) ?? cursor.fail(`Expected a type, found ${cursor.token.text}`);
    cursor.next();
    return declared;
  }

  /** Skips `@name(…)` attributes and returns their names and arguments. */
  function attributes() {
    const found = new Map<string, string>();
    while (cursor.accept('@')) {
      const name = cursor.name();
      let argument = '';
      if (cursor.accept('(')) while (!cursor.accept(')')) {
        if (cursor.token.kind === 'end') cursor.fail('Expected )');
        argument += cursor.next().text;
      }
      found.set(name, argument);
    }
    return found;
  }

  /** What a `@location` or `@builtin` joins a value to. */
  const slotOf = (found: Map<string, string>) => found.get('builtin')?.replace('vertex_index', 'vertex') ?? found.get('location');

  function structure() {
    const name = cursor.name();
    const fields: Field[] = [];
    let end = 0;
    cursor.expect('{');
    while (!cursor.accept('}')) {
      const slot = slotOf(attributes());
      const field = cursor.name();
      cursor.expect(':');
      const declared = takeType();
      if (declared.scalar === 'bool') cursor.fail('A bool cannot be shared with the host');
      const align = alignment(declared);
      const offset = Math.ceil(end / align) * align;
      fields.push({ name: field, type: declared, offset, ...(slot && { slot }) });
      end = offset + declared.size * 4;
      if (!cursor.accept(',') && !cursor.is('}')) cursor.fail('Expected , or } after a field');
    }
    const align = Math.max(...fields.map((field) => alignment(field.type)));
    structs.set(name, { fields, size: Math.ceil(end / align) * align });
  }

  while (cursor.token.kind !== 'end') {
    const { start } = cursor.token;
    const attribute = attributes();

    if (cursor.accept('struct')) {
      structure();
      continue;
    }
    if (cursor.accept('var')) {
      if (!cursor.is('<')) {
        const picture: Variable = { name: cursor.name(), type: type('f32', 4), space: 'texture', offset: 0, constant: true };
        for (const text of [':', 'texture_2d', '<', 'f32', '>', ';']) cursor.expect(text);
        resources.push(picture);
        define(picture.name, picture);
        continue;
      }
      cursor.expect('<');
      const space = cursor.name();
      let constant = true;
      if (space === 'storage') {
        cursor.expect(',');
        constant = cursor.accept('read');
        if (!constant) cursor.expect('read_write');
      } else if (space !== 'uniform') cursor.fail(`var<${space}> is not supported`, start);
      cursor.expect('>');
      const name = cursor.name();
      cursor.expect(':');

      if (space === 'uniform') {
        if (uniforms.length) cursor.fail('One uniform is supported', start);
        const plain = typeNamed(cursor.token.text);
        const struct = plain ? undefined : structs.get(cursor.token.text);
        if (!plain && !struct) return cursor.fail(`Expected a type or a struct declared above, found ${cursor.token.text}`);
        cursor.next();
        uniforms = [];
        if (struct) {
          define(name, spread(name, struct.fields, 'uniform', uniforms));
          uniformSize = struct.size;
        } else {
          uniforms.push({ name, type: plain!, space: 'uniform', offset: 0, constant: true });
          define(name, uniforms[0]);
          uniformSize = plain!.size * 4;
        }
      } else {
        for (const text of ['array', '<']) cursor.expect(text);
        const element = takeType();
        if (element.size !== 4 || element.scalar === 'i32') cursor.fail('Only array<vec4f> and array<vec4u> are supported', start);
        cursor.expect('>');
        const buffer: Variable = { name, type: element, space: 'storage', offset: 0, constant };
        resources.push(buffer);
        define(name, buffer);
      }
      cursor.expect(';');
      continue;
    }

    cursor.expect('fn');
    const name = cursor.name();
    const stage = Object.keys(stages).find((key) => attribute.has(key));
    const params: Variable[] = [];
    const names: Array<[string, Variable | Struct]> = [];
    connected = [];
    cursor.expect('(');
    while (!cursor.accept(')')) {
      const slot = slotOf(attributes());
      const param = cursor.name();
      cursor.expect(':');
      const struct = structs.get(cursor.token.text);
      if (struct && stage) {
        cursor.next();
        names.push([param, spread(param, struct.fields, 'input', connected)]);
      } else {
        const variable = local(param, takeType(), true);
        // One invocation for each particle: its number in a compute shader, its instance when drawn.
        const own = slot === 'global_invocation_id' || slot === 'instance_index';
        if (slot && !own && slot !== 'vertex' && slot !== 'position' && !/^\d+$/.test(slot)) cursor.fail(`@builtin(${slot}) is not supported`, start);
        const joined: Variable = own ? { ...variable, space: 'index' } : slot ? { ...variable, space: 'input', slot } : variable;
        (slot ? connected : params).push(joined);
        names.push([param, joined]);
      }
      if (!cursor.accept(',') && !cursor.is(')')) cursor.fail('Expected , or ) after a parameter');
    }
    let returns: Type | null = null;
    let returnSlot: string | null = null;
    given = null;
    if (cursor.accept('->')) {
      returnSlot = slotOf(attributes()) ?? null;
      const struct = structs.get(cursor.token.text);
      if (struct && stage) given = { name: cursor.next().text, fields: struct.fields };
      else returns = takeType();
    }
    if (stage === 'fragment' && (given || returnSlot !== '0')) cursor.fail('A fragment shader gives back one colour here', start);
    const func = defineFunction(name, params, returns, start, !!stage, names);
    if (given && func.body[func.body.length - 1]?.op !== 'return') cursor.fail(`${name} must end by returning a value`, start);
    if (stage && (entryName ? name === entryName : stage === 'compute')) {
      found = { entry: func, stage: stages[stage], interface: connected, returnSlot: stage === 'fragment' ? 'target' : returnSlot };
    }
  }

  const functions = [...front.functions.values()].flat();
  if (!found) return cursor.fail(entryName ? `No entry point called ${entryName}` : 'No @compute function');
  // TypeScript cannot see that the loop above assigns it.
  const entry = found as Pick<Shader, 'entry' | 'stage' | 'interface' | 'returnSlot'>;
  return { language: 'wgsl', source, functions, ...entry, uniforms, resources, uniformSize };
}
