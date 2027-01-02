/**
 * # A graph as a text again
 *
 * Writes a graph as a function of the language it came from. So anyone can read what the optimiser has made, and it can be read in again:
 * if the text says something else than the graph, the two are not the same program, and that would be found.
 *
 * Every block stands inside the one that rules it. Where several ways come together, that place follows after the parts that lead there,
 * and whoever cannot simply fall through to it has to `leave`. A merge becomes a variable, and each way gives it its value before it goes.
 * In this form, which goes back to Ramsey, every graph whose loops have one entrance can be written without a single jump.
 */

import { blockAt, nodeAt, waysFrom, type Graph } from '../graph/graph.ts';
import { shapeOf, type Loop } from '../graph/shape.ts';
import type { Names } from './names.ts';
import { createPhrases } from './phrase.ts';

export type Line = {
  depth: number;
  text: string;
  /** What the line is about. In the text of a later graph the line with the same key has taken its place. */
  key: string;
  /** The block that it belongs to, for how often it is gone through. */
  at: number;
  /** The values that are worked out in it. */
  values: number[];
};
/** `falls` says whether anyone comes out at its end. */
type Part = { lines: Line[]; falls: boolean };
/** The loop that is being written: where `continue` and `break` lead. */
type Around = { head: number; after: number | null; isLeft: boolean } | null;

/** Operations in one expression. More are hard to read. */
const MOST = 5;
/** Letters in a line that was made of several. */
const LONG = 72;

export function writeOut(graph: Graph, names: Names): Line[] {
  const { order, ruler, rules, loops, home } = shapeOf(graph);
  const loopOf = (at: number): Loop | null => loops.find(({ blocks }) => blocks.has(at)) ?? null;
  const loopAt = new Map(loops.map((loop) => [loop.head, loop]));
  const isMade = (id: number) => !['number', 'input'].includes(nodeAt(graph, id).op);

  /** Where each value is used. What a merge takes is used at the end of the way that it comes from. */
  const uses = new Map<number, { at: number; /** The name of what it goes into. */ by: string | null }[]>();
  const note = (id: number, at: number, by: string | null = null) => uses.set(id, [...(uses.get(id) ?? []), { at, by }]);
  for (const at of order) {
    const { from, merges, body, end } = blockAt(graph, at);
    for (const id of merges) nodeAt(graph, id).inputs.forEach((input, i) => note(input, from[i], nodeAt(graph, input).name));
    for (const id of body) for (const input of nodeAt(graph, id).inputs) note(input, at, nodeAt(graph, id).name);
    if (end.kind === 'fork') note(end.on, at);
    if (end.kind === 'give') note(end.value, at);
  }

  /** What is used after a loop that it was made in has to be there before the loop begins. By the head of the loop. */
  const escaping = new Map<number, number[]>();
  const escaped = new Set<number>();
  for (const [id, places] of uses) {
    if (!isMade(id)) continue;
    const isOwn = (loop: Loop) => blockAt(graph, loop.head).merges.includes(id);
    const loop = loops.findLast((each) => each.blocks.has(home[id]) && !isOwn(each) && places.some(({ at }) => !each.blocks.has(at)));
    if (!loop) continue;
    escaping.set(loop.head, [...(escaping.get(loop.head) ?? []), id]);
    escaped.add(id);
  }

  /** Values that stand where they are used. */
  const inside = new Set<number>();
  const sizes = new Map<number, number>();
  for (const at of order) {
    for (const id of blockAt(graph, at).body) {
      const { inputs, name } = nodeAt(graph, id);
      const size = 1 + inputs.reduce((sum, input) => sum + (inside.has(input) ? sizes.get(input)! : 0), 0);
      const [only, ...more] = uses.get(id) ?? [];
      sizes.set(id, size);
      // What the text has a name for keeps it, unless it goes into something that is called the same.
      const isUnnamed = name === null || name === only?.by;
      if (only && !more.length && only.at === at && !escaped.has(id) && isUnnamed && size <= MOST) inside.add(id);
    }
  }
  const { phrase, truth, opposite, saysType } = createPhrases(graph, (id) => (inside.has(id) ? null : names.of(id, nodeAt(graph, id).name)));

  /** Everything with a name that is read in an expression, and everything that is worked out in it. */
  function partsOf(id: number): { reads: number[]; works: number[] } {
    if (!inside.has(id)) return { reads: isMade(id) ? [id] : [], works: [] };
    const parts = nodeAt(graph, id).inputs.map(partsOf);
    return { reads: parts.flatMap(({ reads }) => reads), works: [id, ...parts.flatMap(({ works }) => works)] };
  }

  // Places

  const isJoin = (at: number) => !loopAt.has(at) && blockAt(graph, at).from.length > 1;
  /** Ways out of a loop that go on for a while, and the usual one, stand behind it. An answer that is given on the way does not. */
  const isBehind = (at: number): boolean => {
    const { from, end } = blockAt(graph, at);
    const loop = loopOf(from[0]);
    return isJoin(at) || (loop !== null && !loop.blocks.has(at) && at !== loop.head && (from[0] === loop.head || waysFrom(end).length > 0));
  };
  const needed = new Set<number>();
  /** What a merge was given when it was named, so that it need not be given it again. */
  const begun = new Map<number, number>();

  // Lines

  const line = (text: string, key: string, at: number, values: number[] = []): Line => ({ depth: 0, text, key, at, values });
  const deeper = (lines: readonly Line[]): Line[] => lines.map((each) => ({ ...each, depth: each.depth + 1 }));
  const nothing = (type: string) => (type === 'bool' ? 'false' : '0');
  const nameOf = (id: number) => names.of(id, nodeAt(graph, id).name);
  const typed = (id: number, says: boolean) => `${nameOf(id)}${says ? '' : `: ${nodeAt(graph, id).type}`}`;

  /** What is worked out in a block and has a name. */
  const valuesIn = (at: number): Line[] => blockAt(graph, at).body.flatMap((id) => {
    if (inside.has(id)) return [];
    const { type } = nodeAt(graph, id);
    inside.add(id);
    const says = saysType(id);
    const { text } = phrase(id, type, true);
    const { works } = partsOf(id);
    inside.delete(id);
    return [line(escaped.has(id) ? `${nameOf(id)} = ${text};` : `let ${typed(id, says)} = ${text};`, `v${id}`, at, works)];
  });

  /** A variable for each merge of a block that several ways lead to. It begins with what one of them brings, if that is known there. */
  const begin = (join: number, place: number): Line[] => blockAt(graph, join).merges.flatMap((id) => {
    if (escaped.has(id)) return [];
    const { type, inputs } = nodeAt(graph, id);
    const { from } = blockAt(graph, join);
    const isThere = (input: number, i: number) => !isMade(input) || (rules(home[input], place) && (home[input] !== place || !inside.has(input) || from[i] === place));
    const known = inputs.find((input, i) => from[i] === place && isThere(input, i)) ?? inputs.find(isThere);
    if (known === undefined) return [line(`var ${typed(id, false)} = ${nothing(type)};`, `e${id}`, place)];
    begun.set(id, known);
    return [line(`var ${typed(id, saysType(known))} = ${phrase(known, type, true).text};`, `e${id}`, place, partsOf(known).works)];
  });

  /** Gives the merges at the end of a way what they get there. One may need the old value of another, so the order matters. */
  function moves(from: number, to: number): Line[] {
    const block = blockAt(graph, to);
    const way = block.from.indexOf(from);
    const isEntry = loopAt.get(to)?.before === from;
    let left = block.merges.flatMap((id) => {
      const value = nodeAt(graph, id).inputs[way];
      const { type } = nodeAt(graph, id);
      return value === id || begun.get(id) === value ? [] : [{ id, text: phrase(value, type, true).text, says: saysType(value), value, ...partsOf(value) }];
    });
    const lines: Line[] = [];
    while (left.length) {
      const free = left.find(({ id }) => isEntry || !left.some((other) => other.id !== id && other.reads.includes(id)));
      if (free) {
        const { id, text, says, works } = free;
        const key = `${isEntry ? 'e' : 'm'}${id}${isEntry ? '' : `@${from}`}`;
        lines.push(line(isEntry && !escaped.has(id) ? `var ${typed(id, says)} = ${text};` : `${nameOf(id)} = ${text};`, key, from, works));
        left = left.filter((each) => each !== free);
        continue;
      }
      // Each waits for another. So one of the new values is worked out first and put aside.
      const first = left.find(({ works }) => works.length) ?? left[0];
      const aside = first.works.length ? nameOf(first.value) : names.fresh('old');
      lines.push(line(`let ${aside}${first.says ? '' : `: ${nodeAt(graph, first.id).type}`} = ${first.text};`, `a${first.id}@${from}`, from, first.works));
      left = left.map((each) => (each === first ? { ...each, text: aside, reads: [], works: [] } : each));
    }
    return lines;
  }

  /** From a block on to the next one. If that stands right there nothing has to be said. */
  function onward(from: number, to: number, follow: number | null, around: Around): Part {
    const lines = moves(from, to);
    if (!isBehind(to) && !(around?.head === to) && to !== follow) {
      const rest = region(to, follow, around);
      return { ...rest, lines: [...lines, ...rest.lines] };
    }
    if (to === follow) return { lines, falls: true };
    const how = to === around?.after ? 'break' : to === around?.head ? 'continue' : `leave ${names.of(-1 - to, 'done')}`;
    if (to === around?.after) around.isLeft = true;
    else if (to !== around?.head) needed.add(to);
    return { lines: [...lines, line(`${how};`, `b${from}:${to}`, from)], falls: false };
  }

  function ending(at: number, follow: number | null, around: Around): Part {
    const { end } = blockAt(graph, at);
    switch (end.kind) {
      case 'give': {
        const { text } = phrase(end.value, graph.result, true);
        return { lines: [line(`return ${text};`, `g${at}`, at, partsOf(end.value).works)], falls: false };
      }
      case 'stop': return { lines: [line('stop;', `c${at}`, at)], falls: false };
      case 'go': return onward(at, end.to, follow, around);
      case 'fork': {
        const works = partsOf(end.on).works;
        const isStop = (to: number) => blockAt(graph, to).end.kind === 'stop' && !blockAt(graph, to).body.length && blockAt(graph, to).from.length === 1;
        if (isStop(end.no) && isStop(end.yes)) return { lines: [line('stop;', `c${at}`, at)], falls: false };
        if (isStop(end.no) || isStop(end.yes)) {
          const rest = onward(at, isStop(end.no) ? end.yes : end.no, follow, around);
          return { ...rest, lines: [line(`check ${isStop(end.no) ? truth(end.on).text : opposite(end.on).text};`, `c${at}`, at, works), ...rest.lines] };
        }
        const [yes, no] = [end.yes, end.no].map((to) => onward(at, to, follow, around));
        const when = (condition: string, then: Part, otherwise: Part | null): Line[] => [
          line(`if ${condition} {`, `f${at}`, at, works), ...deeper(then.lines),
          ...(otherwise ? [line('} else {', `f${at}|`, at), ...deeper(otherwise.lines)] : []), line('}', `f${at}}`, at),
        ];
        // If nobody comes out of one side, the other need not stand in brackets.
        if (!yes.falls || !no.lines.length) return { lines: [...when(truth(end.on).text, yes, null), ...no.lines], falls: no.falls };
        if (!no.falls || !yes.lines.length) return { lines: [...when(opposite(end.on).text, no, null), ...yes.lines], falls: yes.falls };
        return { lines: when(truth(end.on).text, yes, no), falls: true };
      }
    }
  }

  /** If nothing is done on two ways but to give one variable its value, a single line can say so. */
  function asChoice(lines: readonly Line[], id: number): Line[] | null {
    const [opening, yes, , no] = lines.slice(-5);
    if (lines.length < 5 || opening.depth || ![yes, no].every(({ key, depth }) => depth === 1 && key.startsWith(`m${id}@`))) return null;
    const side = ({ text }: Line) => text.slice(nameOf(id).length + 3, -1);
    const text = `let ${typed(id, false)} = ${opening.text} ${side(yes)} } else { ${side(no)} };`;
    if (text.length > LONG) return null;
    return [...lines.slice(0, -5), { ...opening, text, key: `v${id}`, values: [opening, yes, no].flatMap(({ values }) => values) }];
  }

  /** First one part, and then the places that it leads to, one after the other. */
  function row(place: number, joins: readonly number[], first: (next: number | null) => Part, follow: number | null, around: Around): Part {
    let variables = joins.flatMap((join) => begin(join, place));
    let { lines, falls } = first(joins[0] ?? follow);
    const only = variables.length === 1 && joins.length ? blockAt(graph, joins[0]).merges : [];
    const choice = only.length === 1 && !begun.has(only[0]) && !escaped.has(only[0]) ? asChoice(lines, only[0]) : null;
    if (choice) [variables, lines] = [[], choice];
    joins.forEach((join, i) => {
      if (needed.has(join)) lines = [line(`block ${names.of(-1 - join, 'done')} {`, `k${join}`, place), ...deeper(lines), line('}', `k${join}}`, place)];
      const next = region(join, joins[i + 1] ?? follow, around);
      lines = [...lines, ...next.lines];
      falls = next.falls;
    });
    return { lines: [...variables, ...lines], falls };
  }

  /** A block with everything that it rules. */
  function region(at: number, follow: number | null, around: Around): Part {
    const loop = loopAt.get(at);
    const within = loopOf(at);
    const joins = order.filter((each) => ruler[each] === at && each !== at && isBehind(each) && (!within || within.blocks.has(each)));
    if (!loop) {
      const values = valuesIn(at);
      const rest = row(at, joins, (next) => ending(at, next, around), follow, around);
      return { ...rest, lines: [...values, ...rest.lines] };
    }
    const outer = loops.find((each) => each !== loop && each.blocks.has(at));
    const behind = order.filter((each) => !loop.blocks.has(each) && loop.blocks.has(ruler[each]) && isBehind(each) && (!outer || outer.blocks.has(each)));
    const early = (escaping.get(at) ?? []).map((id) => line(`var ${typed(id, false)} = ${nothing(nodeAt(graph, id).type)};`, `e${id}`, loop.before));
    const all = row(loop.before, behind, (after) => {
      const own = { head: at, after, isLeft: false };
      const { end, body } = blockAt(graph, at);
      const out = end.kind === 'fork' && !loop.blocks.has(end.yes) ? end.yes : end.kind === 'fork' && !loop.blocks.has(end.no) ? end.no : null;
      // If nothing is done at the head but to decide, the loop can say itself how long it goes on.
      if (end.kind === 'fork' && out !== null && out === after && body.every((id) => inside.has(id)) && !moves(at, out).length) {
        const on = out === end.no ? truth(end.on).text : opposite(end.on).text;
        const round = row(at, joins, (next) => onward(at, out === end.no ? end.yes : end.no, next, own), at, own);
        return { lines: [line(`while ${on} {`, `f${at}`, at, partsOf(end.on).works), ...deeper(round.lines), line('}', `f${at}}`, at)], falls: true };
      }
      const values = valuesIn(at);
      const round = row(at, joins, (next) => ending(at, next, own), at, own);
      return { lines: [line('while true {', `f${at}`, at), ...deeper([...values, ...round.lines]), line('}', `f${at}}`, at)], falls: own.isLeft };
    }, follow, around);
    return { ...all, lines: [...early, ...all.lines] };
  }

  const inputs = graph.inputs.map((id) => `${nameOf(id)}: ${nodeAt(graph, id).type}`);
  return [
    line(`fn ${graph.name}(${inputs.join(', ')}) -> ${graph.result} {`, 'fn', order[0]),
    ...deeper(region(order[0], null, null).lines),
    line('}', 'fn}', order[0]),
  ];
}

export const textOf = (lines: readonly Line[]) => lines.map(({ depth, text }) => '  '.repeat(depth) + text).join('\n');
