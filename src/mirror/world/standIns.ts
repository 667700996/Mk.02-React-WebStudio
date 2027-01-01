/** What takes the place of the modules of Node.js that the tests ask for, where a test runs in the machine of this site. */
export const STAND_INS: Readonly<Record<string, string>> = { 'node:test': 'src/mirror/world/test.ts', 'node:assert/strict': 'src/mirror/world/assert.ts' };

/** What a page would give to the program. It is run before anything else, and what it hands out can be seen by everything. */
export const AROUND = 'src/mirror/world/page.ts';
