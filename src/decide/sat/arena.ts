/**
 * # Clauses in one array
 *
 * A search makes and forgets clauses by the thousand each second. They all lie in one array of whole numbers, one after another: three
 * words about the clause, then its literals. A clause is known by where it begins. Forgetting one only marks it. When enough are marked
 * the others move together, and each leaves its new address behind for those who still know the old one.
 */

export const HEADER = 3;
const SIZE = 0;
/** Bit 0: found by the search. Bit 1: forgotten. Above: how many levels its literals lay on. */
const STATE = 1;
const USED = 2;
const LEARNED = 1;
const DEAD = 2;

export function createArena(words = 1 << 14) {
  let end = 0;
  /** Numbers that belong to forgotten clauses. */
  let dead = 0;

  const arena = {
    data: new Int32Array(words),
    add,
    each,
    compact,
    sizeOf: (at: number) => arena.data[at + SIZE],
    spreadOf: (at: number) => arena.data[at + STATE] >> 2,
    isLearned: (at: number) => (arena.data[at + STATE] & LEARNED) !== 0,
    isDead: (at: number) => (arena.data[at + STATE] & DEAD) !== 0,
    /** How recently the clause was of use: a small number that the search counts down. */
    usedOf: (at: number) => arena.data[at + USED],
    use: (at: number, value: number) => void (arena.data[at + USED] = value),
    /** A clause found to lie on fewer levels than it did is worth more. */
    spread(at: number, levels: number) {
      arena.data[at + STATE] = (arena.data[at + STATE] & 3) | (levels << 2);
    },
    forget(at: number) {
      arena.data[at + STATE] |= DEAD;
      dead += HEADER + arena.data[at + SIZE];
    },
    literals: (at: number) => arena.data.subarray(at + HEADER, at + HEADER + arena.data[at + SIZE]),
  };

  function add(from: ArrayLike<number>, size: number, learned: boolean, spread: number): number {
    const at = end;
    if (at + HEADER + size > arena.data.length) {
      const wider = new Int32Array(Math.max(arena.data.length * 2, at + HEADER + size));
      wider.set(arena.data);
      arena.data = wider;
    }
    const { data } = arena;
    data[at + SIZE] = size;
    data[at + STATE] = (learned ? LEARNED : 0) | (spread << 2);
    data[at + USED] = 0;
    for (let i = 0; i < size; i++) data[at + HEADER + i] = from[i];
    end = at + HEADER + size;
    return at;
  }

  /** Every clause that is not forgotten, in the order they were made. */
  function each(visit: (at: number) => void) {
    for (let at = 0; at < end; at += HEADER + arena.data[at + SIZE]) if (!arena.isDead(at)) visit(at);
  }

  /** Moves the clauses together. Returns the new address for an old one, or −1 if the clause is gone. */
  function compact(): (at: number) => number {
    const old = arena.data;
    const next = new Int32Array(Math.max(1 << 14, Math.ceil((end - dead) * 1.5)));
    let to = 0;
    for (let at = 0; at < end;) {
      const length = HEADER + old[at + SIZE];
      if (old[at + STATE] & DEAD) old[at + USED] = -1;
      else {
        next.set(old.subarray(at, at + length), to);
        old[at + USED] = to;
        to += length;
      }
      at += length;
    }
    arena.data = next;
    end = to;
    dead = 0;
    return (at) => old[at + USED];
  }

  return arena;
}
