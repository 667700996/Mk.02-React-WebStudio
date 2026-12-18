/**
 * # Field shaders, WGSL
 *
 * The same simulation as the GLSL programs, restated for WebGPU — and simpler for it. A
 * compute shader updates particle state *in place* in a storage buffer: no ping-pong pair,
 * no transform feedback, no rasteriser to switch off. The render pass then reads that same
 * buffer by index, so particle data never exists in two places.
 *
 * Uniform structs are laid out by hand to WGSL's alignment rules (a `vec4f` starts on a
 * 16-byte boundary); the byte offsets are mirrored by the writers in `webgpu.ts`.
 */

const noise = /* wgsl */ `
fn pcg(v: u32) -> u32 {
  let state = v * 747796405u + 2891336453u;
  let word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

fn random2(seed: u32) -> vec2f {
  let a = pcg(seed);
  let b = pcg(a);
  return vec2f(f32(a), f32(b)) / 4294967295.0;
}

fn mod289_3(x: vec3f) -> vec3f { return x - floor(x * (1.0 / 289.0)) * 289.0; }
fn mod289_4(x: vec4f) -> vec4f { return x - floor(x * (1.0 / 289.0)) * 289.0; }
fn permute(x: vec4f) -> vec4f { return mod289_4(((x * 34.0) + 10.0) * x); }
fn taylorInvSqrt(r: vec4f) -> vec4f { return 1.79284291400159 - 0.85373472095314 * r; }

// 3D simplex noise, after Stefan Gustavson & Ashima Arts (MIT) — a line-for-line port of the GLSL.
fn snoise(v: vec3f) -> f32 {
  let C = vec2f(1.0 / 6.0, 1.0 / 3.0);
  let D = vec4f(0.0, 0.5, 1.0, 2.0);

  var i = floor(v + dot(v, C.yyy));
  let x0 = v - i + dot(i, C.xxx);

  let g = step(x0.yzx, x0.xyz);
  let l = 1.0 - g;
  let i1 = min(g.xyz, l.zxy);
  let i2 = max(g.xyz, l.zxy);

  let x1 = x0 - i1 + C.xxx;
  let x2 = x0 - i2 + C.yyy;
  let x3 = x0 - D.yyy;

  i = mod289_3(i);
  let p = permute(permute(permute(
    i.z + vec4f(0.0, i1.z, i2.z, 1.0)) +
    i.y + vec4f(0.0, i1.y, i2.y, 1.0)) +
    i.x + vec4f(0.0, i1.x, i2.x, 1.0));

  let ns = 0.142857142857 * D.wyz - D.xzx;
  let j = p - 49.0 * floor(p * ns.z * ns.z);
  let x_ = floor(j * ns.z);
  let y_ = floor(j - 7.0 * x_);
  let x = x_ * ns.x + ns.yyyy;
  let y = y_ * ns.x + ns.yyyy;
  let h = 1.0 - abs(x) - abs(y);

  let b0 = vec4f(x.xy, y.xy);
  let b1 = vec4f(x.zw, y.zw);
  let s0 = floor(b0) * 2.0 + 1.0;
  let s1 = floor(b1) * 2.0 + 1.0;
  let sh = -step(h, vec4f(0.0));
  let a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  let a1 = b1.xzyw + s1.xzyw * sh.zzww;

  var p0 = vec3f(a0.xy, h.x);
  var p1 = vec3f(a0.zw, h.y);
  var p2 = vec3f(a1.xy, h.z);
  var p3 = vec3f(a1.zw, h.w);
  let norm = taylorInvSqrt(vec4f(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  var m = max(0.5 - vec4f(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), vec4f(0.0));
  m = m * m;
  return 105.0 * dot(m * m, vec4f(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

/** Byte layout: time 0 · dt 4 · aspect 8 · count 12 · pointer 16 · velocity 32 · frame 48 → 64 bytes. */
export const SIMULATION_UNIFORM_SIZE = 64;

export const simulate = /* wgsl */ `
struct Simulation {
  time: f32,
  dt: f32,
  aspect: f32,
  count: u32,
  pointer: vec4f,   // xy in unit space, z = strength 0 → 1
  velocity: vec4f,  // xy in field space, per second
  frame: u32,
}

@group(0) @binding(0) var<uniform> sim: Simulation;
@group(0) @binding(1) var<storage, read_write> particles: array<vec4f>;

${noise}

fn potential(p: vec2f, t: f32) -> f32 {
  return snoise(vec3f(p * 0.62, t * 0.05)) + 0.28 * snoise(vec3f(p * 1.7 + 17.0, t * 0.09));
}

// v = ∇ × ψ = (∂ψ/∂y, −∂ψ/∂x): divergence-free, so the flow neither bunches nor thins.
fn curl(p: vec2f, t: f32) -> vec2f {
  let e = 0.0035;
  let dy = potential(p + vec2f(0.0, e), t) - potential(p - vec2f(0.0, e), t);
  let dx = potential(p + vec2f(e, 0.0), t) - potential(p - vec2f(e, 0.0), t);
  return vec2f(dy, -dx) / (2.0 * e);
}

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
  if (index >= sim.count) { return; }

  let state = particles[index];
  let scale = vec2f(sim.aspect, 1.0);
  var p = (state.xy - 0.5) * scale * 2.0;
  var velocity = curl(p, sim.time) * 0.06;

  let pointer = (sim.pointer.xy - 0.5) * scale * 2.0;
  let d = p - pointer;
  let falloff = exp(-dot(d, d) / 0.045) * sim.pointer.z;
  velocity += vec2f(-d.y, d.x) * falloff * 2.4 + d * falloff * 0.6 + sim.velocity.xy * falloff * 0.35;

  p += velocity * sim.dt;
  var unit = p / (scale * 2.0) + 0.5;

  let lifespan = mix(5.0, 11.0, fract(state.w * 7.31));
  var age = state.z + sim.dt / lifespan;

  let outside = any(unit < vec2f(-0.02)) || any(unit > vec2f(1.02));
  if (age >= 1.0 || outside) {
    unit = random2(index * 9781u + sim.frame * 6271u);
    age = 0.0;
  }

  particles[index] = vec4f(unit, age, state.w);
}
`;

/** Byte layout: ink 0 · accent 16 · resolution 32 · opacity 40 · pointSize 44 · accentRatio 48 → 64 bytes. */
export const LOOK_UNIFORM_SIZE = 64;

/**
 * WebGPU has no point size: every point is one pixel. So each particle is drawn as an instanced
 * quad — four vertices from a triangle strip, no vertex buffer — sized in device pixels.
 */
export const points = /* wgsl */ `
struct Look {
  ink: vec4f,
  accent: vec4f,
  resolution: vec2f,
  opacity: f32,
  pointSize: f32,
  accentRatio: f32,
}

@group(0) @binding(0) var<storage, read> particles: array<vec4f>;
@group(0) @binding(1) var<uniform> look: Look;

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) alpha: f32,
  @location(1) accent: f32,
}

@vertex
fn vertexMain(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> Varyings {
  let state = particles[index];
  let accent = step(state.w, look.accentRatio);
  let size = look.pointSize * (1.0 + accent * 0.6);
  let offset = vec2f(f32(corner & 1u), f32(corner >> 1u)) - 0.5;

  var out: Varyings;
  out.position = vec4f(state.xy * 2.0 - 1.0 + offset * size * 2.0 / look.resolution, 0.0, 1.0);
  out.alpha = smoothstep(0.0, 0.12, state.z) * (1.0 - smoothstep(0.78, 1.0, state.z));
  out.accent = accent;
  return out;
}

@fragment
fn fragmentMain(input: Varyings) -> @location(0) vec4f {
  let a = input.alpha * mix(look.opacity, min(1.0, look.opacity * 3.0), input.accent);
  return vec4f(mix(look.ink.rgb, look.accent.rgb, input.accent) * a, a);
}
`;

/** Persistence, as in GLSL: dim the previous frame and subtract a floor so 8-bit trails reach zero. */
export const fade = /* wgsl */ `
@group(0) @binding(0) var previous: texture_2d<f32>;
@group(0) @binding(1) var<uniform> decay: vec4f; // x = multiplier, y = floor

@vertex
fn vertexMain(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let texel = textureLoad(previous, vec2i(position.xy), 0);
  return max(texel * decay.x - vec4f(decay.y), vec4f(0.0));
}
`;
