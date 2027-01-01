/**
 * # Tests, one after the other
 *
 * Stands in for `node:test` where tests are run by the machine of this site. Each waits for the one before it, and what comes of it is
 * told to whoever started the program.
 */

/** Given by the machine: a name, what was thrown or null, and what the test said on the way. */
declare const report: (name: string, failure: { thrown: unknown } | null, notes: string) => void;

/** The only one that is to be run, by its name. Without one all of them are. */
declare const chosen: string | undefined;

type Context = {
  name: string;
  after(run: () => unknown): void;
  diagnostic(note: string): void;
  /** Puts another function in the place of one, until the test is over. */
  mock: { method(on: object, name: string, run: (...args: never[]) => unknown): void };
};
type Run = (context: Context) => unknown;

let last: Promise<void> = Promise.resolve();

async function one(name: string, run: Run) {
  const after: (() => unknown)[] = [];
  const notes: string[] = [];
  let failure: { thrown: unknown } | null = null;
  try {
    await run({
      name,
      after: (each) => void after.push(each),
      diagnostic: (note) => void notes.push(note),
      mock: {
        method(on, which, instead) {
          const before = Object.getOwnPropertyDescriptor(on, which)!;
          Object.defineProperty(on, which, { ...before, value: instead });
          after.push(() => Object.defineProperty(on, which, before));
        },
      },
    });
  } catch (thrown) {
    failure = { thrown };
  }
  for (const each of after) await each();
  report(name, failure, notes.join('\n'));
}

export default function test(name: string, options: object | Run, run?: Run): Promise<void> {
  if (typeof chosen === 'string' && name !== chosen) return last;
  last = last.then(() => one(name, run ?? (options as Run)));
  return last;
}
