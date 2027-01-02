/**
 * # What came from what
 *
 * Every value that a program works out is an event. It has a number, a place in the text, the decision that it was made under, and the
 * events that it was made from. A few million of them fit into a few rows of numbers.
 *
 * When there is no more room the oldest are written over. They are not lost: the same program does the same thing every time, so whoever
 * wants to know about one of them runs it again up to there.
 */

/** How many events are kept at most, and how many links between them. Both are powers of two. */
const MOST = 2 ** 21;
const LINKS = 2 ** 23;

/** What an event is, where the step alone does not say it. */
export const KIND = {
  /** What the step at its place worked out. */
  made: 0,
  /** A value that was there before is given to something, and only a decision says that it is. */
  kept: 1,
  /** One of several ways led here with a value. */
  chosen: 2,
  decided: 3,
  called: 4,
  /** A parameter got what the caller gave. */
  given: 5,
  returned: 6,
  /** Something was written into an object. */
  written: 7,
  /** A property was read. */
  read: 8,
  /** A built-in function was called. */
  asked: 9,
  /** All that is in an object, for whoever looks at all of it. */
  gathered: 10,
  thrown: 11,
  /** A built-in function gave out something that was there before. */
  found: 12,
  /** It stands in the text as it is. */
  spelled: 13,
  /** Something out of a whole that was made at once, such as a letter out of a text. It is known where the whole is from. */
  taken: 14,
  /** What was written, where it had to become another number to fit in. */
  fitted: 15,
  /** The machine or a built-in function could not do something, and made an error of its own. */
  failed: 16,
  /** What was thrown has come to a `catch` or a `finally`, which is run because of it. */
  caught: 17,
  /** A list has become longer or shorter. */
  changed: 18,
} as const;
/** These are in charge of everything that is done until the ways come together again. */
export const DECIDES = new Set<number>([KIND.decided, KIND.caught]);
export type Kind = (typeof KIND)[keyof typeof KIND];

/** Stands beside the kind. */
const SEEN = 128;
/** These happen at one expression, and not at another that only got the value from there. */
const TO_SETTLE = new Set<number>([KIND.made, KIND.chosen, KIND.asked, KIND.found, KIND.read]);

export type Event = {
  id: number;
  kind: Kind;
  place: number;
  /** The decision, or the call, because of which this was done at all. */
  under: number;
  /** What it was made from. */
  from: number[];
  /** What only said where to look: the object that a property was read of, the function that was called. */
  by: number[];
  /** At which moment of the watched file it was seen there. Null if it never was. */
  moment: number | null;
  /** Whether it was seen as what an expression came to, and not only on the way to that. */
  isSeen: boolean;
};

export function createTrail(most = MOST, links = LINKS) {
  let room = Math.min(most, 2 ** 16);
  let linkRoom = Math.min(links, 2 ** 18);
  let kinds = new Uint8Array(room);
  /** Place, decision, where its links begin, and the moment after next, so that 0 stands for none. */
  let rows = new Int32Array(room * 4);
  let ends = new Int32Array(linkRoom);
  let count = 1;
  let linked = 0;
  let settled = 0;
  let latest = 0;

  const rowOf = (id: number) => (id & (room - 1)) * 4;
  const isKept = (id: number) => id > 0 && id < count && id > count - 1 - room && rows[rowOf(id) + 2] >= linked - linkRoom;

  return {
    /** The oldest event that is still known, if all after it are. */
    get oldest() {
      let id = Math.max(1, count - room);
      // With very many links they run out first.
      for (let low = id, high = count; low < high; ) {
        const middle = (low + high) >> 1;
        if (isKept(middle)) high = id = middle;
        else low = id = middle + 1;
      }
      return id;
    },
    placeOf: (id: number) => (isKept(id) ? rows[rowOf(id)] : 0),
    underOf: (id: number) => (isKept(id) ? rows[rowOf(id) + 1] : 0),
    /** The number of the next event. */
    get next() {
      return count;
    },
    /** Begins an event. What it is linked to has to be said before the next one begins. */
    add(kind: Kind, place: number, under: number): number {
      if (count === room && room < most) {
        room *= 2;
        const [more, longer] = [new Uint8Array(room), new Int32Array(room * 4)];
        more.set(kinds);
        longer.set(rows);
        [kinds, rows] = [more, longer];
      }
      const at = count & (room - 1);
      kinds[at] = kind;
      const row = at * 4;
      rows[row] = place;
      rows[row + 1] = under;
      rows[row + 2] = linked;
      rows[row + 3] = 0;
      return (latest = count++);
    },
    /** Links the event that was begun last with an earlier one. `isWay`: if that only says where to look. */
    link(id: number, isWay = false) {
      if (id <= 0) return;
      if (linked === linkRoom && linkRoom < links) {
        linkRoom *= 2;
        const longer = new Int32Array(linkRoom);
        longer.set(ends);
        ends = longer;
      }
      ends[linked++ & (linkRoom - 1)] = isWay ? -id : id;
    },
    /** What came after this event belongs to it, so it still counts as the last one. */
    close(id: number) {
      latest = id;
    },
    /** An event turns out to be of another kind. */
    turn(id: number, kind: Kind) {
      if (isKept(id)) kinds[id & (room - 1)] = kind;
    },
    /** The place of a step may be that of the function that it calls. If this was the last event, all of the expression is known by now. */
    settle(id: number, place: number) {
      if (id === settled || id !== latest) return;
      settled = id;
      const at = id & (room - 1);
      if (TO_SETTLE.has(kinds[at])) rows[rowOf(id)] = place;
      kinds[at] |= SEEN;
    },
    /** Says at which moment an event was seen. Only the first time counts, for afterwards it is only handed about. */
    see(id: number, moment: number) {
      if (isKept(id) && !rows[rowOf(id) + 3]) rows[rowOf(id) + 3] = moment + 1;
    },
    /** Tells everything that an event is linked to, without making anything for it. False if it was written over. */
    each(id: number, tell: (id: number, isWay: boolean) => void): boolean {
      if (!isKept(id)) return false;
      const end = id + 1 === count ? linked : rows[rowOf(id + 1) + 2];
      for (let i = rows[rowOf(id) + 2]; i < end; i++) {
        const link = ends[i & (linkRoom - 1)];
        tell(Math.abs(link), link < 0);
      }
      return true;
    },
    /** Null for one that was written over, and for what comes from nowhere. */
    get(id: number): Event | null {
      if (!isKept(id)) return null;
      const row = rowOf(id);
      const [from, by]: number[][] = [[], []];
      this.each(id, (each, isWay) => (isWay ? by : from).push(each));
      return {
        id, kind: (kinds[id & (room - 1)] & ~SEEN) as Kind, place: rows[row], under: rows[row + 1],
        from, by,
        moment: rows[row + 3] ? rows[row + 3] - 1 : null, isSeen: (kinds[id & (room - 1)] & SEEN) > 0,
      };
    },
  };
}
export type Trail = ReturnType<typeof createTrail>;
