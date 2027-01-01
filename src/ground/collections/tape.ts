/** A row of whole numbers that grows at its end. `data` is exchanged for a longer array when it is full. */
export function createTape(room = 1 << 12) {
  const tape = {
    data: new Int32Array(room),
    size: 0,
    push(value: number) {
      if (tape.size === tape.data.length) {
        const longer = new Int32Array(tape.data.length * 2);
        longer.set(tape.data);
        tape.data = longer;
      }
      tape.data[tape.size++] = value;
    },
    written: () => tape.data.subarray(0, tape.size),
  };
  return tape;
}
