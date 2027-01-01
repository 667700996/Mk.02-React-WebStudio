'use client';

import { useSyncExternalStore } from 'react';
import type { FieldStats } from './protocol.ts';

/** One value that many components may read, and that tells them when it changes. */
function createStore<T>() {
  let current: T | null = null;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    publish(next: T | null) {
      current = next;
      listeners.forEach((listener) => listener());
    },
    use: () => useSyncExternalStore(subscribe, () => current, () => null),
    /** Whether there is one at all, for those who do not care which. */
    useSome: () => useSyncExternalStore(subscribe, () => current !== null, () => false),
  };
}

/** The field's latest self-report, shared with the performance monitor. */
export const { publish: publishFieldStats, use: useFieldStats, useSome: useFieldRuns } = createStore<FieldStats>();

/** The link's part after the # when the field runs a flow that came with it, and not its own. */
export const { publish: publishGuestFlow, use: useGuestFlow } = createStore<string>();
