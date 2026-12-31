/**
 * # Field shaders
 *
 * Small GLSL ES 3.00 programs. On a GPU, particle state lives in its buffers and is advanced by
 * a vertex shader whose outputs are captured with transform feedback, then fed straight back in
 * as the next frame's input. Without one the same programs run as WebAssembly (`software.ts`).
 *
 * Each particle is one `vec4`: position (xy, in unit space), age (z, 0 → 1), seed (w).
 */

/**
 * Integer hashing (PCG) — fast, branch-free, and free of the precision artefacts that the
 * classic `fract(sin(x) * 43758.5453)` trick shows on mobile GPUs.
 */
const hash = /* glsl */ `
uint pcg(uint v) {
  uint state = v * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

vec2 random2(uint seed) {
  uint a = pcg(seed);
  uint b = pcg(a);
  return vec2(float(a), float(b)) / 4294967295.0;
}
`;

/**
 * 3D simplex noise. After Stefan Gustavson & Ashima Arts (MIT), condensed.
 * The third dimension is time, so the field evolves without ever repeating.
 */
const simplex = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0)) +
    i.y + vec4(0.0, i1.y, i2.y, 1.0)) +
    i.x + vec4(0.0, i1.x, i2.x, 1.0));

  vec3 ns = 0.142857142857 * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;

  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

/**
 * Advances every particle by one step. Velocity is the curl of a scalar potential ψ:
 *
 *     v = ∇ × ψ = (∂ψ/∂y, −∂ψ/∂x)
 *
 * A curl has zero divergence, so the flow neither bunches nor thins: particles stream in
 * filaments and the density stays even — the visual signature of an incompressible fluid,
 * for the cost of four noise lookups.
 */
export const updateVertex = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec4 a_state;

uniform float u_time;
uniform float u_dt;
uniform float u_aspect;
uniform vec3 u_pointer;      // xy in unit space, z = strength 0 → 1
uniform vec2 u_pointerVelocity;
uniform uint u_frame;

out vec4 v_state;

${hash}
${simplex}

float potential(vec2 p, float t) {
  return snoise(vec3(p * 0.62, t * 0.05)) + 0.28 * snoise(vec3(p * 1.7 + 17.0, t * 0.09));
}

vec2 curl(vec2 p, float t) {
  const float e = 0.0035;
  float dy = potential(p + vec2(0.0, e), t) - potential(p - vec2(0.0, e), t);
  float dx = potential(p + vec2(e, 0.0), t) - potential(p - vec2(e, 0.0), t);
  return vec2(dy, -dx) / (2.0 * e);
}

void main() {
  vec2 unit = a_state.xy;
  float age = a_state.z;
  float seed = a_state.w;

  // Simulate in an aspect-correct space, so the flow is round on any canvas shape.
  vec2 scale = vec2(u_aspect, 1.0);
  vec2 p = (unit - 0.5) * scale * 2.0;

  vec2 velocity = curl(p, u_time) * 0.06;

  // The pointer is a vortex with a soft core, plus a wake in the direction it travels.
  vec2 pointer = (u_pointer.xy - 0.5) * scale * 2.0;
  vec2 d = p - pointer;
  float falloff = exp(-dot(d, d) / 0.045) * u_pointer.z;
  velocity += vec2(-d.y, d.x) * falloff * 2.4 + d * falloff * 0.6 + u_pointerVelocity * falloff * 0.35;

  p += velocity * u_dt;
  unit = p / (scale * 2.0) + 0.5;

  float lifespan = mix(5.0, 11.0, fract(seed * 7.31));
  age += u_dt / lifespan;

  bool outside = any(lessThan(unit, vec2(-0.02))) || any(greaterThan(unit, vec2(1.02)));
  if (age >= 1.0 || outside) {
    // Reborn somewhere new: hash the particle's identity with the frame, so no two rebirths repeat.
    unit = random2(uint(gl_VertexID) * 9781u + u_frame * 6271u);
    age = 0.0;
  }

  v_state = vec4(unit, age, seed);
}
`;

/** Transform feedback still needs a fragment stage, even with rasterisation discarded. */
export const updateFragment = /* glsl */ `#version 300 es
precision lowp float;
out vec4 color;
void main() { color = vec4(0.0); }
`;

/** Draws particles as single-pixel points; trails come from the persistence pass below. */
export const pointsVertex = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec4 a_state;

uniform float u_pointSize;
uniform float u_accentRatio;

out float v_alpha;
out float v_accent;

void main() {
  float age = a_state.z;
  // Fade in at birth and out at death, so particles never pop.
  v_alpha = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.78, 1.0, age));
  v_accent = step(a_state.w, u_accentRatio);
  gl_Position = vec4(a_state.xy * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = u_pointSize * (1.0 + v_accent * 0.6);
}
`;

export const pointsFragment = /* glsl */ `#version 300 es
precision mediump float;

uniform vec3 u_ink;
uniform vec3 u_accent;
uniform float u_opacity;

in float v_alpha;
in float v_accent;
out vec4 color;

void main() {
  float a = v_alpha * mix(u_opacity, min(1.0, u_opacity * 3.0), v_accent);
  // Premultiplied alpha: the canvas composites over the page without a dark fringe.
  color = vec4(mix(u_ink, u_accent, v_accent) * a, a);
}
`;

/** A single triangle that covers the viewport — no vertex buffer, no diagonal seam. */
export const fullscreenVertex = /* glsl */ `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

/**
 * Persistence: last frame, dimmed. Multiplying alone stalls in 8-bit storage — 1/255 × 0.96
 * rounds back to 1/255 and leaves ghosts forever — so a small floor is also subtracted, which
 * guarantees every trail decays fully to transparent. Applied equally to colour and alpha, it
 * keeps premultiplied texels valid (rgb ≤ a).
 */
export const fadeFragment = /* glsl */ `#version 300 es
precision mediump float;

uniform sampler2D u_previous;
uniform float u_decay;

in vec2 v_uv;
out vec4 color;

void main() {
  color = max(texture(u_previous, v_uv) * u_decay - vec4(1.5 / 255.0), vec4(0.0));
}
`;

/**
 * What a browser does with the canvas of a GPU and leaves undone for pixels from memory: those must
 * come with the colour as it was before it was multiplied by its alpha. Only `software.ts` needs it.
 */
export const straightenFragment = /* glsl */ `#version 300 es
precision mediump float;

uniform sampler2D u_picture;

in vec2 v_uv;
out vec4 color;

void main() {
  vec4 ink = texture(u_picture, v_uv);
  color = vec4(ink.rgb / max(ink.a, 1.0 / 255.0), ink.a);
}
`;
