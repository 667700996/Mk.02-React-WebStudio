/**
 * What the page may ask of the field that runs, whoever draws it. The field lends its ear while it is there, and nobody who asks has to
 * know where it is or what it is made of.
 */

import type { Simulation } from './backend.ts';

/** A flow and the part of a link that carries it, which is empty for the site's own. */
export type Asked = { simulation: Simulation; hash: string };
type Ear = (asked: Asked) => Promise<boolean>;

let ear: Ear | null = null;

/** Hands over how the field is asked. Returns the way to take it back. */
export function lendEar(to: Ear): () => void {
  ear = to;
  return () => {
    if (ear === to) ear = null;
  };
}

/** Resolves to whether the flow is in force. It is not if this GPU refused it, if another overtook it, or if there is no field. */
export const askField = (asked: Asked): Promise<boolean> => (ear ? ear(asked) : Promise.resolve(false));
