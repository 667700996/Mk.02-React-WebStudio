'use client';

import { useSyncExternalStore } from 'react';

/**
 * Field measurement of this visit, collected with the same browser primitives
 * the web-vitals library builds on. One store feeds every consumer.
 */
export type Rating = 'good' | 'needs-improvement' | 'poor';

export type VitalsSnapshot = {
  lcp: number | null; // ms
  cls: number | null; // unitless
  inp: number | null; // ms, worst interaction latency (approximates p98 for short visits)
  ttfb: number | null; // ms
  jsBytes: number | null; // compressed script bytes for this document
  interactions: number;
};

const thresholds = {
  lcp: [2500, 4000],
  cls: [0.1, 0.25],
  inp: [200, 500],
  ttfb: [800, 1800],
} as const;

export function rate(metric: keyof typeof thresholds, value: number): Rating {
  const [good, poor] = thresholds[metric];
  return value <= good ? 'good' : value <= poor ? 'needs-improvement' : 'poor';
}

const empty: VitalsSnapshot = { lcp: null, cls: null, inp: null, ttfb: null, jsBytes: null, interactions: 0 };

let snapshot = empty;
let started = false;
let scheduled = false;
const listeners = new Set<() => void>();

function update(patch: Partial<VitalsSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  if (scheduled) return;
  scheduled = true;
  // Coalesce bursts of entries into one notification per frame.
  requestAnimationFrame(() => {
    scheduled = false;
    listeners.forEach((listener) => listener());
  });
}

function observe(type: string, callback: (entries: PerformanceEntry[]) => void, options: Record<string, unknown> = {}) {
  if (!PerformanceObserver.supportedEntryTypes?.includes(type)) return;
  new PerformanceObserver((list) => callback(list.getEntries())).observe({ type, buffered: true, ...options } as PerformanceObserverInit);
}

type LayoutShift = PerformanceEntry & { value: number; hadRecentInput: boolean };
type EventTiming = PerformanceEntry & { interactionId?: number };

function start() {
  if (started || typeof window === 'undefined' || !('PerformanceObserver' in window)) return;
  started = true;

  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (navigation) update({ ttfb: Math.max(0, navigation.responseStart) });

  const measureScripts = () => {
    const bytes = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
      .filter((entry) => entry.initiatorType === 'script' || /\.js(\?|$)/.test(entry.name))
      .reduce((sum, entry) => sum + (entry.encodedBodySize || entry.transferSize || 0), 0);
    if (bytes) update({ jsBytes: bytes });
  };
  measureScripts();
  observe('resource', measureScripts);

  observe('largest-contentful-paint', (entries) => {
    const last = entries[entries.length - 1];
    if (last) update({ lcp: last.startTime });
  });

  // CLS: largest session window (gaps < 1s, window < 5s), per the metric definition.
  let sessionValue = 0;
  let sessionStart = 0;
  let sessionLast = 0;
  let cls = 0;
  update({ cls: 0 });
  observe('layout-shift', (entries) => {
    (entries as LayoutShift[]).forEach((entry) => {
      if (entry.hadRecentInput) return;
      const fresh = entry.startTime - sessionLast > 1000 || entry.startTime - sessionStart > 5000;
      if (fresh) {
        sessionValue = 0;
        sessionStart = entry.startTime;
      }
      sessionValue += entry.value;
      sessionLast = entry.startTime;
      cls = Math.max(cls, sessionValue);
    });
    update({ cls });
  });

  // INP: longest event duration per interaction, worst interaction wins.
  const interactions = new Map<number, number>();
  observe(
    'event',
    (entries) => {
      (entries as EventTiming[]).forEach((entry) => {
        if (!entry.interactionId) return;
        interactions.set(entry.interactionId, Math.max(interactions.get(entry.interactionId) ?? 0, entry.duration));
      });
      if (!interactions.size) return;
      update({ inp: Math.max(...interactions.values()), interactions: interactions.size });
    },
    { durationThreshold: 16 },
  );
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useVitals() {
  return useSyncExternalStore(subscribe, () => snapshot, () => empty);
}

export const formatMs = (value: number | null) =>
  value === null ? '—' : value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${Math.round(value)} ms`;

export const formatBytes = (value: number | null) => (value === null ? '—' : `${(value / 1024).toFixed(0)} kB`);
