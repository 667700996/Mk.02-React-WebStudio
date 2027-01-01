/**
 * # Every name leads somewhere
 *
 * Takes all files of a program at once and connects them. A name in one file that comes from another is followed through every module that
 * only hands it on, until the place is found where it is really defined. So each use of a name can be made a link, and each definition
 * can say where it is needed.
 *
 * It is a function of the texts and knows no disk. Names from packages and from the browser lead nowhere, as their texts are not here.
 */

import { parse } from '../mirror/language/parse.ts';
import { namesOf, type Declared, type Names, type Space } from '../mirror/language/scope.ts';
import { endsOf, type Span } from '../mirror/language/syntax.ts';
import { linksOf, type Links, type Taken } from './modules.ts';
import { lookOf, typeset, type Look, type Piece } from './typeset.ts';

export type Place = Span & { path: string };

export type LinkedFile = {
  path: string;
  /** All tokens and comments, in the order of the text. */
  pieces: Piece[];
  declarations: Declared[];
  /** Where the largest thing ends that begins at a place. */
  ends: ReadonlyMap<number, number>;
  /** Every use of a name, and where it is defined: null if that is outside. A whole module is the empty place at its beginning. */
  occurrences: (Span & { target: Place | null })[];
  /** The files that it needs, and those that need it. */
  imports: string[];
  importedBy: string[];
  /** What has to be there when it runs, by the names it uses. */
  needs: Links['needs'];
};

export type Linked = {
  files: ReadonlyMap<string, LinkedFile>;
  /** All places that use what is declared where a name begins at `at`. */
  usesOf(path: string, at: number): readonly Place[];
};

/** What a name stands for in the end: a declaration in a file, or with null the file as a whole. */
type Meaning = { path: string; declared: Declared | null };

/** `files`: texts by their paths from the root of the repository. A file that cannot be read ends it all with an error that names it. */
export function link(files: ReadonlyMap<string, string>): Linked {
  const modules = new Map<string, Links & { names: Names; ends: ReadonlyMap<number, number>; pieces(known: Map<number, Look>): Piece[] }>();
  for (const [path, source] of files) {
    try {
      const { program, tokens, comments } = parse(source, path.endsWith('x'));
      const links = linksOf(path, source, program, tokens, files);
      modules.set(path, { ...links, names: namesOf(program), ends: endsOf(program), pieces: (known) => typeset(tokens, comments, known) });
    } catch (error) {
      throw new Error(`${path}:${error instanceof Error ? error.message : error}`, { cause: error });
    }
  }

  const known = new Map<string, Meaning | null>();

  /** What a module gives under a name. */
  function given(path: string, name: string, space: Space, asked = new Set<string>()): Meaning | null {
    if (name === '*') return { path, declared: null };
    const question = `${path} ${name} ${space}`;
    const answered = known.get(question);
    // Two modules may hand on everything of each other. Whoever asks again on the way gets nothing.
    if (answered !== undefined || asked.has(question)) return answered ?? null;
    const isFirst = !asked.size;
    asked.add(question);
    const { names, passed, open } = modules.get(path)!;
    const own = names.given.get(name);
    let found: Meaning | null = null;
    if (own) found = follow(path, space === 'type' ? (own.type ?? own.value) : (own.value ?? own.type), space, asked);
    else if (passed.has(name)) found = taken(passed.get(name)!, space, asked);
    else if (name !== 'default') for (const other of open) found ??= given(other, name, space, asked);
    // That nothing was found on a detour says only that the way back was closed.
    if (found || isFirst) known.set(question, found);
    return found;
  }

  const taken = ({ from, name }: Taken, space: Space, asked?: Set<string>) => (from ? given(from, name, space, asked) : null);

  function follow(path: string, declared: Declared | null, space: Space, asked?: Set<string>): Meaning | null {
    if (declared?.kind !== 'import') return declared && { path, declared };
    return taken(modules.get(path)!.taken.get(declared.name)!, space, asked);
  }

  const places = new Map<Declared | string, Place>();
  function placeOf(meaning: Meaning | null): Place | null {
    if (!meaning) return null;
    const { path, declared } = meaning;
    let place = places.get(declared ?? path);
    if (!place) places.set(declared ?? path, (place = { path, at: declared?.at ?? 0, end: declared?.end ?? 0 }));
    return place;
  }

  const linked = new Map<string, LinkedFile>();
  for (const [path, { names, ends, mentions, imports, needs, pieces }] of modules) {
    const looks = new Map<number, Look>();
    const occurrences: LinkedFile['occurrences'] = [];
    const add = ({ at, end }: Span, meaning: Meaning | null, space: Space) => {
      occurrences.push({ at, end, target: placeOf(meaning) });
      const look = lookOf(meaning?.declared ?? null, space);
      if (look) looks.set(at, look);
    };
    for (const each of names.declarations) {
      const look = lookOf(each, 'any');
      if (look) looks.set(each.at, look);
    }
    for (const each of mentions) add(each, taken(each, 'any'), 'any');
    for (const each of names.occurrences) add(each, follow(path, each.declaration, each.space), each.space);
    for (const { of, name, space, ...span } of names.members) {
      const holder = follow(path, of.declaration, of.space);
      if (holder && !holder.declared) add(span, given(holder.path, name, space), space);
    }
    occurrences.sort((a, b) => a.at - b.at);
    linked.set(path, { path, pieces: pieces(looks), declarations: names.declarations, ends, occurrences, imports: [...imports], importedBy: [], needs });
  }
  for (const [path, { imports }] of linked) for (const other of imports) linked.get(other)!.importedBy.push(path);

  /** Made when somebody first asks, for a page may only want the links. */
  let uses: Map<string, Place[]> | null = null;
  function gather() {
    const found = new Map<string, Place[]>();
    for (const [path, { occurrences }] of linked) {
      for (const { at, end, target } of occurrences) {
        if (!target) continue;
        const key = `${target.path} ${target.at}`;
        const list = found.get(key);
        if (list) list.push({ path, at, end });
        else found.set(key, [{ path, at, end }]);
      }
    }
    return found;
  }

  return { files: linked, usesOf: (path, at) => (uses ??= gather()).get(`${path} ${at}`) ?? [] };
}
