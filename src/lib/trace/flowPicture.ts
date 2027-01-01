/**
 * A flow as a shader of its own, for the page that debugs any. `glsl` is what moves the particles: the noise, the potential and the curl
 * are taken from it word for word.
 */
export function asPicture(glsl: string): string {
  return `// The flow of the field, seen from above. Its height is the potential, and the
// particles run along the orange line and all the lines beside it that are not drawn.
uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform float u_time;
out vec4 colour;

${glsl.slice(glsl.indexOf('vec3 mod289('), glsl.lastIndexOf('void main()')).trim()}

void main() {
  vec2 p = (2.0 * gl_FragCoord.xy - u_resolution) / u_resolution.y;
  vec2 pointer = (2.0 * u_pointer - u_resolution) / u_resolution.y;
  float height = potential(p, u_time);
  vec2 velocity = curl(p, u_time);

  // How far it is to the contour through the pointer: the difference in height over the slope.
  float away = abs(height - potential(pointer, u_time)) / max(length(velocity), 0.001);
  float line = 1.0 - smoothstep(0.004, 0.010, away);

  vec3 ground = vec3(0.06 + 0.32 * clamp(0.5 + 0.5 * height, 0.0, 1.0));
  colour = vec4(mix(ground, vec3(1.0, 0.31, 0.0), line), 1.0);
}
`;
}
