/**
 * # GLSL front end
 *
 * Reads a GLSL ES 3.00 shader of one of three kinds: a vertex shader whose one output is captured
 * with transform feedback, a vertex shader that places points, or a fragment shader. Everything
 * here is about declarations; the rest of the language is shared with WGSL.
 */

import { type, type Func, type Shader, type Stage, type Type, type Variable } from './ir.ts';
import { RESERVED_GLSL } from './reserved.ts';
import { createFrontend } from './statements.ts';

const types: Record<string, Type> = {
  float: type('f32'), int: type('i32'), uint: type('u32'), bool: type('bool'),
  vec2: type('f32', 2), vec3: type('f32', 3), vec4: type('f32', 4),
  uvec2: type('u32', 2), uvec3: type('u32', 3), uvec4: type('u32', 4),
  bvec2: type('bool', 2), bvec3: type('bool', 3), bvec4: type('bool', 4),
};

const typeNamed = (name: string) => (Object.hasOwn(types, name) ? types[name] : undefined);

export function compileGlsl(source: string, stage: Stage = 'update'): Shader {
  const front = createFrontend(source, {
    typeNamed,
    abstractLiterals: false,
    overloads: true,
    reserved: RESERVED_GLSL,
    kept: /^(gl_|_?webgl_)|__/,
    texel: 'texture',
    // `const float e = …;` or `vec2 p = …;`: a type name that is not being called.
    declaration({ cursor, initialise }) {
      const { start } = cursor.token;
      const constant = cursor.accept('const');
      const declared = typeNamed(cursor.token.text);
      if (!declared) return constant ? cursor.fail('Expected a type') : null;
      cursor.next();
      return [initialise(cursor.name(), declared, constant, start)];
    },
  });
  const { cursor, define, defineFunction, local } = front;
  const uniforms: Variable[] = [];
  const resources: Variable[] = [];
  const connected: Variable[] = [];
  const connect = (name: string, declared: Type, space: 'input' | 'output' | 'index', slot?: string) => {
    const variable: Variable = { name, type: declared, space, offset: 0, constant: space !== 'output', slot };
    connected.push(variable);
    define(name, variable);
  };

  if (stage !== 'fragment') connect('gl_VertexID', type('i32'), 'index');
  if (stage === 'vertex') {
    connect('gl_Position', type('f32', 4), 'output', 'position');
    connect('gl_PointSize', type('f32'), 'output', 'size');
  }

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
      if (cursor.accept('sampler2D')) {
        const picture: Variable = { name: cursor.name(), type: type('f32', 4), space: 'texture', offset: 0, constant: true };
        if (resources.length) cursor.fail('One texture is supported', start);
        resources.push(picture);
        define(picture.name, picture);
        cursor.expect(';');
        continue;
      }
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
    if (cursor.is('in') || cursor.is('out') || cursor.is('flat')) {
      cursor.accept('flat');
      const space = cursor.next().text === 'in' ? 'input' : 'output';
      const declared = takeType();
      // Between the two drawing stages values go by name. Everywhere else it is one vec4: a particle or a colour.
      const varying = stage === (space === 'input' ? 'fragment' : 'vertex');
      const taken = connected.some((variable) => variable.space === space);
      if (varying ? declared.scalar !== 'f32' : taken || declared.size !== 4 || (stage === 'update' ? declared.scalar === 'bool' : declared.scalar !== 'f32')) {
        cursor.fail(varying ? 'Only floats are handed on' : 'One vec4 in and one vec4 out are supported', start);
      }
      const name = cursor.name();
      connect(name, declared, space, varying ? name : space === 'output' && stage === 'fragment' ? 'target' : undefined);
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
  return { language: 'glsl', stage, source, functions, entry, interface: connected, returnSlot: null, uniforms, resources, uniformSize: uniforms.length * 16 };
}
