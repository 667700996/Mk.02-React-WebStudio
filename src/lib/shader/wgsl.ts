/**
 * # WGSL front end
 *
 * Reads a WGSL compute shader that updates one storage buffer of `vec4f` in place. The uniform
 * struct is laid out here by WGSL's own alignment rules, so the byte offsets that `webgpu.ts`
 * writes by hand can be checked against the shader that reads them.
 */

import type { Struct } from './expressions.ts';
import { sameType, type, type Func, type Shader, type Type, type Variable } from './ir.ts';
import { createFrontend } from './statements.ts';

const types: Record<string, Type> = {
  f32: type('f32'), i32: type('i32'), u32: type('u32'), bool: type('bool'),
  vec2f: type('f32', 2), vec3f: type('f32', 3), vec4f: type('f32', 4),
  vec2u: type('u32', 2), vec3u: type('u32', 3), vec4u: type('u32', 4),
};

const typeNamed = (name: string) => (Object.hasOwn(types, name) ? types[name] : undefined);

/** A `vec3f` aligns like a `vec4f` but is 12 bytes long: the rule that catches everyone once. */
const alignment = ({ size }: Type) => (size === 1 ? 4 : size === 2 ? 8 : 16);

export function compileWgsl(source: string): Shader {
  const front = createFrontend(source, {
    typeNamed,
    abstractLiterals: true,
    overloads: false,
    declaration({ cursor, initialise }) {
      const { start } = cursor.token;
      const constant = cursor.is('let');
      if (!cursor.accept('let') && !cursor.accept('var')) return null;
      const name = cursor.name();
      return initialise(name, cursor.accept(':') ? takeType() : null, constant, start);
    },
  });
  const { cursor, define, defineFunction, local } = front;
  const structs = new Map<string, { fields: Array<{ name: string; type: Type; offset: number }>; size: number }>();
  let uniforms: Variable[] = [];
  let uniformSize = 0;
  let entry: Func | null = null;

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

  function structure() {
    const name = cursor.name();
    const fields: Array<{ name: string; type: Type; offset: number }> = [];
    let end = 0;
    cursor.expect('{');
    while (!cursor.accept('}')) {
      const field = cursor.name();
      cursor.expect(':');
      const declared = takeType();
      if (declared.scalar === 'bool') cursor.fail('A bool cannot be shared with the host');
      const align = alignment(declared);
      const offset = Math.ceil(end / align) * align;
      fields.push({ name: field, type: declared, offset });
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
      cursor.expect('<');
      const space = cursor.name();
      if (space === 'storage') {
        cursor.expect(',');
        cursor.expect('read_write');
      } else if (space !== 'uniform') cursor.fail(`var<${space}> is not supported`, start);
      cursor.expect('>');
      const name = cursor.name();
      cursor.expect(':');

      if (space === 'uniform') {
        const struct = structs.get(cursor.name());
        if (!struct || uniforms.length) return cursor.fail('One uniform struct, declared above, is supported', start);
        const { fields } = struct;
        uniformSize = struct.size;
        uniforms = fields.map((field) => ({ ...field, name: `${name}.${field.name}`, space: 'uniform', constant: true }));
        define(name, { struct: new Map(fields.map((field, i) => [field.name, uniforms[i]])) } satisfies Struct);
      } else {
        for (const text of ['array', '<']) cursor.expect(text);
        if (!sameType(takeType(), type('f32', 4))) cursor.fail('Only array<vec4f> is supported', start);
        cursor.expect('>');
        define(name, { name, type: type('f32', 4), space: 'storage', offset: 0, constant: false });
      }
      cursor.expect(';');
      continue;
    }

    cursor.expect('fn');
    const name = cursor.name();
    const params: Variable[] = [];
    cursor.expect('(');
    while (!cursor.accept(')')) {
      const role = attributes().get('builtin');
      const param = cursor.name();
      cursor.expect(':');
      const variable = local(param, takeType(), true);
      if (role && role !== 'global_invocation_id') cursor.fail(`@builtin(${role}) is not supported`, start);
      params.push(role ? { ...variable, space: 'index' } : variable);
      if (!cursor.accept(',') && !cursor.is(')')) cursor.fail('Expected , or ) after a parameter');
    }
    const returns = cursor.accept('->') ? takeType() : null;
    const func = defineFunction(name, params, returns, start, attribute.has('compute'));
    if (attribute.has('compute')) entry = func;
  }

  const functions = [...front.functions.values()].flat();
  if (!entry) return cursor.fail('No @compute function');
  return { language: 'wgsl', source, functions, entry, interface: entry.params, uniforms, uniformSize };
}
