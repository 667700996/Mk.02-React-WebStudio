/**
 * # A heap that knows where everything is
 *
 * Gives out the member with the highest score, and lets the score of any member change while it waits. That needs the place of each
 * member in the heap, which a plain priority queue does not keep. Members are the numbers from 0 up; the scores belong to whoever made
 * the heap, who says when one has changed.
 */

/** `above(a, b)`: a has to come out before b. */
export function createHeap(above: (a: number, b: number) => boolean) {
  const heap: number[] = [];
  /** Where a member stands in the heap, or −1. */
  const place: number[] = [];

  function rise(at: number) {
    const member = heap[at];
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (!above(member, heap[parent])) break;
      heap[at] = heap[parent];
      place[heap[at]] = at;
      at = parent;
    }
    heap[at] = member;
    place[member] = at;
  }

  function sink(at: number) {
    const member = heap[at];
    for (;;) {
      let child = 2 * at + 1;
      if (child >= heap.length) break;
      if (child + 1 < heap.length && above(heap[child + 1], heap[child])) child += 1;
      if (!above(heap[child], member)) break;
      heap[at] = heap[child];
      place[heap[at]] = at;
      at = child;
    }
    heap[at] = member;
    place[member] = at;
  }

  const has = (member: number) => (place[member] ?? -1) >= 0;

  return {
    has,
    size: () => heap.length,
    add(member: number) {
      if (has(member)) return;
      while (place.length < member) place.push(-1);
      place[member] = heap.push(member) - 1;
      rise(place[member]);
    },
    /** Takes out the first. The heap must not be empty. */
    take(): number {
      const top = heap[0];
      const last = heap.pop()!;
      place[top] = -1;
      if (heap.length > 0) {
        heap[0] = last;
        sink(0);
      }
      return top;
    },
    raised(member: number) {
      if (has(member)) rise(place[member]);
    },
  };
}
