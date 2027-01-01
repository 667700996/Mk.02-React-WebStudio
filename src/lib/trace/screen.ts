/**
 * # A program for every pixel
 *
 * What the pictures under the particles have in common: one triangle that covers the canvas, and a fragment shader written by the
 * compiler, which runs once for each pixel of it.
 */

const TRIANGLE = `#version 300 es
void main() { gl_Position = vec4(float((gl_VertexID << 1) & 2) * 2.0 - 1.0, float(gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }
`;

export const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Links a fragment shader to the triangle, or to a vertex shader whose output is `captured` instead of drawn. Throws with the driver's
 * own words if it will not.
 */
export async function link(gl: WebGL2RenderingContext, fragment: string, vertex = TRIANGLE, captured?: string): Promise<WebGLProgram> {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const program = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  if (captured) gl.transformFeedbackVaryings(program, [captured], gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(program);
  // Let the driver work on its own time, where it can say when it is done.
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await pause(8);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getAttachedShaders(program)?.map((shader) => gl.getShaderInfoLog(shader)).join('\n');
    gl.deleteProgram(program);
    throw new Error(`The shader did not compile: ${log}`);
  }
  return program;
}

/** A processor that plays the GPU can take minutes over a long program, and freezes everything drawn meanwhile. */
export class TooSlow extends Error {}
export const PRETENDERS = /swiftshader|llvmpipe|basic render/i;
export function pretends(gl: WebGL2RenderingContext): boolean {
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  return PRETENDERS.test(String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
}

/** Places of a program's uniforms, looked up once each. */
export function uniformsOf(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const places = new Map<string, WebGLUniformLocation | null>();
  return (name: string) => places.get(name) ?? places.set(name, gl.getUniformLocation(program, name)).get(name)!;
}
