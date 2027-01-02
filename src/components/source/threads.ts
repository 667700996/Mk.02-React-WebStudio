/** How far a thread leaves the code to the left: at least, at most, and for each row that it goes past. */
const [NEAR, FAR, EACH] = [7, 22, 0.02];

/**
 * Threads in the margin of the code, from the lines that a value was made from to the line where it was worked out. The further apart two
 * lines are, the further out their thread runs, so that none hides another.
 */
export function createThreads() {
  const around = document.querySelector<HTMLElement>('.code-reader')!;
  const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  picture.classList.add('threads');
  picture.setAttribute('aria-hidden', 'true');
  let ends: { to: HTMLElement | null; from: readonly HTMLElement[] } = { to: null, from: [] };

  function lay() {
    const frame = around.getBoundingClientRect();
    /** The middle of the first row of letters, where the line has its number. */
    const placeOf = (row: HTMLElement) => {
      const box = row.getBoundingClientRect();
      const high = Number.parseFloat(getComputedStyle(row).lineHeight) || box.height;
      return { x: box.left - frame.left, y: box.top - frame.top + Math.min(box.height, high) / 2 };
    };
    const { to, from } = ends;
    const end = to && placeOf(to);
    picture.replaceChildren(...(end ? from.map(placeOf) : []).map(({ x, y }) => {
      const out = Math.min(FAR, NEAR + Math.abs(y - end!.y) * EACH);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const turn = Math.min(out, Math.abs(y - end!.y) / 2);
      const way = Math.sign(end!.y - y);
      path.setAttribute('d', `M${x} ${y}C${x - out} ${y} ${x - out} ${y} ${x - out} ${y + way * turn}V${end!.y - way * turn}C${x - out} ${end!.y} ${x - out} ${end!.y} ${end!.x} ${end!.y}`);
      path.setAttribute('pathLength', '1');
      return path;
    }));
    if (end) around.append(picture);
    else picture.remove();
  }

  return {
    draw(to: HTMLElement | null, from: readonly HTMLElement[]) {
      ends = { to, from };
      lay();
    },
    /** The rows may have moved. */
    lay,
    end: () => picture.remove(),
  };
}
