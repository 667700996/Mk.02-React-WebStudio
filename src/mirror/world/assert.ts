/**
 * # What a test may claim
 *
 * Stands in for `node:assert/strict` where tests are run by the machine of this site, and is run by it like everything else. It has what
 * the tests of this repository ask for, and is held against the original.
 */

export class AssertionError extends Error {
  readonly actual: unknown;
  readonly expected: unknown;
  constructor(message: string, actual?: unknown, expected?: unknown) {
    super(message);
    this.name = 'AssertionError';
    this.actual = actual;
    this.expected = expected;
  }
}

type Message = string | Error | undefined;
type Expected = RegExp | ((error: unknown) => unknown) | Record<string, unknown>;

function complain(message: Message, usual: string, actual?: unknown, expected?: unknown): never {
  if (message instanceof Error) throw message;
  throw new AssertionError(message ?? usual, actual, expected);
}

/** A value in a few words. */
function brief(value: unknown, depth = 0): string {
  if (typeof value === 'string') return JSON.stringify(value.length > 200 ? `${value.slice(0, 200)}…` : value);
  if (typeof value === 'bigint') return `${value}n`;
  if (Object.is(value, -0)) return '-0';
  if (typeof value === 'function') return `function ${value.name}`;
  if (typeof value !== 'object' || value === null) return String(value);
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (depth > 2) return '…';
  const parts = Object.entries(value).slice(0, 12).map(([key, each]) => (Array.isArray(value) ? brief(each, depth + 1) : `${key}: ${brief(each, depth + 1)}`));
  const more = Object.keys(value).length > 12 ? ', …' : '';
  return Array.isArray(value) ? `[${parts.join(', ')}${more}]` : `{ ${parts.join(', ')}${more} }`;
}

const SIMPLE = [Number, String, Boolean, BigInt, Symbol] as const;
const own = (value: object) => Reflect.ownKeys(value).filter((key) => Object.prototype.propertyIsEnumerable.call(value, key));

/** Whether two values are made the same way, down to their last part. `met`: pairs that are being compared already. */
function isSame(a: unknown, b: unknown, met: [unknown, unknown][]): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return Object.is(a, b);
  if (a === b || met.some(([one, other]) => one === a && other === b)) return true;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const within: [unknown, unknown][] = [...met, [a, b]];
  const same = (one: unknown, other: unknown) => isSame(one, other, within);
  if (a instanceof Date && !Object.is(a.getTime(), (b as Date).getTime())) return false;
  if (a instanceof RegExp && (String(a) !== String(b) || a.lastIndex !== (b as RegExp).lastIndex)) return false;
  if (a instanceof Error && (a.name !== (b as Error).name || a.message !== (b as Error).message || !same(a.cause, (b as Error).cause))) return false;
  if (SIMPLE.some((kind) => a instanceof kind) && !Object.is(a.valueOf(), b.valueOf())) return false;
  if (a instanceof Map && !isSameMap(a, b as Map<unknown, unknown>, same)) return false;
  if (a instanceof Set && !isSameSet(a, b as Set<unknown>, same)) return false;
  if ((Array.isArray(a) || ArrayBuffer.isView(a)) && (a as unknown[]).length !== (b as unknown[]).length) return false;
  const keys = own(a);
  return keys.length === own(b).length && keys.every((key) => Object.prototype.propertyIsEnumerable.call(b, key) && same(a[key as never], b[key as never]));
}

/** Each of them needs a partner of its own, as many may look alike without being the same. */
function isSameSet(a: Set<unknown>, b: Set<unknown>, same: (one: unknown, other: unknown) => boolean): boolean {
  if (a.size !== b.size) return false;
  const left = [...b].filter((value) => !a.has(value));
  return [...a].every((value) => {
    if (b.has(value)) return true;
    const at = typeof value === 'object' ? left.findIndex((other) => same(value, other)) : -1;
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  });
}
function isSameMap(a: Map<unknown, unknown>, b: Map<unknown, unknown>, same: (one: unknown, other: unknown) => boolean): boolean {
  if (a.size !== b.size) return false;
  const left = [...b].filter(([key]) => !a.has(key));
  return [...a].every(([key, value]) => {
    if (b.has(key)) return same(value, b.get(key));
    const at = typeof key === 'object' ? left.findIndex(([other, its]) => same(key, other) && same(value, its)) : -1;
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  });
}

function ok(value: unknown, message?: Message): asserts value {
  if (!value) complain(message, `${brief(value)} should be true`, value, true);
}

/** Whether what was thrown is what was expected. */
function fits(error: unknown, expected: Expected | undefined, message: Message) {
  if (expected === undefined) return;
  if (expected instanceof RegExp) {
    if (!expected.test(String(error))) complain(message, `${brief(error)} does not match ${expected}`, error, expected);
  } else if (typeof expected !== 'function') {
    for (const key of own(expected)) {
      const [is, wanted] = [(error as Record<PropertyKey, unknown>)[key], expected[key as string]];
      const good = wanted instanceof RegExp && typeof is === 'string' ? wanted.test(is) : isSame(is, wanted, []);
      if (!good) complain(message, `${String(key)} is ${brief(is)} and not ${brief(wanted)}`, error, expected);
    }
  } else if (expected.prototype !== undefined && error instanceof expected) return;
  else if (Object.prototype.isPrototypeOf.call(Error, expected)) throw error;
  else if (expected.call({}, error) !== true) complain(message, `${brief(error)} was not what was expected`, error, expected);
}

/** `throws(run, message)` has no expectation but a message. */
const sorted = (expected: Expected | string | undefined, message: Message) =>
  (typeof expected === 'string' ? ([undefined, expected] as const) : ([expected, message] as const));

export default Object.assign(ok, {
  ok,
  equal(actual: unknown, expected: unknown, message?: Message) {
    if (!Object.is(actual, expected)) complain(message, `${brief(actual)} is not ${brief(expected)}`, actual, expected);
  },
  notEqual(actual: unknown, expected: unknown, message?: Message) {
    if (Object.is(actual, expected)) complain(message, `${brief(actual)} should be something else`, actual, expected);
  },
  deepEqual(actual: unknown, expected: unknown, message?: Message) {
    if (!isSame(actual, expected, [])) complain(message, `${brief(actual)} is not made like ${brief(expected)}`, actual, expected);
  },
  notDeepEqual(actual: unknown, expected: unknown, message?: Message) {
    if (isSame(actual, expected, [])) complain(message, `${brief(actual)} should be made otherwise`, actual, expected);
  },
  match(text: string, pattern: RegExp, message?: Message) {
    if (typeof text !== 'string' || !pattern.test(text)) complain(message, `${brief(text)} does not match ${pattern}`, text, pattern);
  },
  doesNotMatch(text: string, pattern: RegExp, message?: Message) {
    if (typeof text !== 'string' || pattern.test(text)) complain(message, `${brief(text)} should not match ${pattern}`, text, pattern);
  },
  fail(message?: Message): never {
    return complain(message, 'This should not be reached');
  },
  throws(run: () => unknown, expected?: Expected | string, message?: Message) {
    const [wanted, said] = sorted(expected, message);
    try {
      run();
    } catch (error) {
      return fits(error, wanted, said);
    }
    complain(said, 'Nothing was thrown');
  },
  doesNotThrow(run: () => unknown, message?: Message) {
    try {
      run();
    } catch (error) {
      complain(message, `${brief(error)} was thrown`, error);
    }
  },
  async rejects(from: Promise<unknown> | (() => Promise<unknown>), expected?: Expected | string, message?: Message) {
    const [wanted, said] = sorted(expected, message);
    try {
      await (typeof from === 'function' ? from() : from);
    } catch (error) {
      return fits(error, wanted, said);
    }
    complain(said, 'Nothing was thrown');
  },
});
