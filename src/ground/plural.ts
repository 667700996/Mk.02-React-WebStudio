/** A number with the word it counts: “1 tick”, “2 ticks”, “68,719 ticks”. */
export const many = (count: number, one: string) => `${count.toLocaleString('en-US')} ${one}${count === 1 ? '' : 's'}`;
