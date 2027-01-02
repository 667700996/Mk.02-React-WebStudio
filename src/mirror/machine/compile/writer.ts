/** Writes the row of steps of one function. Where to jump is often known only later, so what asked for it is filled in then. */

import type { Span } from '../../language/syntax.ts';
import type { FunctionCode, Site, SourceFile } from '../frame.ts';
import { NUMBER_OF, type Step } from '../steps.ts';
import type { Key, Value } from '../values.ts';

/** A place in the row that is not known yet when somebody wants to go there. */
export type Label = { at: number; asked: number[] };

export function createWriter(file: SourceFile) {
  const words: number[] = [];
  const places: number[] = [];
  const constants: Value[] = [];
  const known = new Map<Value, number>();
  const sites: Site[] = [];
  const codes: FunctionCode[] = [];
  let here: Span = { at: 0, end: 0 };

  const emit = (step: Step, n = 0) => {
    words.push(NUMBER_OF[step], n);
    places.push(here.at, here.end);
  };

  return {
    file,
    codes,
    emit,
    /** Everything from here on stands for this part of the text. Returns what it was before. */
    from(span: Span): Span {
      const before = here;
      here = span;
      return before;
    },
    constant(value: Value) {
      // -0 and 0 are the same to a Map, but not to a program.
      let at = Object.is(value, -0) ? undefined : known.get(value);
      if (at === undefined) known.set(value, (at = constants.push(value) - 1));
      emit('CONSTANT', at);
    },
    /** Puts something among the constants and says where. */
    keep: (value: Value) => constants.push(value) - 1,
    /** A step that asks for a property by its name. */
    named(step: Step, key: Key) {
      emit(step, sites.push({ key, shape: null, place: 0, holder: null, holderShape: null }) - 1);
    },
    /** The value on top was asked of a variable that may still be empty. The name is for the message. */
    checked(name: string) {
      emit('CHECK', constants.push(name) - 1);
    },
    /** The texts of a tagged template, which become a list when they are first needed. */
    template(cooked: readonly (string | null)[], raw: readonly string[]) {
      const at = constants.push([...cooked].map((each) => each ?? undefined) as unknown as Value, [...raw] as unknown as Value) - 2;
      emit('TEMPLATE', at);
    },
    /** Two texts, one behind the other. */
    pattern(source: string, flags: string) {
      emit('PATTERN', constants.push(source, flags) - 2);
    },
    label: (): Label => ({ at: -1, asked: [] }),
    jump(step: Step, label: Label) {
      if (label.at < 0) label.asked.push(words.length + 1);
      emit(step, label.at);
    },
    put(label: Label) {
      label.at = words.length;
      for (const at of label.asked) words[at] = label.at;
    },
    /** How long the row is by now. */
    size: () => words.length,
    finish: () => ({ words: Int32Array.from(words), places: Int32Array.from(places), constants, sites, codes }),
  };
}
export type Writer = ReturnType<typeof createWriter>;
