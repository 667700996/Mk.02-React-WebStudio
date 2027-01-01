/**
 * Random programs that know what each of their names means. Everything that a block will give out is settled before its first word is
 * written, and a name is only ever written for something that can be seen from there. So the answers are there before any program has read
 * the text. There are only six names for everything, values and types alike, which makes them hide each other all the time.
 */

import type { Gen } from '../support/property.ts';

/** `names`: every name in the order of the text, and where its declaration begins: -1 for one from outside. */
export type Made = { text: string; names: [at: number, means: number][] };

type Thing = { name: string; at: number };
type Room = {
  outer: Room | null;
  values: Map<string, Thing>;
  types: Map<string, Thing>;
  /** What `var` can name here, in the body of a function. */
  vars: Thing[] | null;
  /** Names that it must not give out. */
  avoid: ReadonlySet<string>;
};
type Space = 'values' | 'types';

const NAMES = ['a', 'b', 'c', 'd', 'e', 'f'];

export const program: Gen<Made> = (random) => {
  let text = '';
  let room: Room | null = null;
  const marks: [number, Thing | null][] = [];
  /** The name of every value that was mentioned. */
  const asked: string[] = [];
  const upTo = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]): T => from[upTo(from.length)];
  const put = (part: string) => void (text += part);
  /** Writes in turn what is given, and a comma between any two. */
  const row = (n: number, write: (i: number) => void) => {
    for (let i = 0; i < n; i++) {
      if (i) put(', ');
      write(i);
    }
  };

  function mention(thing: Thing | null) {
    marks.push([text.length, thing]);
    put(thing?.name ?? pick(['world', 'outside']));
  }

  /** Gives a thing out, or once more if it has been already. */
  function say(thing: Thing) {
    if (thing.at < 0) thing.at = text.length;
    mention(thing);
  }

  function enter(run: (inner: Room) => void, vars: Thing[] | null = null, avoid: readonly string[] = []) {
    const inner: Room = { outer: room, values: new Map(), types: new Map(), vars, avoid: new Set(avoid) };
    room = inner;
    run(inner);
    room = inner.outer;
  }

  /** Up to `most` new things that this room gives out. */
  function plan(most: number, ...spaces: Space[]): Thing[] {
    const free = NAMES.filter((name) => !room!.avoid.has(name) && spaces.every((space) => !room![space].has(name)));
    return Array.from({ length: Math.min(upTo(most + 1), free.length) }, () => {
      const thing = { name: free.splice(upTo(free.length), 1)[0], at: -1 };
      for (const space of spaces) room![space].set(thing.name, thing);
      return thing;
    });
  }

  function seen(space: Space): Thing | null {
    const found = new Map<string, Thing>();
    for (let here = room; here; here = here.outer) for (const [name, thing] of here[space]) if (!found.has(name)) found.set(name, thing);
    return found.size && upTo(6) ? pick([...found.values()]) : null;
  }
  const value = () => {
    const thing = seen('values');
    if (thing) asked.push(thing.name);
    mention(thing);
  };

  function pattern(things: Thing[], depth: number) {
    const [first, ...others] = things;
    const form = depth ? upTo(4) : 0;
    if (!form && !others.length) return say(first);
    const usual = () => {
      if (upTo(2)) return;
      put(' = ');
      expression(depth - 1);
    };
    if (form < 2) {
      put('[');
      row(things.length, (i) => (say(things[i]), usual()));
      put(']');
    } else {
      put('{ ');
      row(things.length, (i) => {
        // Before the colon stands the name of a property, which means nothing here.
        if (upTo(2)) put(`${pick(NAMES)}: `);
        say(things[i]);
        usual();
      });
      put(' }');
    }
  }

  function typeParameters() {
    const things = plan(2, 'types');
    if (!things.length) return;
    put('<');
    row(things.length, (i) => {
      say(things[i]);
      if (upTo(2)) return;
      put(' extends ');
      type(1);
    });
    put('>');
  }

  function parameters(depth: number, things = plan(3, 'values')) {
    put('(');
    row(things.length, (i) => {
      pattern([things[i]], depth);
      put(': ');
      type(depth - 1);
    });
    put(')');
  }

  /** From the type parameters to the end of the body. */
  function callable(depth: number, arrow = '', from = asked.length) {
    enter((head) => {
      typeParameters();
      enter((inner) => {
        parameters(depth);
        put(': ');
        type(depth - 1);
        put(arrow);
        // For TypeScript the key and the types in front of a body already see what the body gives out, which no engine would say.
        body(depth, [...inner.values.values()], head, asked.slice(from));
      });
    });
  }

  function body(depth: number, given: Thing[] = [], head?: Room, avoid: readonly string[] = []) {
    enter((inner) => {
      // TypeScript counts the body to the same room as the type parameters, so their names are taken.
      head?.types.forEach((thing, each) => inner.types.set(each, thing));
      for (const thing of given) inner.values.set(thing.name, thing);
      const own = plan(1, 'values');
      // A var with the name of a parameter is that parameter.
      inner.vars = [...own, ...given.filter(() => !upTo(4))];
      block(depth);
    }, [], avoid);
  }

  /** In braces. `taken`: what cannot be given out once more, as it stands in the same room for the language. */
  function block(depth: number, taken: Thing[] = []) {
    const here = room!;
    for (const thing of taken) if (!here.values.has(thing.name)) here.values.set(thing.name, thing);
    const isDeep = depth <= 0;
    const values = isDeep ? [] : plan(2, 'values');
    const types = isDeep ? [] : plan(1, 'types');
    const both = isDeep ? [] : plan(1, 'values', 'types');
    const todo = [
      ...values.map((each) => () => give(each, depth)),
      ...types.map((each) => () => name(each, depth)),
      ...both.map((each) => () => whole(each, depth)),
    ];
    put('{\n');
    for (let left = isDeep ? 1 : 1 + upTo(3); left > 0 || todo.length; left--) {
      if (todo.length && (left <= 0 || upTo(2))) todo.splice(upTo(todo.length), 1)[0]();
      else if (left > 0) statement(depth - 1);
    }
    for (const thing of here.vars ?? []) if (thing.at < 0) variable(thing, depth);
    put('}\n');
  }

  function variable(thing: Thing, depth: number) {
    put('var ');
    pattern([thing], depth);
    put(' = ');
    expression(depth - 1);
    put(';\n');
  }

  function give(thing: Thing, depth: number) {
    if (upTo(3)) {
      put(pick(['const ', 'let ']));
      pattern([thing], depth);
      put(' = ');
      expression(depth - 1);
      return put(';\n');
    }
    if (!upTo(3)) {
      put('function ');
      say(thing);
      put('(): void;\n');
    }
    put('function ');
    say(thing);
    callable(depth - 1);
  }

  function name(thing: Thing, depth: number) {
    const isType = upTo(2);
    put(isType ? 'type ' : 'interface ');
    say(thing);
    enter(() => {
      typeParameters();
      put(isType ? ' = ' : ' { a: ');
      type(depth);
      put(isType ? ';\n' : ' }\n');
    });
  }

  function whole(thing: Thing, depth: number) {
    if (upTo(2)) {
      put('class ');
      say(thing);
      return members(depth);
    }
    put('enum ');
    say(thing);
    put(' { ');
    enter(() => {
      const things = plan(3, 'values');
      row(things.length, (i) => {
        say(things[i]);
        put(' = ');
        value();
      });
    });
    put(' }\n');
  }

  function members(depth: number, own: Thing | null = null) {
    enter((inner) => {
      if (own) for (const space of ['values', 'types'] as const) inner[space].set(own.name, own);
      typeParameters();
      put(' {\n');
      for (let left = upTo(3); left > 0; left--) {
        // What is static does not know the types that a class is given.
        const form = inner.types.size ? 1 + upTo(3) : upTo(4);
        if (form === 0) {
          put('static ');
          body(depth - 1);
        } else if (form === 1) {
          put(`${pick(NAMES)} = `);
          expression(depth - 1);
          put(';\n');
        } else {
          const from = asked.length;
          put(form === 2 ? pick(NAMES) : '[');
          if (form === 3) {
            value();
            put(']');
          }
          callable(depth - 1, '', from);
        }
      }
      put('}');
    });
    put('\n');
  }

  function statement(depth: number) {
    const form = depth > 0 ? upTo(10) : 0;
    const inBlock = () => enter(() => block(depth - 1));
    if (form < 2) {
      expression(depth);
      put(';\n');
    } else if (form === 2) {
      put('if (');
      expression(depth - 1);
      put(') ');
      inBlock();
    } else if (form < 5) {
      enter(() => {
        const things = plan(2, 'values');
        put(`for (${things.length ? 'let ' : ''}`);
        if (form === 3 && things.length) {
          pattern(things, things.length > 1 ? 2 : depth);
          put(' of ');
          expression(depth - 1);
        } else {
          row(things.length, (i) => (say(things[i]), put(' = '), expression(depth - 1)));
          put('; ; ');
          value();
        }
        put(') ');
        inBlock();
      });
    } else if (form === 5) {
      put('try ');
      inBlock();
      put('catch ');
      enter((inner) => {
        const things = plan(2, 'values');
        if (things.length) {
          put('(');
          pattern(things, 2);
          put(') ');
        }
        enter(() => block(depth - 1, [...inner.values.values()]));
      });
    } else if (form === 6) {
      const label = pick(NAMES);
      put(`${label}: for (;;) { break ${label}; }\n`);
    } else if (form === 7) {
      put('switch (');
      value();
      put(') {\n');
      enter(() => {
        const things = plan(1, 'values');
        put('case 1:\n');
        statement(depth - 1);
        put('default:\n');
        for (const thing of things) give(thing, depth - 1);
      });
      put('}\n');
    } else {
      const thing = reachable();
      if (thing) variable(thing, depth);
      else inBlock();
    }
  }

  /** A `var` of this function that no block in between hides. */
  function reachable(): Thing | null {
    const hidden = new Set<string>();
    for (let here = room; here; here = here.outer) {
      if (here.vars) return pick([...here.vars.filter(({ name }) => !hidden.has(name)), null]);
      for (const name of here.values.keys()) hidden.add(name);
    }
    return null;
  }

  function expression(depth: number): void {
    const form = depth > 0 ? upTo(12) : 1;
    const inner = () => expression(depth - 1);
    if (form === 0) put('1');
    else if (form < 3) value();
    else if (form === 3) {
      put('(');
      inner();
      put(' + ');
      inner();
      put(`).${pick(NAMES)}`);
    } else if (form === 4) {
      put(`({ ${pick(NAMES)}: `);
      inner();
      put(', ');
      value();
      put(', [');
      inner();
      put(`]: 1, ${pick(NAMES)}() { return `);
      inner();
      put('; } })');
    } else if (form === 5) {
      put('(');
      callable(depth - 1, ' => ');
      put(')');
    } else if (form === 6 || form === 7) {
      const own = { name: pick(NAMES), at: -1 };
      put(form === 6 ? '(function ' : '(class ');
      say(own);
      if (form === 7) members(depth - 1, own);
      else enter((here) => {
        here.values.set(own.name, own);
        callable(depth - 1);
      });
      put(')');
    } else if (form === 8) {
      put('`${');
      inner();
      put('}`');
    } else if (form === 9) {
      put('(');
      inner();
      put(' as ');
      type(depth - 1);
      put(')');
    } else if (form === 10) {
      put('([');
      value();
      put(', { a: ');
      value();
      put(' }] = ');
      inner();
      put(')');
    } else {
      value();
      put('(');
      row(upTo(3), inner);
      put(')');
    }
  }

  function type(depth: number): void {
    const form = depth > 0 ? upTo(8) : upTo(3);
    if (form === 0) put('number');
    else if (form === 1) mention(seen('types'));
    else if (form === 2) {
      put('typeof ');
      value();
    } else if (form === 3) {
      put(`{ ${pick(NAMES)}: `);
      type(depth - 1);
      put(`; ${pick(NAMES)}`);
      signature(depth, ': ');
      put(' }');
    } else if (form === 4) {
      put('(');
      signature(depth, ' => ');
      put(')');
    } else if (form === 5) {
      put('{ [');
      enter(() => {
        const thing = { name: pick(NAMES), at: -1 };
        const limit = () => type(depth - 1);
        room!.types.set(thing.name, thing);
        say(thing);
        put(' in ');
        limit();
        put(']: ');
        limit();
      });
      put(' }');
    } else {
      type(0);
      put(' extends [');
      const outer = room;
      enter((holds) => {
        const things = plan(2, 'types');
        // What is asked for is known only where the answer is yes.
        row(things.length, (i) => (put('infer '), say(things[i])));
        if (things.length) put(', ');
        room = outer;
        type(depth - 1);
        put('] ? ');
        room = holds;
        type(depth - 1);
      });
      put(' : ');
      type(depth - 1);
    }
  }

  function signature(depth: number, sign: string) {
    enter(() => {
      typeParameters();
      enter(() => {
        parameters(1);
        put(sign);
        type(depth - 1);
      });
    });
  }

  enter((top) => {
    top.vars = plan(1, 'values');
    block(4);
  }, []);
  // The braces of the module are none.
  return { text: ` ${text.slice(1, -2)} `, names: marks.map(([at, thing]) => [at, thing ? thing.at : -1]) };
};
