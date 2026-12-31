/**
 * # Numbers in pairs
 *
 * A GPU computes with 24 bits and has nothing longer. But two such numbers can stand for one: the
 * first is as close as 24 bits come, the second is what is missing. Together they hold 48. This is
 * the arithmetic for such pairs, in GLSL, after Dekker (1971), Knuth and the QD library.
 *
 * All of it rests on one trick. The error of a sum of two floats is a float itself, and a few more
 * sums and differences find it: `(a - (s - b)) + …`. In school that is zero, and compilers know
 * school. Apple's takes it out and leaves nothing of the second half. So every result here goes
 * through `keep`, which flips the bits that are set in a number from outside. None is ever set, but
 * nobody can know that beforehand.
 */

/** One number as a pair, spelt in GLSL. */
export function pairOf(value: number): string {
  const high = Math.fround(value);
  if (!Number.isFinite(high)) return `vec2(uintBitsToFloat(${Number.isNaN(high) ? '0x7fc00000u' : high > 0 ? '0x7f800000u' : '0xff800000u'}), 0.0)`;
  return `vec2(${spelt(high)}, ${spelt(Math.fround(value - high))})`;
}
/** Nine digits tell any two floats apart. */
export const spelt = (value: number) => {
  const text = Object.is(value, -0) ? '0.0' : Number(value.toPrecision(9)).toString();
  return /[.e]/.test(text) ? text : `${text}.0`;
};

/** A number in floats of so few bits that a small whole number times it is exact, and a last one for the rest. */
function sliced(value: number, bits: number, slices: number): string[] {
  const parts: number[] = [];
  for (let left = value; parts.length < slices; left -= parts.at(-1)!) {
    const unit = 2 ** (Math.floor(Math.log2(Math.abs(left))) + 1 - (parts.length < slices - 1 ? bits : 24));
    parts.push(Math.round(left / unit) * unit);
  }
  return parts.map(spelt);
}
/** Half of π in three floats, 72 bits. A double holds 53 of them, and the last number here is what it leaves out. */
const HALF_PI = [Math.PI / 2, 6.123233995736766e-17];
const HIGH = Math.fround(HALF_PI[0]);
const MIDDLE = Math.fround(HALF_PI[0] - HIGH);
const QUARTER = [HIGH, MIDDLE, Math.fround(HALF_PI[0] - HIGH - MIDDLE + HALF_PI[1])].map(spelt);

/** Horner's rule in pairs, the last factor first. */
const series = (x: string, factors: number[]) => factors.reduceRight((sum, factor) => (sum ? `w_add(${pairOf(factor)}, w_mul(${x}, ${sum}))` : pairOf(factor)), '');
const factorial = (n: number): number => (n < 2 ? 1 : n * factorial(n - 1));

/** Every function by its name. Each may use those above it. */
const PAIRS: ReadonlyArray<[name: string, text: string]> = [
  ['w_keep', 'float w_keep(float x) { return uintBitsToFloat(floatBitsToUint(x) ^ w_nil); }'],
  // What is no number, or endless, has no second half.
  ['w_tidy', 'vec2 w_tidy(float s, float e) { return vec2(s, (floatBitsToUint(s) & 0x7f800000u) == 0x7f800000u ? 0.0 : e); }'],
  ['w_two', 'vec2 w_two(float a, float b) { float s = w_keep(a + b); float t = w_keep(s - a); return w_tidy(s, w_keep(w_keep(a - w_keep(s - t)) + w_keep(b - t))); }'],
  // The same if a is the larger of the two.
  ['w_quick', 'vec2 w_quick(float a, float b) { float s = w_keep(a + b); return w_tidy(s, w_keep(b - w_keep(s - a))); }'],
  ['w_front', 'float w_front(float a) { return uintBitsToFloat(floatBitsToUint(a) & 0xfffff000u); }'],
  ['w_times', `vec2 w_times(float a, float b) {
  float p = w_keep(a * b), a1 = w_front(a), b1 = w_front(b);
  float a2 = w_keep(a - a1), b2 = w_keep(b - b1);
  return w_tidy(p, w_keep(w_keep(w_keep(w_keep(w_keep(a1 * b1) - p) + w_keep(a1 * b2)) + w_keep(a2 * b1)) + w_keep(a2 * b2)));
}`],
  ['w_add', `vec2 w_add(vec2 a, vec2 b) {
  vec2 s = w_two(a.x, b.x), t = w_two(a.y, b.y);
  s = w_quick(s.x, w_keep(s.y + t.x));
  return w_quick(s.x, w_keep(s.y + t.y));
}`],
  ['w_add1', 'vec2 w_add1(vec2 a, float b) { vec2 s = w_two(a.x, b); return w_quick(s.x, w_keep(s.y + a.y)); }'],
  ['w_endless', 'bool w_endless(float x) { return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }'],
  ['w_mul', 'vec2 w_mul(vec2 a, vec2 b) { vec2 p = w_times(a.x, b.x); return w_endless(p.x) ? p : w_quick(p.x, w_keep(p.y + w_keep(w_keep(a.x * b.y) + w_keep(a.y * b.x)))); }'],
  ['w_mul1', 'vec2 w_mul1(vec2 a, float b) { vec2 p = w_times(a.x, b); return w_endless(p.x) ? p : w_quick(p.x, w_keep(p.y + w_keep(a.y * b))); }'],
  ['w_div', `vec2 w_div(vec2 a, vec2 b) {
  float q = w_keep(a.x / b.x);
  if (w_endless(q) || w_endless(b.x)) return vec2(q, 0.0);
  vec2 r = w_add(a, -w_mul1(b, q));
  float p = w_keep(r.x / b.x);
  r = w_add(r, -w_mul1(b, p));
  return w_add1(w_quick(q, p), w_keep(r.x / b.x));
}`],
  ['w_lt', 'bool w_lt(vec2 a, vec2 b) { return a.x < b.x || (a.x == b.x && a.y < b.y); }'],
  ['w_le', 'bool w_le(vec2 a, vec2 b) { return a.x < b.x || (a.x == b.x && a.y <= b.y); }'],
  ['w_eq', 'bool w_eq(vec2 a, vec2 b) { return a.x == b.x && a.y == b.y; }'],
  ['w_min', 'vec2 w_min(vec2 a, vec2 b) { return w_lt(b, a) ? b : a; }'],
  ['w_max', 'vec2 w_max(vec2 a, vec2 b) { return w_lt(a, b) ? b : a; }'],
  ['w_clamp', 'vec2 w_clamp(vec2 x, vec2 low, vec2 high) { return w_min(w_max(x, low), high); }'],
  ['w_abs', 'vec2 w_abs(vec2 a) { return a.x < 0.0 ? -a : a; }'],
  ['w_sign', 'vec2 w_sign(vec2 a) { return vec2(sign(a.x), 0.0); }'],
  ['w_floor', 'vec2 w_floor(vec2 a) { float f = floor(a.x); return f == a.x ? w_quick(f, floor(a.y)) : vec2(f, 0.0); }'],
  ['w_ceil', 'vec2 w_ceil(vec2 a) { return -w_floor(-a); }'],
  ['w_trunc', 'vec2 w_trunc(vec2 a) { return a.x < 0.0 ? -w_floor(-a) : w_floor(a); }'],
  ['w_fract', 'vec2 w_fract(vec2 a) { return w_add(a, -w_floor(a)); }'],
  ['w_round', 'vec2 w_round(vec2 a) { return a.x < 0.0 ? -w_floor(w_add1(-a, 0.5)) : w_floor(w_add1(a, 0.5)); }'],
  ['w_roundEven', `vec2 w_roundEven(vec2 a) {
  vec2 low = w_floor(a);
  if (!w_eq(w_add(a, -low), vec2(0.5, 0.0))) return w_floor(w_add1(a, 0.5));
  vec2 half_ = 0.5 * low;
  return w_eq(w_floor(half_), half_) ? low : w_add1(low, 1.0);
}`],
  ['w_mod', 'vec2 w_mod(vec2 x, vec2 y) { return w_add(x, -w_mul(y, w_floor(w_div(x, y)))); }'],
  ['w_step', 'vec2 w_step(vec2 edge, vec2 x) { return vec2(w_lt(x, edge) ? 0.0 : 1.0, 0.0); }'],
  ['w_mix', 'vec2 w_mix(vec2 a, vec2 b, vec2 t) { return w_add(a, w_mul(w_add(b, -a), t)); }'],
  ['w_smoothstep', `vec2 w_smoothstep(vec2 low, vec2 high, vec2 x) {
  vec2 t = w_clamp(w_div(w_add(x, -low), w_add(high, -low)), vec2(0.0), vec2(1.0, 0.0));
  return w_mul(w_mul(t, t), w_add1(-2.0 * t, 3.0));
}`],
  // Newton's step on the float that the GPU gives, twice, as its last bit may be off.
  ['w_sqrt', `vec2 w_sqrt(vec2 a) {
  if (a.x <= 0.0 || w_endless(a.x)) return vec2(sqrt(a.x), 0.0);
  vec2 x = vec2(w_keep(sqrt(a.x)), 0.0);
  float by = w_keep(0.5 / x.x);
  x = w_add1(x, w_keep(w_add(a, -w_mul(x, x)).x * by));
  return w_add1(x, w_keep(w_add(a, -w_mul(x, x)).x * by));
}`],
  ['w_inversesqrt', 'vec2 w_inversesqrt(vec2 a) { return w_div(vec2(1.0, 0.0), w_sqrt(a)); }'],
  // e to the r, less 1, for a small r: the series for r / 64, and six times (1 + s) squared.
  ['w_grown', `vec2 w_grown(vec2 r) {
  r = 0.015625 * r;
  vec2 s = w_mul(r, ${series('r', [1, 2, 3, 4, 5, 6, 7].map((n) => 1 / factorial(n)))});
  for (int i = 0; i < 6; i++) s = w_add(2.0 * s, w_mul(s, s));
  return s;
}`],
  ['w_exp', `vec2 w_exp(vec2 a) {
  if (a.x > 89.0 || a.x < -104.0 || a.x != a.x) return vec2(a.x < 0.0 ? 0.0 : a.x > 0.0 ? exp(200.0) : a.x, 0.0);
  float k = floor(a.x * 1.44269504 + 0.5);
  vec2 r = w_add1(w_add1(w_add1(a, w_keep(-k * ${sliced(Math.LN2, 14, 3)[0]})), w_keep(-k * ${sliced(Math.LN2, 14, 3)[1]})), w_keep(-k * ${sliced(Math.LN2, 14, 3)[2]}));
  float half_ = floor(0.5 * k);
  return (w_add1(w_grown(r), 1.0) * uintBitsToFloat(uint(int(half_) + 127) << 23)) * uintBitsToFloat(uint(int(k - half_) + 127) << 23);
}`],
  // Newton's step on exp, from the float that the GPU gives.
  ['w_log', `vec2 w_log(vec2 a) {
  if (a.x <= 0.0 || w_endless(a.x)) return vec2(a.x < 0.0 ? uintBitsToFloat(0x7fc00000u) : log(a.x), 0.0);
  vec2 y = vec2(w_keep(log(a.x)), 0.0);
  y = w_add(y, w_add1(w_mul(a, w_exp(-y)), -1.0));
  return w_add(y, w_add1(w_mul(a, w_exp(-y)), -1.0));
}`],
  // A large power first: what is raised to it must be known to more bits than are left in the end.
  ['w_pow', `vec2 w_pow(vec2 x, vec2 y) {
  if (x.x <= 0.0) return vec2(x.x < 0.0 ? uintBitsToFloat(0x7fc00000u) : y.x > 0.0 ? 0.0 : y.x == 0.0 ? 1.0 : 1.0 / x.x, 0.0);
  // A small whole power is multiplied out. So ten squared is a hundred, and not the next number below it.
  if (y.y == 0.0 && floor(y.x) == y.x && abs(y.x) <= 64.0) {
    vec2 all_ = vec2(1.0, 0.0);
    int n = int(abs(y.x));
    for (int i = 0; i < 7; i++) {
      if (n % 2 == 1) all_ = w_mul(all_, x);
      x = w_mul(x, x);
      n = n / 2;
    }
    return y.x < 0.0 ? w_div(vec2(1.0, 0.0), all_) : all_;
  }
  return w_exp(w_mul(y, w_log(x)));
}`],
  // Powers of two are floats, and known without computing.
  ['w_exp2', `vec2 w_exp2(vec2 a) { if (a.y == 0.0 && floor(a.x) == a.x && abs(a.x) < 127.0) return vec2(uintBitsToFloat(uint(int(a.x) + 127) << 23), 0.0); return w_exp(w_mul(a, ${pairOf(Math.LN2)})); }`],
  ['w_log2', `vec2 w_log2(vec2 a) { uint bits = floatBitsToUint(a.x); if (a.y == 0.0 && (bits & 0x7fffffu) == 0u && bits > 0u && bits < 0x7f800000u) return vec2(float(int(bits >> 23)) - 127.0, 0.0); return w_mul(w_log(a), ${pairOf(1 / Math.LN2)}); }`],
  // Sine and cosine of what is left after so many quarter turns.
  ['w_turned', `void w_turned(vec2 a, out vec2 s, out vec2 c) {
  vec2 k = w_floor(w_add1(w_mul(a, ${pairOf(2 / Math.PI)}), 0.5));
  vec2 r = w_add(a, -w_times(k.x, ${QUARTER[0]}));
  if (k.y != 0.0) r = w_add(w_add(r, -w_times(k.y, ${QUARTER[0]})), -w_times(k.y, ${QUARTER[1]}));
  r = w_add(w_add(r, -w_times(k.x, ${QUARTER[1]})), -w_times(k.x, ${QUARTER[2]}));
  // So many turns that not even a pair knows where in the last one it is.
  if (!(abs(r.x) < 1.0)) r = vec2(0.0);
  vec2 q = w_mul(r, r);
  s = w_mul(r, ${series('q', [1, 3, 5, 7, 9, 11, 13, 15].map((n, i) => (i % 2 ? -1 : 1) / factorial(n)))});
  c = ${series('q', [0, 2, 4, 6, 8, 10, 12, 14, 16].map((n, i) => (i % 2 ? -1 : 1) / factorial(n)))};
  vec2 over = k - 4.0 * floor(0.25 * k);
  int quarter = int(over.x + over.y) % 4;
  if (quarter % 2 == 1) { vec2 t = s; s = c; c = -t; }
  if (quarter > 1) { s = -s; c = -c; }
}`],
  ['w_sin', 'vec2 w_sin(vec2 a) { vec2 s, c; if (w_endless(a.x)) return vec2(uintBitsToFloat(0x7fc00000u), 0.0); w_turned(a, s, c); return s; }'],
  ['w_cos', 'vec2 w_cos(vec2 a) { vec2 s, c; if (w_endless(a.x)) return vec2(uintBitsToFloat(0x7fc00000u), 0.0); w_turned(a, s, c); return c; }'],
  ['w_tan', 'vec2 w_tan(vec2 a) { vec2 s, c; if (w_endless(a.x)) return vec2(uintBitsToFloat(0x7fc00000u), 0.0); w_turned(a, s, c); return w_div(s, c); }'],
  // The float that the GPU gives, turned on by the little that is missing. Its sine is what is left across.
  ['w_atan2', `vec2 w_atan2(vec2 y, vec2 x) {
  if (y.x == 0.0) return x.x < 0.0 ? ${pairOf(Math.PI)} : vec2(0.0);
  if (w_endless(x.x) || w_endless(y.x)) return vec2(atan(y.x, x.x), 0.0);
  float size = 1.0 / max(abs(x.x), abs(y.x));
  x = w_mul1(x, size);
  y = w_mul1(y, size);
  vec2 z = vec2(w_keep(atan(y.x, x.x)), 0.0), s, c;
  vec2 far = w_sqrt(w_add(w_mul(x, x), w_mul(y, y)));
  w_turned(z, s, c);
  return w_add(z, w_div(w_add(w_mul(y, c), -w_mul(x, s)), far));
}`],
  ['w_atan', 'vec2 w_atan(vec2 a) { return w_endless(a.x) ? vec2(atan(a.x), 0.0) : w_atan2(a, vec2(1.0, 0.0)); }'],
  ['w_beside', 'vec2 w_beside(vec2 a) { return w_sqrt(w_mul(w_add1(-a, 1.0), w_add1(a, 1.0))); }'],
  ['w_asin', 'vec2 w_asin(vec2 a) { return w_atan2(a, w_beside(a)); }'],
  ['w_acos', 'vec2 w_acos(vec2 a) { return w_atan2(w_beside(a), a); }'],
  ['w_sinh', 'vec2 w_sinh(vec2 a) { if (abs(a.x) < 0.3) { vec2 g = w_grown(a); return 0.5 * w_add(g, w_div(g, w_add1(g, 1.0))); } vec2 e = w_exp(a); return 0.5 * w_add(e, -w_div(vec2(1.0, 0.0), e)); }'],
  ['w_cosh', 'vec2 w_cosh(vec2 a) { vec2 e = w_exp(w_abs(a)); return 0.5 * w_add(e, w_div(vec2(1.0, 0.0), e)); }'],
  ['w_tanh', 'vec2 w_tanh(vec2 a) { return abs(a.x) > 40.0 ? vec2(sign(a.x), 0.0) : w_div(w_sinh(a), w_cosh(a)); }'],
  ['w_asinh', 'vec2 w_asinh(vec2 a) { vec2 x = w_abs(a), y = w_log(w_add(x, w_sqrt(w_add1(w_mul(x, x), 1.0)))); return a.x < 0.0 ? -y : y; }'],
  ['w_acosh', 'vec2 w_acosh(vec2 a) { return w_log(w_add(a, w_sqrt(w_add1(w_mul(a, a), -1.0)))); }'],
  ['w_atanh', 'vec2 w_atanh(vec2 a) { return 0.5 * w_log(w_div(w_add1(a, 1.0), w_add1(-a, 1.0))); }'],
  ['w_radians', `vec2 w_radians(vec2 a) { return w_mul(a, ${pairOf(Math.PI / 180)}); }`],
  ['w_degrees', `vec2 w_degrees(vec2 a) { return w_mul(a, ${pairOf(180 / Math.PI)}); }`],
  // Whole numbers of 32 bits do not fit into one float, but into two.
  ['w_int', 'vec2 w_int(int a) { return w_quick(float(a >> 16) * 65536.0, float(a & 65535)); }'],
  ['w_uint', 'vec2 w_uint(uint a) { return w_quick(float(a >> 16u) * 65536.0, float(a & 65535u)); }'],
  ['w_toint', 'int w_toint(vec2 a) { a = w_clamp(w_trunc(a), vec2(-2147483648.0, 0.0), vec2(2147483648.0, -1.0)); vec2 h = w_floor(a / 65536.0); return int(h.x) * 65536 + int(w_add(a, -65536.0 * h).x); }'],
  ['w_touint', 'uint w_touint(vec2 a) { a = w_clamp(w_trunc(a), vec2(0.0), vec2(4294967296.0, -1.0)); vec2 h = w_floor(a / 65536.0); return uint(h.x) * 65536u + uint(w_add(a, -65536.0 * h).x); }'],
];
const known = new Map(PAIRS);

/** The arithmetic that a text needs, and no more: a driver has to compile it all. */
export function pairsFor(text: string): string {
  const needed = new Set<string>();
  const visit = (part: string) => {
    for (const [name] of part.matchAll(/\bw_\w+/g)) {
      if (!known.has(name) || needed.has(name)) continue;
      needed.add(name);
      visit(known.get(name)!);
    }
  };
  visit(text);
  return PAIRS.filter(([name]) => needed.has(name)).map(([, each]) => each).join('\n');
}
