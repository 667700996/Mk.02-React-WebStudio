/** All that the machine can do in one step. The number of a step is its place in this list. */

import type { StepBody } from './frame.ts';
import { CALLS } from './steps/calls.ts';
import { CLASSES } from './steps/classes.ts';
import { ITERATION } from './steps/iteration.ts';
import { OPERATORS } from './steps/operators.ts';
import { PROPERTIES } from './steps/properties.ts';
import { VARIABLES } from './steps/variables.ts';

const STEPS = { ...VARIABLES, ...OPERATORS, ...PROPERTIES, ...CALLS, ...ITERATION, ...CLASSES } satisfies Record<string, StepBody>;
export type Step = keyof typeof STEPS;

export const STEP_NAMES = Object.keys(STEPS) as Step[];
export const NUMBER_OF = Object.fromEntries(STEP_NAMES.map((name, i) => [name, i])) as Record<Step, number>;
export const BODIES: readonly StepBody[] = Object.values(STEPS);
