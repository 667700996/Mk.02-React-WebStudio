'use client';

import { useSyncExternalStore } from 'react';
import type { FieldStats } from './protocol.ts';

/** The field's latest self-report, shared with the performance monitor. */
let current: FieldStats | null = null;
const listeners = new Set<() => void>();

export function publishFieldStats(stats: FieldStats | null) {
  current = stats;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useFieldStats() {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
