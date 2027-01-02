/**
 * # What values are called
 *
 * One value keeps its name through all steps of the optimiser, and no two ever have the same. Whoever had a name in the text goes by it,
 * with a number behind it if somebody else was there before.
 */

const TAKEN = ['fn', 'let', 'var', 'if', 'else', 'while', 'for', 'in', 'return', 'break', 'continue', 'block', 'leave', 'check', 'stop', 'true', 'false', 'and', 'or', 'not'];

export function createNames() {
  const known = new Map<number, string>();
  const taken = new Set(TAKEN);
  const fresh = (wanted: string): string => {
    let name = wanted;
    for (let i = 2; taken.has(name); i++) name = `${wanted}${/\d$/.test(wanted) ? '_' : ''}${i}`;
    taken.add(name);
    return name;
  };
  return {
    fresh,
    of(id: number, wanted: string | null): string {
      if (!known.has(id)) known.set(id, fresh(wanted ?? 't'));
      return known.get(id)!;
    },
  };
}
export type Names = ReturnType<typeof createNames>;
