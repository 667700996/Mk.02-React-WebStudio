/** Shaders to begin with on `/shader`, each for something else that a line can show. The last is this site's own. */

import { updateVertex } from '../field/shaders.ts';
import { asPicture } from './flowPicture.ts';

const RING = `// The mark of this site, as a solid. Each pixel walks along its ray, and each step is
// as long as the distance to the nearest surface: it can never step through one.
uniform vec2 u_resolution;
uniform float u_time;
out vec4 colour;

mat2 turn(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c, s, -s, c);
}

float scene(vec3 p) {
  p.xz *= turn(0.5 * u_time);
  p.xy *= turn(0.25);
  float ring = length(vec2(length(p.xy) - 1.0, p.z)) - 0.17;
  float bar = length(vec2(max(abs(p.x) - 1.5, 0.0), length(p.yz))) - 0.09;
  return min(ring, bar);
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.002, 0.0);
  float x = scene(p + e.xyy) - scene(p - e.xyy);
  float y = scene(p + e.yxy) - scene(p - e.yxy);
  float z = scene(p + e.yyx) - scene(p - e.yyx);
  return normalize(vec3(x, y, z));
}

void main() {
  vec2 uv = (2.0 * gl_FragCoord.xy - u_resolution) / u_resolution.y;
  vec3 eye = vec3(0.0, 0.0, 4.2);
  vec3 ray = normalize(vec3(uv, -2.4));

  float way = 0.0;
  for (int i = 0; i < 80; i++) {
    float gap = scene(eye + ray * way);
    if (gap < 0.001 || way > 7.0) break;
    way += gap;
  }

  vec3 ground = mix(vec3(0.10, 0.10, 0.11), vec3(0.03), length(uv) * 0.5);
  vec3 shown = ground;
  if (way < 7.0) {
    vec3 place = eye + ray * way;
    vec3 normal = normalAt(place);
    vec3 light = normalize(vec3(0.6, 0.8, 0.7));
    float lit = max(dot(normal, light), 0.0);
    float shine = pow(max(dot(reflect(ray, normal), light), 0.0), 32.0);
    float rim = pow(1.0 - max(dot(normal, -ray), 0.0), 3.0);
    shown = vec3(1.0, 0.31, 0.0) * (0.12 + 0.88 * lit) + 0.5 * shine + 0.25 * rim;
  }
  colour = vec4(sqrt(clamp(shown, 0.0, 1.0)), 1.0);
}
`;

const CLOUD = `// Noise in five octaves, bent by noise in five octaves. Drag the round slider
// to see how much each octave still adds.
uniform vec2 u_resolution;
uniform float u_time;
out vec4 colour;

// Whole numbers leave nothing to rounding: every GPU has the same clouds.
float hash(vec2 cell) {
  uvec2 n = uvec2(ivec2(cell)) * uvec2(1597334677u, 3812015801u);
  uint mixed = (n.x ^ n.y) * 1597334677u;
  return float(mixed >> 8) / 16777216.0;
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 within = fract(p);
  vec2 ease = within * within * (3.0 - 2.0 * within);
  float low = mix(hash(cell), hash(cell + vec2(1.0, 0.0)), ease.x);
  float high = mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), ease.x);
  return mix(low, high, ease.y);
}

float cloud(vec2 p) {
  float sum = 0.0;
  float weight = 0.5;
  for (int octave = 0; octave < 5; octave++) {
    sum += weight * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    weight *= 0.5;
  }
  return sum;
}

void main() {
  vec2 p = 3.0 * gl_FragCoord.xy / u_resolution.y;
  vec2 bend = vec2(cloud(p + 0.1 * u_time), cloud(p + 7.0));
  float height = cloud(p + 2.0 * bend);
  vec3 low = vec3(0.05, 0.05, 0.06);
  vec3 high = vec3(0.96, 0.94, 0.90);
  vec3 shown = mix(low, high, smoothstep(0.2, 0.8, height));
  shown = mix(shown, vec3(1.0, 0.31, 0.0), smoothstep(0.62, 0.78, bend.x));
  colour = vec4(shown, 1.0);
}
`;

const ROOTS = `// Newton's method on z * z * z = 1. Every pixel starts somewhere else, and ends at one of
// three roots. Which one is hard to tell beforehand: that is what makes the picture.
uniform vec2 u_resolution;
uniform float u_time;
out vec4 colour;

vec2 times(vec2 a, vec2 b) {
  return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

vec2 over(vec2 a, vec2 b) {
  return times(a, vec2(b.x, -b.y)) / dot(b, b);
}

void main() {
  float zoom = 1.2 + 0.5 * cos(0.2 * u_time);
  vec2 z = zoom * (2.0 * gl_FragCoord.xy - u_resolution) / u_resolution.y;
  int rounds = 0;
  for (int i = 0; i < 40; i++) {
    vec2 square = times(z, z);
    vec2 step = over(times(square, z) - vec2(1.0, 0.0), 3.0 * square);
    z -= step;
    if (dot(step, step) < 1e-6) break;
    rounds++;
  }
  float root = floor(mod(atan(z.y, z.x) / 2.0944 + 0.5, 3.0));
  vec3 paint = root == 0.0 ? vec3(1.0, 0.31, 0.0) : root == 1.0 ? vec3(0.93, 0.91, 0.87) : vec3(0.20, 0.20, 0.22);
  colour = vec4(paint * exp(-0.08 * float(rounds)), 1.0);
}
`;

const COAST = `// The Mandelbrot set. Its coast has as much detail as anyone cares to look for, but a float
// has not: a few thousand times closer, and it falls into blocks. Choose Zoom to go on.
uniform vec2 u_resolution;
uniform float u_time;
out vec4 colour;

void main() {
  vec2 c = vec2(-0.7, 0.0) + 1.2 * (2.0 * gl_FragCoord.xy - u_resolution) / u_resolution.y;
  vec2 z = vec2(0.0);
  int rounds = 0;
  for (int i = 0; i < 1000; i++) {
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
    if (dot(z, z) > 256.0) break;
    rounds++;
  }
  vec3 shown = vec3(0.05, 0.05, 0.06);
  if (rounds < 1000) {
    float height = float(rounds) + 1.0 - log2(0.5 * log2(dot(z, z)));
    float tide = 0.5 + 0.5 * cos(6.0 * log2(height) - 0.4 * u_time);
    shown = mix(vec3(0.16, 0.05, 0.02), vec3(1.0, 0.31, 0.0), smoothstep(0.0, 0.6, tide));
    shown = mix(shown, vec3(0.97, 0.95, 0.91), smoothstep(0.55, 1.0, tide));
  }
  colour = vec4(shown, 1.0);
}
`;

const TILES = `// Written the way Shadertoy wants it. Each tile turns by chance, and the arcs meet.
#define S(edge, x) smoothstep(edge, -edge, x)
#define PIXEL (12.0 / iResolution.y)

float chance(vec2 cell) {
  return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = 8.0 * fragCoord / iResolution.y + 0.2 * iTime;
  vec2 cell = floor(p);
  vec2 within = fract(p) - 0.5;
  if (chance(cell) > 0.5) within.x = -within.x;
  float arc = 1e3;
  for (float side = -0.5; side < 1.0; side += 1.0) {
    arc = min(arc, abs(length(within - side) - 0.5));
  }
  float line = S(PIXEL, arc - 0.16);
  float core = S(PIXEL, arc - 0.05);
  vec3 shown = mix(vec3(0.95, 0.94, 0.91), vec3(0.09), line);
  fragColor = vec4(mix(shown, vec3(1.0, 0.31, 0.0), core), 1.0);
}
`;

export const SAMPLES: ReadonlyArray<{ name: string; source: string }> = [
  { name: 'The mark', source: RING },
  { name: 'Clouds', source: CLOUD },
  { name: 'Three roots', source: ROOTS },
  { name: 'The coast', source: COAST },
  { name: 'Tiles', source: TILES },
  { name: 'The field', source: asPicture(updateVertex) },
];
