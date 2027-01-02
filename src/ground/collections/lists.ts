/**
 * # Many lists in one array
 *
 * Thousands of lists of small numbers that grow at their ends: the clauses in which a literal is watched, the wires that leave a gate,
 * the neighbours of a node. As thousands of arrays they would lie all over the memory. Here they lie in one, each with some room to
 * spare. A list that has filled its room moves to the end and gets twice as much, and once a third of the array is left behind like that,
 * all lists are moved up.
 *
 * The array changes when a list grows. Whoever reads `pool` in a loop has to read it anew after a push.
 */

export function createLists(count: number, room = 4) {
  let left = 0;
  let used = count * room;
  const lists = {
    pool: new Int32Array(Math.max(16, used)),
    /** Where a list begins in the pool, how many numbers it has, and for how many there is room. */
    start: Int32Array.from({ length: count }, (_, i) => i * room),
    size: new Int32Array(count),
    room: new Int32Array(count).fill(room),
    push,
    grow,
    clear,
    toArray: (list: number) => [...lists.pool.subarray(lists.start[list], lists.start[list] + lists.size[list])],
  };

  function reserve(more: number) {
    if (used + more <= lists.pool.length) return;
    if (left * 3 <= used) {
      const wider = new Int32Array(Math.max(used + more, lists.pool.length * 2));
      wider.set(lists.pool);
      lists.pool = wider;
      return;
    }
    // What moved lists left behind is taken back first, and only then is there a larger array.
    const needed = used - left + more;
    const pool = new Int32Array(needed <= lists.pool.length ? lists.pool.length : Math.max(needed, lists.pool.length * 2));
    const { start, size, room } = lists;
    let at = 0;
    for (let list = 0; list < start.length; list++) {
      for (let i = 0, from = start[list]; i < size[list]; i++) pool[at + i] = lists.pool[from + i];
      start[list] = at;
      at += room[list];
    }
    lists.pool = pool;
    used = at;
    left = 0;
  }

  function push(list: number, value: number) {
    const size = lists.size[list];
    if (size === lists.room[list]) {
      const wanted = Math.max(4, size * 2);
      reserve(wanted);
      lists.pool.copyWithin(used, lists.start[list], lists.start[list] + size);
      left += lists.room[list];
      lists.start[list] = used;
      lists.room[list] = wanted;
      used += wanted;
    }
    lists.pool[lists.start[list] + size] = value;
    lists.size[list] = size + 1;
  }

  /** Adds empty lists until there are so many. */
  function grow(total: number) {
    const before = lists.start.length;
    if (total <= before) return;
    const wider = (old: Int32Array) => {
      const next = new Int32Array(total);
      next.set(old);
      return next;
    };
    lists.start = wider(lists.start).fill(used, before);
    lists.size = wider(lists.size);
    lists.room = wider(lists.room);
  }

  function clear() {
    lists.size.fill(0);
  }

  return lists;
}
