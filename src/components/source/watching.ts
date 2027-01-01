/**
 * What a name in the code has come to, while a test runs beside it. The names and the run are two parts of a page that know nothing else of
 * each other, so the run leaves the way to ask here. A name stands in a line, from one letter to another.
 */
export const watching: { ask: ((line: number, from: number, to: number) => Promise<string | null>) | null } = { ask: null };
