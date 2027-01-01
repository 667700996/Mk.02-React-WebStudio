/** A program on the GPU, with the places of everything that can be set in it. */
export type Program = { handle: WebGLProgram; at: Readonly<Record<string, WebGLUniformLocation>> };

/** Compiles and links. On a context that is lost the program is of no use, and the one that comes back will make another. */
export function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const handle = gl.createProgram();
  const stages = [vertex, fragment].map((source, i) => {
    const stage = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
    gl.shaderSource(stage, source);
    gl.compileShader(stage);
    gl.attachShader(handle, stage);
    return stage;
  });
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
    const said = [...stages.map((stage) => gl.getShaderInfoLog(stage)), gl.getProgramInfoLog(handle)];
    throw new Error(`A shader of the stage does not compile: ${said.join(' ')}`);
  }
  for (const stage of stages) gl.deleteShader(stage);
  const at: Record<string, WebGLUniformLocation> = {};
  for (let i = (gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number | null) ?? 0; i-- > 0;) {
    const { name } = gl.getActiveUniform(handle, i)!;
    at[name] = gl.getUniformLocation(handle, name)!;
  }
  return { handle, at };
}
