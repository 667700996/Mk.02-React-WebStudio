/** A machine with everything in it that a program may expect to find. */

import type { Machine } from '../frame.ts';
import { Engine } from '../machine.ts';
import { addBinary } from './binary.ts';
import { addCollections } from './collections.ts';
import { addDates } from './dates.ts';
import { addIterators } from './iterators.ts';
import { addJson } from './json.ts';
import { addLists } from './lists.ts';
import { addLocale } from './locale.ts';
import { addMemory } from './memory.ts';
import { addNumbers } from './numbers.ts';
import { addObjects } from './objects.ts';
import { addPatterns } from './patterns.ts';
import { addProxies } from './proxies.ts';
import { addTexts } from './texts.ts';
import { addWaiting } from './waiting.ts';

/** `steps`: how many the program may take. */
export function createMachine(steps = Infinity): Machine {
  const machine = new Engine(steps);
  for (const add of [addObjects, addWaiting, addLists, addIterators, addCollections, addTexts, addNumbers, addJson, addMemory, addDates, addLocale, addProxies, addPatterns, addBinary]) add(machine);
  return machine;
}
