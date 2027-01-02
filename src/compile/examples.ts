/**
 * # Functions to begin with
 *
 * Each of them shows another thing that an optimiser does, and two bring a rule along that looks right and is not.
 */

import type { NumberType } from './language/syntax.ts';

export type Example = {
  name: string;
  /** What to look at, and what to change. */
  about: string;
  text: string;
  /** Numbers to run it with, as they are read. */
  inputs: readonly bigint[];
  /** A rule of the visitor that comes along with it. */
  rule?: string;
};

export const EXAMPLES: readonly Example[] = [
  {
    name: 'A picture',
    about: 'Every point of a picture gets one of sixteen shades. As it is written there are two multiplications too many for each point, and two divisions. Watch what moves out of the inner loop.',
    text: `// The shades of a picture, added up.
fn shades(wide: u32, high: u32, light: u32) -> u32 {
  var sum = 0;
  for y in 0..high {
    for x in 0..wide {
      let at = y * wide + x;
      sum += at * (light * 12) / 10 % 16;
    }
  }
  return sum;
}
`,
    inputs: [16n, 9n, 7n],
  },
  {
    name: 'A power',
    about: 'Squares again and again, and takes along what it needs. Nobody knows how often the loop goes round, and still each step is proven for every number there is.',
    text: `fn power(x: u32, n: u32) -> u32 {
  var out = 1;
  var base = x;
  var left = n;
  while left != 0 {
    if left % 2 == 1 { out *= base; }
    base *= base;
    left /= 2;
  }
  return out;
}
`,
    inputs: [3n, 1000n],
  },
  {
    name: 'A check sum',
    about: 'By such sums a network card notices that something went wrong on the way. This is the one for a single letter. The loop has eight rounds, whatever goes in. So it need not be a loop.',
    text: `// CRC-32 of one letter. An A has the number 65.
fn crc(letter: u32) -> u32 {
  var c = ~letter;
  for i in 0..8 {
    if c & 1 != 0 { c = (c >> 1) ^ 0xedb88320; }
    else { c >>= 1; }
  }
  return ~c;
}
`,
    inputs: [65n],
  },
  {
    name: 'A weekday',
    about: 'Which day of the week it is, with 0 for Sunday. A division is the slowest thing that a processor does with whole numbers, and there are six. At the end there is none left, and the answer is the same below zero as well.',
    text: `fn mod(a: i32, b: i32) -> i32 {
  let r = a % b;
  return if r < 0 { r + b } else { r };
}

fn weekday(year: i32, month: i32, day: i32) -> i32 {
  let a = (14 - month) / 12;
  let y = year - a;
  let m = month + 12 * a - 2;
  return mod(day + y + y / 4 - y / 100 + y / 400
           + 31 * m / 12, 7);
}
`,
    inputs: [1969n, 7n, 20n],
  },
  {
    name: 'Digits',
    about: 'The sum of the digits of a number. There is a division and a rest in every round, and they ask for the same thing. In the end two multiplications do for both, and nothing is divided any more.',
    text: `fn digits(n: u32) -> u32 {
  var sum = 0;
  var left = n;
  while left > 0 {
    sum += left % 10;
    left /= 10;
  }
  return sum;
}
`,
    inputs: [987654321n],
  },
  {
    name: 'Half of it',
    about: 'The rule below the text says that halving is the same as moving all bits down by one. Many have believed it. Look at which numbers it is true for, and then write u32 for i32.',
    text: `fn middle(from: i32, to: i32) -> i32 {
  return from + (to - from) / 2;
}
`,
    inputs: [10n, 3n],
    rule: 'x / 2 => x >> 1',
  },
  {
    name: 'There and back',
    about: 'What is multiplied by three and then divided by three is what it was. Or is it? With every number that fits three times into 32 bits it is.',
    text: `fn there(x: u32) -> u32 {
  let all = x * 3;
  return all / 3;
}
`,
    inputs: [14n],
    rule: 'x * 3 / 3 => x',
  },
];

/** Rules to try. Some are true for every type, some for none. */
export const RULES: readonly string[] = [
  'x / 2 => x >> 1',
  'x + 1 > x => true',
  '(x & y) * 2 + (x ^ y) => x + y',
  '~x + 1 => -x',
  'x * x % 2 => x % 2',
  'x % C => x & (C - 1) if popcount(C) == 1',
  'x / C * C + x % C => x if C != 0',
];

/** Types in the order in which a rule is tried for them. */
export const TYPES: readonly NumberType[] = ['i32', 'u32', 'i64', 'u64'];
