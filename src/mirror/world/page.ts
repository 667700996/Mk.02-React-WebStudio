/**
 * # What a page gives to its programs
 *
 * Events, the questions in an address, and copies of whole objects are not part of the language. Browsers and Node.js bring them along, so
 * the machine of this site has to as well. They are written in the language itself and run like everything else, and are held against the
 * originals.
 */

type Listener = ((event: Event) => unknown) | { handleEvent(event: Event): unknown };
type Options = boolean | { once?: boolean; capture?: boolean };
type Entry = { type: string; listener: Listener; once: boolean; capture: boolean };

const isCapture = (options: Options = false) => (typeof options === 'object' ? options.capture === true : options);

export class Event {
  readonly type: string;
  readonly cancelable: boolean;
  target: EventTarget | null = null;
  defaultPrevented = false;
  /** Whether nobody else is to hear of it. */
  isOver = false;
  constructor(type: string, { cancelable = false }: { cancelable?: boolean } = {}) {
    this.type = String(type);
    this.cancelable = cancelable;
  }
  preventDefault() {
    if (this.cancelable) this.defaultPrevented = true;
  }
  stopImmediatePropagation() {
    this.isOver = true;
  }
}

export class EventTarget {
  #entries: Entry[] = [];

  addEventListener(type: string, listener: Listener | null, options?: Options) {
    const capture = isCapture(options);
    if (!listener || this.#entries.some((each) => each.type === type && each.listener === listener && each.capture === capture)) return;
    this.#entries.push({ type, listener, capture, once: typeof options === 'object' && options.once === true });
  }
  removeEventListener(type: string, listener: Listener | null, options?: Options) {
    this.#entries = this.#entries.filter((each) => each.type !== type || each.listener !== listener || each.capture !== isCapture(options));
  }
  /** Those who come while it is being told do not hear it, and those who leave do not either. */
  dispatchEvent(event: Event): boolean {
    event.target = this;
    for (const each of this.#entries.filter(({ type }) => type === event.type)) {
      if (event.isOver) break;
      if (!this.#entries.includes(each)) continue;
      if (each.once) this.#entries.splice(this.#entries.indexOf(each), 1);
      if (typeof each.listener === 'function') each.listener.call(this, event);
      else each.listener.handleEvent(event);
    }
    return !event.defaultPrevented;
  }
}

/** As a form spells it: a space is a plus, and only letters, digits and four signs stand for themselves. */
const spelled = (text: string) =>
  encodeURIComponent(text).replace(/[!'()~]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`).replace(/%20/g, '+');

/** What bytes mean as UTF-8. Of a letter that is not whole as much is taken as could still become one, and for that a sign of its own is put. */
function decoded(bytes: readonly number[]): string {
  let text = '';
  for (let i = 0; i < bytes.length; ) {
    const first = bytes[i++];
    const more = first < 0x80 ? 0 : first < 0xc2 ? -1 : first < 0xe0 ? 1 : first < 0xf0 ? 2 : first < 0xf5 ? 3 : -1;
    // After a few first bytes not every second one is possible: it would be a longer way to write a shorter letter, or no letter at all.
    let [least, most] = [first === 0xe0 ? 0xa0 : first === 0xf0 ? 0x90 : 0x80, first === 0xed ? 0x9f : first === 0xf4 ? 0x8f : 0xbf];
    let letter = more > 0 ? first & (0x3f >> more) : first;
    let left = more;
    for (; left > 0 && bytes[i] >= least && bytes[i] <= most; left--) {
      letter = letter * 64 + (bytes[i++] & 0x3f);
      [least, most] = [0x80, 0xbf];
    }
    text += String.fromCodePoint(left === 0 ? letter : 0xfffd);
  }
  return text;
}

const read = (text: string) =>
  text.replace(/\+/g, ' ').replace(/(?:%[\da-f]{2})+/gi, (bytes) => decoded(bytes.slice(1).split('%').map((byte) => parseInt(byte, 16))));

export class URLSearchParams {
  #pairs: [string, string][];

  constructor(from: string | Iterable<readonly string[]> | Record<string, string> = '') {
    if (typeof from === 'string') {
      const parts = from.replace(/^\?/, '').split('&').filter(Boolean);
      this.#pairs = parts.map((part) => {
        const at = part.indexOf('=');
        return at < 0 ? [read(part), ''] : [read(part.slice(0, at)), read(part.slice(at + 1))];
      });
    } else {
      const pairs = Symbol.iterator in from ? [...(from as Iterable<readonly string[]>)] : Object.entries(from);
      this.#pairs = pairs.map(([name, value]) => [String(name), String(value)]);
    }
  }
  get size() {
    return this.#pairs.length;
  }
  get(name: string): string | null {
    return this.#pairs.find(([each]) => each === name)?.[1] ?? null;
  }
  getAll(name: string): string[] {
    return this.#pairs.filter(([each]) => each === name).map(([, value]) => value);
  }
  has(name: string): boolean {
    return this.#pairs.some(([each]) => each === name);
  }
  append(name: string, value: string) {
    this.#pairs.push([String(name), String(value)]);
  }
  delete(name: string) {
    this.#pairs = this.#pairs.filter(([each]) => each !== name);
  }
  /** The first of this name gets the value, and the others go. */
  set(name: string, value: string) {
    const first = this.#pairs.find(([each]) => each === name);
    if (!first) return this.append(name, value);
    first[1] = String(value);
    this.#pairs = this.#pairs.filter((each) => each === first || each[0] !== name);
  }
  sort() {
    this.#pairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  }
  entries = () => this.#pairs.map(([name, value]): [string, string] => [name, value]).values();
  keys = () => this.#pairs.map(([name]) => name).values();
  values = () => this.#pairs.map(([, value]) => value).values();
  [Symbol.iterator]() {
    return this.entries();
  }
  forEach(visit: (value: string, name: string, all: URLSearchParams) => void) {
    for (const [name, value] of this.#pairs) visit(value, name, this);
  }
  toString(): string {
    return this.#pairs.map(([name, value]) => `${spelled(name)}=${spelled(value)}`).join('&');
  }
}

type Row = { slice(): object };

/** A copy that shares nothing with what it was made from, and in which the same things are the same again. */
export function structuredClone<T>(value: T): T {
  const made = new Map<unknown, unknown>();
  const keep = <Made>(from: unknown, to: Made): Made => {
    made.set(from, to);
    return to;
  };
  function copy(one: unknown): unknown {
    if (typeof one === 'function' || typeof one === 'symbol') throw new TypeError(`${String(one)} could not be cloned.`);
    if (typeof one !== 'object' || one === null) return one;
    if (made.has(one)) return made.get(one);
    if (Array.isArray(one)) {
      const list = keep(one, new Array<unknown>(one.length));
      for (const key of Object.keys(one)) list[key as never] = copy(one[key as never]) as never;
      return list;
    }
    if (one instanceof Date) return keep(one, new Date(one.getTime()));
    if (one instanceof RegExp) return keep(one, new RegExp(one.source, one.flags));
    if (one instanceof ArrayBuffer || (ArrayBuffer.isView(one) && 'slice' in one)) return keep(one, (one as unknown as Row).slice());
    if (one instanceof Map) {
      const map = keep(one, new Map());
      for (const [key, held] of one) map.set(copy(key), copy(held));
      return map;
    }
    if (one instanceof Set) {
      const set = keep(one, new Set());
      for (const each of one) set.add(copy(each));
      return set;
    }
    const plain = keep(one, {} as Record<string, unknown>);
    for (const key of Object.keys(one)) plain[key] = copy((one as Record<string, unknown>)[key]);
    return plain;
  }
  return copy(value) as T;
}
