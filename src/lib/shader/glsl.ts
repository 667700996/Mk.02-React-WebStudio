/**
 * # GLSL front end
 *
 * Reads a GLSL ES 3.00 vertex shader whose outputs are captured with transform feedback: one
 * `in vec4`, one `out vec4`, any uniforms. Everything here is about declarations; the rest of
 * the language is shared with WGSL.
 */

import { sameType, type, type Func, type Shader, type Type, type Variable } from './ir.ts';
import { createFrontend } from './statements.ts';

const types: Record<string, Type> = {
  float: type('f32'), int: type('i32'), uint: type('u32'), bool: type('bool'),
  vec2: type('f32', 2), vec3: type('f32', 3), vec4: type('f32', 4),
  bvec2: type('bool', 2), bvec3: type('bool', 3), bvec4: type('bool', 4),
};

const typeNamed = (name: string) => (Object.hasOwn(types, name) ? types[name] : undefined);

export function compileGlsl(source: string): Shader {
  const front = createFrontend(source, {
    typeNamed,
    abstractLiterals: false,
    overloads: true,
    // `const float e = …;` or `vec2 p = …;`: a type name that is not being called.
    declaration({ cursor, initialise }) {
      const { start } = cursor.token;
      const constant = cursor.accept('const');
      const declared = typeNamed(cursor.token.text);
      if (!declared) return constant ? cursor.fail('Expected a type') : null;
      cursor.next();
      return initialise(cursor.name(), declared, constant, start);
    },
  });
  const { cursor, define, defineFunction, local } = front;
  const uniforms: Variable[] = [];
  const particle: Variable[] = [];
  const connect = (name: string, declared: Type, space: 'input' | 'output' | 'index') => {
    const variable: Variable = { name, type: declared, space, offset: 0, constant: space !== 'output' };
    particle.push(variable);
    define(name, variable);
  };

  connect('gl_VertexID', type('i32'), 'index');

  const typeName = () => typeNamed(cursor.token.text) ?? cursor.fail(`Expected a type, found ${cursor.token.text}`);
  const takeType = () => {
    const declared = typeName();
    cursor.next();
    return declared;
  };

  while (cursor.token.kind !== 'end') {
    const { start } = cursor.token;

    if (cursor.accept('precision')) {
      // Desktop GPUs compute everything in 32 bits; this compiler has nothing smaller either.
      cursor.next();
      takeType();
      cursor.expect(';');
      continue;
    }
    if (cursor.accept('layout')) {
      while (!cursor.accept(')')) if (cursor.next().kind === 'end') cursor.fail('Expected )');
    }
    if (cursor.accept('uniform')) {
      const declared = takeType();
      if (declared.scalar === 'bool') cursor.fail('A uniform bool is not supported', start);
      const name = cursor.name();
      cursor.expect(';');
      // A block of its own: 16 bytes for each, since GLSL uniforms have no layout to respect.
      const variable: Variable = { name, type: declared, space: 'uniform', offset: uniforms.length * 16, constant: true };
      uniforms.push(variable);
      define(name, variable);
      continue;
    }
    if (cursor.is('in') || cursor.is('out')) {
      const space = cursor.next().text === 'in' ? 'input' : 'output';
      const taken = particle.some((variable) => variable.space === space);
      if (taken || !sameType(takeType(), type('f32', 4))) cursor.fail('One vec4 in and one vec4 out are supported', start);
      connect(cursor.name(), type('f32', 4), space);
      cursor.expect(';');
      continue;
    }

    const returns = cursor.accept('void') ? null : takeType();
    const name = cursor.name();
    const params: Variable[] = [];
    cursor.expect('(');
    if (!cursor.accept(')')) {
      do {
        const declared = takeType();
        params.push(local(cursor.name(), declared, false));
      } while (cursor.accept(','));
      cursor.expect(')');
    }
    defineFunction(name, params, returns, start, name === 'main');
  }

  const functions: Func[] = [...front.functions.values()].flat();
  const entry = front.functions.get('main')?.[0] ?? cursor.fail('No main function');
  return { language: 'glsl', source, functions, entry, interface: particle, uniforms, uniformSize: uniforms.length * 16 };
}
