/** A number with the word it counts: “1 tick”, “2 ticks”, “68,719 ticks”. */
export const many = (count: number, one: string) => `${count.toLocaleString('en-US')} ${one}${count === 1 ? '' : 's'}`;
/** Several things in a row: “a”, “a and b”, “a, b and c”. */
export const listed = (all: readonly string[]) => [all.slice(0, -1).join(', '), ...all.slice(-1)].filter(Boolean).join(' and ');
