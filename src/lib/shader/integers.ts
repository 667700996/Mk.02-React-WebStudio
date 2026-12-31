/**
 * # Floating point from whole numbers
 *
 * A GPU may round a sum its own way, and its compiler may put one sum in another's place: both
 * languages allow it. About whole numbers there is nothing to decide. So here is the arithmetic of
 * 32-bit floats once more, out of shifts, sums and products of `uint`: a float is taken apart into its
 * sign, its exponent and its 24 digits, and the result is put together again, rounded to the nearest,
 * ties to the even digit, as IEEE 754 has it. Zeros, subnormals, infinities and NaN are included, and
 * a test holds each function against the processor's own.
 *
 * It is a shader like any other, read by the same front end. `exact.ts` puts calls to it in place of
 * every operation on floats.
 */

import { bitsOf, EXP, TURN } from './elementary.ts';

const word = (value: number) => `${bitsOf(Math.fround(value))}u`;
/** The language has no loops, so what is to be done again is written again. */
const again = (times: number, step: string) => Array<string>(times).fill(step).join('\n  ');
const polynomial = (variable: string, terms: readonly number[]) =>
  [`uint sum = ${word(terms[0])};`, ...terms.slice(1).map((term) => `sum = add(mul(sum, ${variable}), ${word(term)});`)].join('\n  ');
const reduced = (steps: readonly number[]) => steps.reduce((left, step) => `add(${left}, mul(count, ${word(step)}))`, 'x');

// In the text below: 2147483648 is the sign bit, 2139095040 infinity, 2143289344 NaN, 8388608 the
// digit that a float leaves out, and 8388607 the 23 that it holds.
export const wholeNumbers = /* glsl */ `#version 300 es
in vec4 given;
out vec4 result;

// How far a number of up to 27 bits must move left until the first of them is set.
uint lead(uint t) {
  uint k = uint(t < 2048u) << 4u;
  t = t << k;
  uint z = uint(t < 524288u) << 3u; t = t << z; k = k + z;
  z = uint(t < 8388608u) << 2u; t = t << z; k = k + z;
  z = uint(t < 33554432u) << 1u; t = t << z; k = k + z;
  return k + uint(t < 67108864u);
}
// Puts a result together: 24 digits, and 24 more to round by. The exponent counts from 1024, so that it is never
// negative; too large a number becomes infinite, and too small a one loses digits and is rounded only then.
uint finish(uint sign, uint g, uint m, uint rest) {
  if (g >= 1279u) { return sign | 2139095040u; }
  if (g < 1025u) {
    uint r = 1025u - g;
    if (r > 24u) { return sign; }
    uint low = (1u << r) - 1u;
    rest = ((m << (24u - r)) & 16777215u) | (rest >> r) | uint((rest & low) != 0u);
    m = m >> r;
    g = 1025u;
  }
  return sign | (m + ((rest + (m & 1u) + 8388607u) >> 24u) + ((g - 1025u) << 23u));
}
uint add(uint a, uint b) {
  // The larger one first. The smaller one is moved to its scale, with three digits more: two and "something was lost".
  uint swap = (a ^ b) & (0u - uint((a & 2147483647u) < (b & 2147483647u)));
  uint big = a ^ swap;
  uint small = b ^ swap;
  uint e = (big >> 23u) & 255u;
  uint f = (small >> 23u) & 255u;
  if (e == 255u) {
    if ((big & 2147483647u) > 2139095040u || (f == 255u && big != small)) { return 2143289344u; }
    return big;
  }
  uint normal = uint(e != 0u);
  uint other = uint(f != 0u);
  uint m = ((big & 8388607u) | (normal << 23u)) << 3u;
  uint n = ((small & 8388607u) | (other << 23u)) << 3u;
  e = e + 1u - normal;
  uint d = e - (f + 1u - other);
  d = d | (0u - uint(d > 31u));
  d = d & 31u;
  uint kept = n >> d;
  kept = kept | uint((kept << d) != n);
  uint minus = 0u - ((big ^ small) >> 31u);
  uint sum = m + ((kept ^ minus) - minus);
  if (sum == 0u) { return big & small & 2147483648u; }
  uint carry = sum >> 27u;
  sum = (sum >> carry) | (sum & carry);
  e = e + carry;
  uint k = lead(sum);
  uint room = e - 1u;
  k = k + ((room - k) & (0u - uint(k > room)));
  sum = sum << k;
  uint last = (sum >> 3u) & 1u;
  uint field = (sum >> 3u) + (((sum & 7u) + last + 3u) >> 3u) + ((e - k - 1u) << 23u);
  if (field > 2139095040u) { field = 2139095040u; }
  return (big & 2147483648u) | field;
}
// 24 digits times 24 are 48, more than a word holds: so each is halved, and four small products make a large one.
uint mul(uint a, uint b) {
  uint sign = (a ^ b) & 2147483648u;
  uint e = (a >> 23u) & 255u;
  uint f = (b >> 23u) & 255u;
  uint m = a & 8388607u;
  uint n = b & 8388607u;
  if (e - 1u >= 254u || f - 1u >= 254u) {
    // Zeros, subnormal numbers, infinity and NaN.
    uint x = a & 2147483647u;
    uint y = b & 2147483647u;
    uint large = x + ((y - x) & (0u - uint(y > x)));
    if (large > 2139095040u || (large == 2139095040u && (x == 0u || y == 0u))) { return 2143289344u; }
    if (large == 2139095040u) { return sign | large; }
    if (x == 0u || y == 0u) { return sign; }
    uint k = lead((m + ((n - m) & (0u - uint(f == 0u)))) << 3u);
    if (e == 0u) { m = m << k; e = 1u - k; } else { n = n << k; f = 1u - k; }
    m = m & 8388607u;
    n = n & 8388607u;
  }
  uint mh = (m >> 12u) | 2048u;
  uint ml = m & 4095u;
  uint nh = (n >> 12u) | 2048u;
  uint nl = n & 4095u;
  uint mid = mh * nl + ml * nh;
  uint low = ml * nl + ((mid & 4095u) << 12u);
  uint top = mh * nh + (mid >> 12u) + (low >> 24u);
  low = low & 16777215u;
  uint u = (top >> 23u) ^ 1u;
  top = (top << u) | ((low >> 23u) & u);
  low = (low << u) & 16777215u;
  uint g = e + f - u - 127u;
  if (g >= 254u) { return finish(sign, g + 1025u, top, low); }
  return sign | (top + ((low + (top & 1u) + 8388607u) >> 24u) + (g << 23u));
}
// Long division, one binary digit at a time.
uint div(uint a, uint b) {
  uint sign = (a ^ b) & 2147483648u;
  uint x = a & 2147483647u;
  uint y = b & 2147483647u;
  if (x > 2139095040u || y > 2139095040u || (x == y && (x == 0u || x == 2139095040u))) { return 2143289344u; }
  if (x == 2139095040u || y == 0u) { return sign | 2139095040u; }
  if (x == 0u || y == 2139095040u) { return sign; }
  uint e = x >> 23u;
  uint f = y >> 23u;
  uint m = x & 8388607u;
  uint n = y & 8388607u;
  if (e == 0u) { uint k = lead(m << 3u); m = m << k; e = 1u - k; } else { m = m | 8388608u; }
  if (f == 0u) { uint k = lead(n << 3u); n = n << k; f = 1u - k; } else { n = n | 8388608u; }
  uint less = uint(m < n);
  m = (m << less) - n;
  uint q = 1u;
  uint bit = 0u;
  ${again(25, 'm = m << 1u; bit = uint(m >= n); m = m - (n & (0u - bit)); q = (q << 1u) | bit;')}
  return finish(sign, e - f - less + 1151u, q >> 2u, ((q & 3u) << 22u) | uint(m != 0u));
}
// The square root by hand, as schools once taught it: two digits down, one digit out.
uint root(uint a) {
  if ((a & 2147483647u) == 0u || a == 2139095040u) { return a; }
  if (a > 2139095040u) { return 2143289344u; }
  uint e = a >> 23u;
  uint m = a & 8388607u;
  if (e == 0u) { uint k = lead(m << 3u); m = m << k; e = 1u - k; } else { m = m | 8388608u; }
  e = e + 897u;
  uint w = m << (7u + (e & 1u));
  uint q = 0u;
  uint rem = 0u;
  uint bit = 0u;
  uint trial = 0u;
  ${again(25, 'rem = (rem << 2u) | (w >> 30u); w = w << 2u; trial = (q << 2u) | 1u; bit = uint(rem >= trial); rem = rem - (trial & (0u - bit)); q = (q << 1u) | bit;')}
  return finish(0u, (e >> 1u) + 639u, q >> 1u, ((q & 1u) << 23u) | uint(rem != 0u));
}
// The largest whole number that is not above it.
uint down(uint a) {
  uint e = (a >> 23u) & 255u;
  if (e >= 150u) { return a; }
  uint sign = a & 2147483648u;
  if (e < 127u) { return sign | ((0u - uint(a > 2147483648u)) & 1065353216u); }
  uint part = (1u << (150u - e)) - 1u;
  return (a + (part & (0u - (sign >> 31u)))) & (4294967295u ^ part);
}
bool number(uint a) { return (a & 2147483647u) <= 2139095040u; }
// Floats in their order as whole numbers: the negative ones run backwards.
uint rank(uint a) { return a ^ ((0u - (a >> 31u)) | 2147483648u); }
bool below(uint a, uint b) { return rank(a) < rank(b) && ((a | b) & 2147483647u) != 0u && number(a) && number(b); }
bool same(uint a, uint b) { return (a == b || ((a | b) & 2147483647u) == 0u) && number(a) && number(b); }
uint least(uint a, uint b) {
  if (!number(a) || !number(b)) { return 2143289344u; }
  return a ^ ((a ^ b) & (0u - uint(rank(b) < rank(a))));
}
uint most(uint a, uint b) {
  if (!number(a) || !number(b)) { return 2143289344u; }
  return a ^ ((a ^ b) & (0u - uint(rank(b) > rank(a))));
}
uint fromUint(uint t) {
  if (t == 0u) { return 0u; }
  uint k = uint(t < 65536u) << 4u; t = t << k;
  uint z = uint(t < 16777216u) << 3u; t = t << z; k = k + z;
  z = uint(t < 268435456u) << 2u; t = t << z; k = k + z;
  z = uint(t < 1073741824u) << 1u; t = t << z; k = k + z;
  z = uint(t < 2147483648u); t = t << z; k = k + z;
  return finish(0u, 1182u - k, t >> 8u, (t & 255u) << 16u);
}
uint fromInt(int v) {
  uint t = uint(v);
  uint minus = 0u - (t >> 31u);
  return fromUint((t ^ minus) - minus) | (minus & 2147483648u);
}
uint toUint(uint a) {
  uint e = a >> 23u;
  if (e < 127u || a > 2139095040u) { return 0u; }
  if (e >= 159u) { return 4294967040u; }
  uint m = (a & 8388607u) | 8388608u;
  if (e < 150u) { return m >> (150u - e); }
  return m << (e - 150u);
}
int toInt(uint a) {
  uint x = a & 2147483647u;
  if (x > 2139095040u) { return 0; }
  uint t = toUint(x);
  uint minus = 0u - (a >> 31u);
  if (t >= 2147483648u) { t = 2147483520u + (minus & 128u); }
  return int((t ^ minus) - minus);
}

// The functions of elementary.ts, rounding for rounding.
uint power(uint a) {
  uint x = least(most(a, ${word(EXP.low)}), ${word(EXP.high)});
  uint count = down(add(mul(x, ${word(EXP.perStep)}), ${word(0.5)}));
  uint r = ${reduced(EXP.steps)};
  ${polynomial('r', EXP.terms)}
  if (!number(a)) { return a; }
  return finish(0u, (sum >> 23u) + uint(toInt(count) + 1024), (sum & 8388607u) | 8388608u, 0u);
}
uint turned(uint x, uint quarters) {
  uint count = down(add(mul(x, ${word(TURN.perStep)}), ${word(0.5)}));
  uint r = ${reduced(TURN.steps)};
  uint square = mul(r, r);
  uint quarter = toUint(add(count, mul(down(mul(count, ${word(0.25)})), ${word(-4)}))) + quarters;
  uint value = 0u;
  if ((quarter & 1u) == 1u) {
    ${polynomial('square', TURN.cosine)}
    value = add(mul(sum, square), ${word(1)});
  } else {
    ${polynomial('square', TURN.sine)}
    value = add(mul(mul(sum, square), r), r);
  }
  return least(most(value ^ ((quarter & 2u) << 30u), ${word(-1)}), ${word(1)});
}
uint sine(uint x) { return turned(x, 0u); }
uint cosine(uint x) { return turned(x, 1u); }

void main() { result = given; }
`;
