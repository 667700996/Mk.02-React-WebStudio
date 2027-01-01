/**
 * # Two media, one deposit
 *
 * On a dark page the picture is made of light, and light adds up. On a light page it is made of ink, and what adds up is density: paper
 * seen through ink of density D keeps exp(-D) of its light, the law of Beer and Lambert. So both pictures are sums, and one set of
 * shaders draws both into one kind of target. Only the last pass knows whether the sum is to be shone or to be looked through.
 *
 * Edges are not sampled but worked out. A pixel sees through a small tent, two pixels wide, and the share of it that a line or a dot
 * covers has a closed form. The tents of neighbouring pixels add up to one everywhere, so a line hardly changes its light when it moves
 * between them, and one that is thinner than a pixel gets fainter and never breaks. Of a flare only its time and strength are known, and
 * the clock tells the rest.
 */

import { ROW } from './pool.ts';

/** Pieces that a link can be drawn in. Most need one or two. */
export const PIECES = 8;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

/** Reading a pool, the camera, the air and the clock. */
const SCENE = `${HEAD}
uniform sampler2D u_shape;
uniform sampler2D u_look;
uniform mat4 u_camera;
uniform vec2 u_half;    // Half the canvas, in its own pixels.
uniform float u_ratio;  // Of those for one CSS pixel.
uniform float u_lens;   // Of those for one unit of the world at distance one.
uniform vec3 u_depth;   // The distance in focus, or 0 for none, then haze, and the widest blur.
uniform float u_now;
uniform float u_fade;
uniform bool u_shines;
out vec3 v_light;       // Steady, flaring, and the hue.

ivec2 place(int i) { return ivec2(i % ${ROW}, i / ${ROW}); }

/** What the air lets through. Nearer than the camera can see, it is nothing. */
float air(vec4 at) {
  float near = clamp((at.z + at.w) / at.w, 0.0, 1.0);
  return near * near * (u_depth.x > 0.0 ? exp(u_depth.y * (1.0 - at.w / u_depth.x)) : 1.0);
}

/** How far a point spreads when it is out of focus, by the law of the thin lens. */
float spread(float distance) { return u_depth.x > 0.0 ? u_depth.z * abs(1.0 - u_depth.x / distance) : 0.0; }

float since(float stamp) { return u_now - stamp; }

/**
 * A weight is how strong a thing looks, not how much light it gives: a tenth of the light on a dark page is far plainer to the eye than a
 * tenth of the ink on a light one. With this power the two media come out alike.
 */
float strength(float weight) { return u_shines ? weight * sqrt(weight) : weight; }
`;

export const dotVertex = `${SCENE}
out vec2 v_at;          // From the middle, in pixels.
flat out vec2 v_radius; // In pixels, and how much of it is blur.
void main() {
  vec4 shape = texelFetch(u_shape, place(gl_InstanceID), 0);
  vec4 look = texelFetch(u_look, place(gl_InstanceID), 0);
  vec4 at = u_camera * vec4(shape.xyz, 1.0);
  float age = since(look.z);
  vec2 light = vec2(strength(look.x), age < 0.0 ? 0.0 : look.w * exp(-age / u_fade));
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (at.z <= -at.w || light.x + light.y < 0.0005) return;
  float radius = shape.w * u_lens / at.w;
  float blur = spread(at.w);
  float wide = radius + blur;
  // The same light on a larger disc. A tent sees too much of a disc smaller than itself, by a known share.
  float thin = radius * radius / (wide * (wide + 0.55));
  v_at = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * (wide + 1.0);
  v_radius = vec2(wide, blur / max(wide, 1e-6));
  v_light = vec3(light * thin * air(at), look.y);
  gl_Position = vec4(at.xy / at.w + v_at / u_half, 0.0, 1.0);
}
`;

/**
 * A link is a strip of a few pieces, and those not needed fold up to nothing. Each follows its chord, and the pixels put back what the
 * curve adds: between two points a parabola leaves its chord by u (1 - u) times a constant.
 */
export const linkVertex = `${SCENE}
uniform sampler2D u_dots;
uniform float u_travel;
out vec4 v_line;        // Pixels from the chord, share of the way, width, and how much blur comes on top.
out vec2 v_curve;       // Which piece and how far along it, and four times the most that the curve leaves its chord.
flat out vec2 v_pulse;  // Seconds since the flare began, and the end it began at.

const float SAG = 2.5;  // Pixels that a curve may leave its chord.

float reach(float distance) { return u_depth.x > 0.0 ? min(u_depth.x / distance, 4.0) : 1.0; }
void main() {
  vec4 shape = texelFetch(u_shape, place(gl_InstanceID), 0);
  vec4 look = texelFetch(u_look, place(gl_InstanceID), 0);
  float age = since(look.z);
  bool flares = look.w != 0.0 && age >= 0.0 && age < u_travel + 8.0 * u_fade;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (look.x < 0.0005 && !flares) return;
  vec4 one = texelFetch(u_dots, place(int(shape.x)), 0);
  vec4 other = texelFetch(u_dots, place(int(shape.y)), 0);

  // The part between the edges of the two dots, and before the camera.
  vec3 way = other.xyz - one.xyz;
  float far = max(length(way), 1e-9);
  vec2 part = vec2(one.w, far - other.w) / far;
  vec4 from = u_camera * vec4(one.xyz, 1.0);
  vec4 to = u_camera * vec4(other.xyz, 1.0);
  vec2 depth = vec2(from.z + from.w, to.z + to.w) - 1e-3 * abs(from.w + to.w);
  if (depth.x < 0.0) part.x = max(part.x, depth.x / (depth.x - depth.y));
  if (depth.y < 0.0) part.y = min(part.y, depth.x / (depth.x - depth.y));
  if (part.x >= part.y || (depth.x < 0.0 && depth.y < 0.0)) return;

  // A parabola through both, bent to the side within the sheet. Seen along z there is no side, and no bend.
  vec3 bend = shape.w * vec3(-way.y, way.x, 0.0);
  vec2 aside = (u_camera * vec4(bend, 0.0)).xy * u_half;
  vec2 distances = mix(vec2(from.w), vec2(to.w), part);
  float leaves = 0.5 * length(aside) / min(distances.x, distances.y);
  float deepens = u_depth.x > 0.0 ? 5.0 * abs(log(distances.y / distances.x)) : 0.0;
  float pieces = clamp(ceil(max(sqrt(leaves / SAG), deepens)), 1.0, ${PIECES}.0);
  float piece = min(float(gl_VertexID >> 1), pieces);
  float share = mix(part.x, part.y, piece / pieces);

  vec4 at = u_camera * vec4(one.xyz + share * way + 2.0 * share * (1.0 - share) * bend, 1.0);
  vec4 along = u_camera * vec4(way + 2.0 * (1.0 - 2.0 * share) * bend, 0.0);
  vec2 heading = (along.xy * at.w - at.xy * along.w) * u_half;
  heading = dot(heading, heading) > 0.0 ? normalize(heading) : vec2(1.0, 0.0);
  vec2 normal = vec2(-heading.y, heading.x);
  float step = (part.y - part.x) / pieces;
  float sag = 2.0 * step * step * dot(aside, normal) / at.w;

  float width = max(shape.z * u_ratio * reach(at.w), 1e-3);
  float blur = spread(at.w);
  float side = (float(gl_VertexID & 1) * 2.0 - 1.0) * ((width + blur) * 0.5 + abs(sag) * 0.25 + 1.0);
  v_line = vec4(side, share, width, blur);
  v_curve = vec2(piece, sag);
  v_pulse = vec2(age, look.w < 0.0 ? 1.0 : 0.0);
  v_light = vec3(vec2(strength(look.x), flares ? abs(look.w) : 0.0) * air(at), look.y);
  gl_Position = vec4(at.xy / at.w + normal * side / u_half, 0.0, 1.0);
}
`;

/** Lays down light or ink, whichever the medium is. */
const DEPOSIT = `${HEAD}
uniform vec3 u_ink;
uniform vec3 u_accent;
uniform bool u_shines;
in vec3 v_light;
layout(location = 0) out vec4 color;

/** How much of a tent lies to the left of x. */
float left(float x) {
  float near = 1.0 - min(abs(x), 1.0);
  return x < 0.0 ? 0.5 * near * near : 1.0 - 0.5 * near * near;
}

/**
 * What flares takes on the accent, and has its own light back when the flare is over. Light adds in proportion to what is covered. Ink
 * does not: half a pixel of black is grey, and the density of grey is far less than half that of black. The flare is also written down by
 * itself, for on paper it alone bleeds.
 */
vec4 deposit(float covered, vec2 light) {
  vec3 whole = mix(u_ink, u_accent, v_light.z) * light.x;
  if (light.y > 0.0) whole = mix(whole, u_accent * light.x, smoothstep(0.03, 0.12, light.y / (light.x + 1e-4))) + u_accent * light.y;
  return vec4(u_shines ? whole * covered : -log(1.0 - min(covered, 1.0) * (1.0 - exp(-whole))), covered * light.y);
}
`;

export const dotFragment = `${DEPOSIT}
in vec2 v_at;
flat in vec2 v_radius;
void main() {
  float away = length(v_at);
  float covered = left(v_radius.x - away) + left(v_radius.x + away) - 1.0;
  // A drop is deepest in its middle: the way through a ball. Out of focus it is a disc.
  float inside = away / (v_radius.x + 1.0);
  float body = mix(0.35 + 0.65 * sqrt(max(0.0, 1.0 - inside * inside)), 0.783, v_radius.y);
  color = deposit(covered, v_light.xy * body);
}
`;

export const linkFragment = `${DEPOSIT}
uniform float u_travel;
uniform float u_fade;
in vec4 v_line;
in vec2 v_curve;
flat in vec2 v_pulse;
void main() {
  float along = fract(v_curve.x);
  float away = abs(v_line.x - along * (1.0 - along) * v_curve.y);
  float wide = v_line.z + v_line.w;
  float covered = left(wide * 0.5 - away) + left(wide * 0.5 + away) - 1.0;
  if (v_line.w > 0.0) {
    // A round opening spreads a line into a band that is a half circle in section, and the same light over all of it.
    float across = away / (wide * 0.5 + 1.0);
    float blurred = v_line.w / wide;
    covered *= mix(1.0, 1.273 * sqrt(max(0.0, 1.0 - across * across)), blurred) * (1.0 - blurred);
  }
  float flare = 0.0;
  if (v_light.y > 0.0) {
    // The pulse passes each place at its own time, and leaves a tail that fades like any flare.
    float age = v_pulse.x - u_travel * abs(v_pulse.y - v_line.y);
    if (age > 0.0) flare = v_light.y * (1.0 - exp(-24.0 * age / u_fade)) * exp(-age / u_fade);
  }
  color = deposit(covered, vec2(v_light.x, flare));
}
`;

export const screenVertex = `${HEAD}
out vec2 v_uv;
void main() {
  v_uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(v_uv * 2.0 - 1.0, 0.0, 1.0);
}
`;

/** Halves a picture. Five looks between the pixels see sixteen of them, more of those in the middle. */
export const downFragment = `${HEAD}
uniform sampler2D u_from;
uniform vec2 u_texel;
uniform vec4 u_take;    // A colour for what flares, and how much of everything else.
in vec2 v_uv;
layout(location = 0) out vec4 color;

vec3 look(vec2 off) {
  vec4 seen = texture(u_from, v_uv + off * u_texel);
  return seen.rgb * u_take.a + u_take.rgb * seen.a;
}
void main() {
  vec3 sum = look(vec2(0.0)) * 4.0 + look(vec2(-1.0)) + look(vec2(1.0)) + look(vec2(1.0, -1.0)) + look(vec2(-1.0, 1.0));
  color = vec4(sum / 8.0, 0.0);
}
`;

/** Doubles a picture: eight looks on a ring, so that no square of the small one shows in the large. */
export const upFragment = `${HEAD}
uniform sampler2D u_from;
uniform vec2 u_texel;
uniform float u_share;
in vec2 v_uv;
layout(location = 0) out vec4 color;

vec3 look(float x, float y) { return texture(u_from, v_uv + vec2(x, y) * u_texel).rgb; }
void main() {
  vec3 sum = look(-1.0, 0.0) + look(1.0, 0.0) + look(0.0, -1.0) + look(0.0, 1.0);
  sum += 2.0 * (look(-0.5, 0.5) + look(0.5, 0.5) + look(-0.5, -0.5) + look(0.5, -0.5));
  color = vec4(sum / 12.0, u_share);
}
`;

/** From the sum to the page. */
export const presentFragment = `${HEAD}
uniform sampler2D u_scene;
uniform sampler2D u_glow;
uniform vec3 u_paper;
uniform vec3 u_ink;
uniform vec3 u_accent;
uniform bool u_shines;
in vec2 v_uv;
layout(location = 0) out vec4 color;

float top(vec3 c) { return max(c.r, max(c.g, c.b)); }

/**
 * A curve like that of film: true to what is faint, and ever slower towards the most it can show. It is applied to the strongest channel
 * and the others keep their proportion, so the accent stays the accent however bright.
 */
vec3 settle(vec3 sum, float most) {
  float peak = max(top(sum), 1e-6);
  float knee = 0.6 * most;
  float room = most - knee;
  return sum * (peak < knee ? 1.0 : (most - room * exp((knee - peak) / room)) / peak);
}

vec3 encode(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec3 sum = texture(u_scene, v_uv).rgb;
  vec3 glow = texture(u_glow, v_uv).rgb;
  vec3 page;
  if (u_shines) {
    // A lens scatters a share of all light, and only what is far brighter than the rest shows it.
    vec3 light = mix(sum, glow, 0.3);
    float burnt = 1.0 - exp(-0.03 * max(0.0, top(light) - 4.0));
    light = settle(light, 1.0);
    page = u_paper + mix(light, vec3(top(light)), burnt);
  } else {
    // A thick layer of a pigment has its own full colour and gets no darker. How far apart the channels
    // are tells which of the two pigments it is.
    vec3 density = sum + glow;
    float hue = 1.0 - min(density.r, min(density.g, density.b)) / max(top(density), 1e-6);
    page = u_paper * exp(-settle(density, 1.1 * mix(top(u_ink), top(u_accent), hue)));
  }
  // Less than a step of the screen, and none at all on bare paper: what is a whole number stays one.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  color = vec4(encode(clamp(page, 0.0, 1.0)) + grain * 0.998 / 255.0, 1.0);
}
`;
