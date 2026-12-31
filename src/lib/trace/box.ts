/** Where a particle can be: x, y, age and seed. Beyond its edges it is born again. */
export const BOX: ReadonlyArray<readonly [low: number, high: number]> = [[-0.02, 1.02], [-0.02, 1.02], [0, 1], [0, 1]].map(([low, high]) => [Math.fround(low), Math.fround(high)] as const);

/** Whether a particle has a place. What is no number is in no box. */
export const inBox = (state: ArrayLike<number>) => BOX.every(([low, high], k) => state[k] >= low && state[k] <= high);
