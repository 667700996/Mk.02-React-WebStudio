/** Shaders that use what a visitor's shader may, each part so that the picture depends on it. */

/** Every kind of statement, matrix, operator and function, in one picture. */
export const EVERYTHING = `#version 300 es
#ifdef GL_ES
precision highp float;
#endif
#define TAU 6.2831853
#define TURN(a) mat2(cos(a), -sin(a), sin(a), cos(a))
#define PAIR(x, y) vec2(x, y)
#if defined(NOBODY)
this is no shader
#elif 0
nor is this
#else
uniform vec2 u_resolution;
#endif
uniform float u_time; uniform vec2 u_mouse; uniform int u_frame;
layout(location = 0) out vec4 colour;

const float THIRD = 1.0 / 3.0;
const vec3 AXIS = normalize(vec3(1.0, 2.0, 3.0));
const int LAPS = 2 * 3;

void split(in vec2 p, out float length_, out float angle) {
  length_ = length(p);
  angle = atan(p.y, p.x);
}

void swap(inout vec2 pair) { pair = pair.yx; }

mat3 basis(vec3 towards) {
  vec3 side = normalize(cross(towards, vec3(0.0, 1.0, 0.0)));
  return mat3(side, cross(side, towards), towards);
}

float sorted(float x) { if (x > 0.5) return 1.0; else return x; }

float power(float x, int by) {
  float result = 1.0;
  for (int i = 0; i < 8 && result < 1e6; ++i) {
    if (i >= by) return result;
    result *= x;
  }
  return result;
}

int weave(ivec2 cell) {
  int sum = 0;
  for (int i = 0; i < LAPS; i++) {
    if ((cell.x + i) % 3 == 0) continue;
    for (int j = 4; j > 0; j -= 2) {
      if (((cell.y + j) & 3) == i) break;
      sum += i * j - cell.x / 7;
    }
  }
  return sum;
}

void main() {
  vec2 p = (2.0 * gl_FragCoord.xy - u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  float far, turn = 0.25;
  split(p * TURN(0.1 * TAU), far, turn);
  vec2 q = PAIR(p.x, p.y + 0.5);
  swap(q);
  if (far > 1.2) swap(q.xy);
  else if (far > 0.8) q *= 0.5;
  else { q.x -= THIRD; }

  mat3 to = basis(normalize(vec3(p, 1.5)));
  vec3 dir = to * AXIS + AXIS * to * 0.5;
  dir = transpose(to) * dir;
  mat2 both = TURN(0.3) * TURN(0.4);
  both[1] = both[0].yx + 0.1;
  q = both * q + both[1];
  mat2 mixed = 2.0 * both - both / 3.0 + mat2(0.5);

  int woven = weave(ivec2(gl_FragCoord.xy) / 4);
  uint bits = uint(gl_FragCoord.x) * 7u ^ (uint(gl_FragCoord.y) << 2);
  bits = (bits >> 1) % 5u;
  float list = 0.0;
  for (float at = -0.5; at <= 0.75; at += 0.25) list += abs(at - q.x);
  vec4 many = vec4(q, dir.z, 1.0);
  int which = int(bits) % 4;
  float picked = many[which];

  vec3 bent = refract(normalize(vec3(p, -1.0)), vec3(0.0, 0.0, 1.0), 0.7) + reflect(dir, AXIS);
  vec3 tones = clamp(vec3(mod(turn, 1.0), sign(p.x) * exp2(-far), pow(abs(p.y), 1.5)), 0.0, 1.0);
  tones += vec3(ceil(p.x * 3.0), round(p.y * 3.0), trunc(far * 4.0)) * 0.05;
  tones = mix(tones, bent.zyx, 0.25) + 0.01 * float(woven);
  bool even = (woven & 1) == 0;
  tones.g += even ? 0.1 : far < 0.5 ? -0.1 : 0.0;
  if (even == (picked > 0.0)) tones.b = 1.0 - tones.b;
  if (all(lessThan(abs(q), vec2(0.4)))) tones.r += 0.2 * power(q.x + 1.0, 5) * sorted(q.y);
  tones += 0.1 * vec3(tan(0.3 * p.x), asin(clamp(p.x, -1.0, 1.0)), acos(clamp(p.y, -1.0, 1.0)));
  tones -= 0.1 * vec3(log(far + 1.0), log2(far + 1.0), inversesqrt(far + 1.0)) + 0.05 * vec3(sinh(p.x), cosh(p.y), tanh(p.x));
  tones.xy += 0.02 * (mixed * p) + 0.001 * list + radians(degrees(0.01)) + distance(p, q) * 0.02;
  colour = vec4(0.0);
  highp mat3 bend = mat3(1.0, 0.5, 0.0, 0.0, 1.0, p.x, 0.3, 0.0, 2.0);
  tones += 0.05 * (inverse(bend) * vec3(p, 1.0)) + 0.02 * determinant(bend) + 0.01 * mat3(mat2(1.0, 2.0, 3.0, 4.0))[1];
  tones.st += 0.01 * faceforward(p, q, vec2(1.0, 0.5)) + 0.01 * (outerProduct(p, q) * vec2(1.0)) + 0.01 * (matrixCompMult(both, mixed) * p);
  for (int i = 0; i < 3; i++) { tones[i] += 0.01 * float(i); bend[i] *= 1.0 + tones[i]; }
  tones += 0.01 * bend[1] + 0.02 * float(~woven & 7) + 0.001 * float(-bits % 9u) + 0.01 * roundEven(p.x * 4.0) + 0.01 * asinh(p.y);
  tones += 0.01 * uintBitsToFloat(floatBitsToUint(far) + 3U) + (not(bvec2(even, false)).y ? 0.01 : 0.0) + 0.01 * acosh(1.0 + far) + 0.01 * atanh(0.5 * fract(p.x));
#if __VERSION__ >= 300 && (2 + 2 * 3 == 8) && !defined(NOBODY) // not reached: \
  tones += 100.0;
  woven += 700;
  woven %= 5; // Of a number below 0 the language would not say what is left.
#endif
  bool never = false, always = true;
  if (never || isnan(p.x) || !always) tones += 3.0F;
  tones += 0.01 * float(woven);
  { float tones = 0.0; tones++; }
  if (!bool(which) || any(equal(ivec2(which, woven), ivec2(2, 6)))) colour.r += 0.05;
  colour.rgb += 0.5 + 0.5 * tones * float(max(1, min(u_frame, 1)));
  colour.a = 1.0;
}
`;

/** Pixels of it as WebGL2 gave them out: x, y, red, green, blue, at 2.5 s, in frame 7, with the pointer at 0.4 and 0.6 of the picture. */
export const RECORDED: Record<string, { width: number; height: number; pixels: number[][] }> = {
  'Apple M4, Metal': { width: 272, height: 170, pixels: [
    [11, 7, 0.4850296, 0.5459541, 1.28911],
    [48, 60, 0.7732018, 0.6214145, 0.9712372],
    [85, 113, 0.8989837, 0.6781256, 0.8483649],
    [122, 166, 0.7607995, 0.8505015, 0.5307828],
    [159, 49, 0.8407515, 0.9109682, 0.9125412],
    [196, 102, 0.8548167, 0.8000488, 1.081479],
    [233, 155, 0.6393085, 0.8109706, 0.7943639],
    [270, 38, 0.4972108, 0.4865643, 0.948309],
    [35, 91, 0.6498169, 0.6040087, 0.9780988],
    [72, 144, 0.5566299, 0.8079867, 0.6325114],
    [109, 27, 0.7571585, 0.6437151, 0.7964057],
    [146, 80, 0.6249362, 0.9811088, 0.7899415],
    [183, 133, 0.6901687, 0.9547797, 0.718782],
    [220, 16, 0.8028379, 0.6483468, 0.7923565],
    [257, 69, 0.7389186, 0.5548209, 0.7519196],
    [22, 122, 0.5805827, 0.7719464, 1.005541],
    [59, 5, 0.5591171, 0.5416521, 0.6670442],
    [96, 58, 0.5618289, 0.6765518, 0.9364157],
    [133, 111, 0.6635987, 0.7946544, 0.8943888],
    [170, 164, 0.8882282, 0.9519607, 1.116417],
    [207, 47, 0.6199051, 0.7548615, 0.8886714],
    [244, 100, 0.7254477, 0.7377014, 1.031437],
    [9, 153, 0.8403909, 0.8119723, 0.6650147],
    [46, 36, 0.7585198, 0.4918148, 1.012444],
  ] },
  'SwiftShader': { width: 351, height: 219, pixels: [
    [11, 7, 0.4845861, 0.5440815, 1.321089],
    [48, 60, 0.7987188, 0.6147407, 1.030977],
    [85, 113, 0.6662647, 0.6140808, 0.9215388],
    [122, 166, 0.8769335, 0.7925986, 0.8306032],
    [159, 0, 0.8529785, 0.5213734, 1.320864],
    [196, 53, 0.5324167, 0.701281, 0.8360174],
    [233, 106, 0.6582989, 0.813229, 0.6694381],
    [270, 159, 0.4219583, 0.6375993, 1.002108],
    [307, 212, 0.6032292, 0.7658769, 1.026524],
    [344, 46, 0.4277054, 0.4775552, 0.8722888],
    [30, 99, 0.6763918, 0.6555159, 0.8673035],
    [67, 152, 0.5435693, 0.67482, 0.9326718],
    [104, 205, 0.8089262, 0.7517262, 0.7295483],
    [141, 39, 0.6819793, 0.4788405, 0.925864],
    [178, 92, 0.4743068, 0.8671973, 1.100044],
    [215, 145, 0.610125, 0.8366637, 0.779456],
    [252, 198, 0.69448, 0.8749315, 0.6872798],
    [289, 32, 0.4759586, 0.6293617, 0.8793433],
    [326, 85, 0.828916, 0.7195891, 1.071066],
    [12, 138, 0.5749254, 0.7605112, 0.7923416],
    [49, 191, 0.9015173, 0.7666768, 0.5511428],
    [86, 25, 0.5895934, 0.5846081, 0.7435046],
    [123, 78, 0.4917652, 0.6786135, 0.9459231],
    [160, 131, 0.7727742, 0.6641989, 1.08031],
  ] },
};

/** What `EVERYTHING` leaves out: directives, every loop, commas, matrices that are not square, packed bits, and numbers by eights and sixteens. */
export const LANGUAGE = `#version 300 es
#extension GL_OES_standard_derivatives : enable
#pragma optimize(on)
#line 1
precision highp float;
#if 010 == 8 && 0x10 == 16
#define EIGHT 010
#endif
uniform vec2 u_resolution;
out vec4 colour;

const mat2x3 SHEAR = mat2x3(1.0, 0.5, 0.25, -0.5, 1.0, 0.125);

float folded(vec2 p) {
  float sum = 0.0;
  int k = 0;
  do {
    k++;
    p = abs(p) - 0.4, p *= 1.3;
    if (p.x < p.y) continue;
    sum += p.x / float(k);
  } while (k < 6 && dot(p, p) < 9.0);
  return sum;
}

void main() {
  vec2 p = (2.0 * gl_FragCoord.xy - u_resolution) / u_resolution.y;
  vec3 tilted = SHEAR * p;
  mat3x2 back = transpose(SHEAR);
  mat4x2 wide = back * mat4x3(mat2x4(outerProduct(vec4(p, 1.0, -0.5), p)));
  float whole;
  float part = modf(p.x * 3.7, whole);
  for (int i = 0, j = EIGHT; i < j; i++, j -= 2) colour.r += float(i * j) * 0.01 + folded(p * float(i + 1)) * 0.05;
  int n = 0x20;
  while (n > 1) n /= 2, colour.g += 0.03 * float(n & 05);
  n = 0;
  for (;;) {
    n++;
    if (n > 4) break;
    colour.b += wide[n - 1].y * 0.1;
  }
  uint bits = packHalf2x16(p * 0.37) ^ packSnorm2x16(tilted.zx * 0.5) ^ packUnorm2x16(abs(p) * 0.3);
  vec2 seen = unpackUnorm2x16(bits) + unpackSnorm2x16(bits) + unpackHalf2x16(bits & 0x3fff3fffu);
  colour.rgb += vec3(seen, part) * 0.25 + 0.05 * vec3(whole, back * tilted);
  colour.a = (p.y > 0.0 ? (whole, 1.0) : 0.5);
}
`;

/** Pixels of it, as above. */
export const RECORDED_LANGUAGE: typeof RECORDED = {
  'Apple M4, Metal': { width: 272, height: 170, pixels: [
    [11, 7, 0.5893117, 0.275361, -0.1394085],
    [48, 60, 0.5716214, 0.9345126, -0.2558657],
    [85, 113, 0.659969, 0.5123675, -0.03637137],
    [122, 166, 0.1199087, 0.1565033, 0.01907445],
    [159, 49, 0.5554037, 0.08927627, -0.00167889],
    [196, 102, 0.7249949, 0.2139795, 0.1827289],
    [233, 155, 1.246439, 0.3418851, 0.2030882],
    [270, 38, 1.277667, 0.478793, 0.06842488],
    [35, 91, 0.4741952, 0.003435627, -0.1658423],
    [72, 144, 0.7429076, 0.2721371, -0.14104],
    [109, 27, 0.3161726, 0.02189279, -0.03008399],
    [146, 80, 0.2034078, 0.1607487, 0.1236802],
    [183, 133, 0.3007107, 0.2127082, 0.1133959],
    [220, 16, 1.155999, 0.3243096, 0.1104419],
    [257, 69, 1.126021, 0.3148314, -0.02088045],
    [22, 122, 1.074306, -0.02463316, -0.3071337],
  ] },
  'SwiftShader': { width: 351, height: 219, pixels: [
    [11, 7, 0.6210721, 0.2847024, -0.1701711],
    [48, 60, 0.4787154, 0.3286211, -0.1318362],
    [85, 113, 0.9755253, 0.2938634, -0.04170917],
    [122, 166, 0.4054105, 0.1978438, -0.14979],
    [159, 0, 0.3888322, 0.3669847, -0.09485595],
    [196, 53, 0.2812391, 0.06587177, 0.1732501],
    [233, 106, 0.4850261, 0.06534971, 0.2431482],
    [270, 159, 0.9812992, 0.5843007, 0.1148384],
    [307, 212, 1.138119, 0.4728878, 0.2883207],
    [344, 46, 1.267694, 0.4564842, 0.03783153],
    [30, 99, 0.8136115, 0.0673226, -0.3187229],
    [67, 152, 0.518781, 0.04044648, -0.1865242],
    [104, 205, 0.8354456, 0.2068003, -0.002533369],
    [141, 39, 0.3170708, 0.009806708, -0.03155503],
    [178, 92, 0.2817749, 0.1439689, 0.0286227],
    [215, 145, 0.3795709, 0.5432612, 0.1405925],
  ] },
};
