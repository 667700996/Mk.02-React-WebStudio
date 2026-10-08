'use client';

import { useSyncExternalStore } from 'react';

export type Overlay = 'grid' | 'hud';

let state: Record<Overlay, boolean> = { grid: false, hud: false };
const listeners = new Set<() => void>();

export function toggleOverlay(overlay: Overlay, force?: boolean) {
  state = { ...state, [overlay]: force ?? !state[overlay] };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const serverState = { grid: false, hud: false };

export function useOverlays() {
  return useSyncExternalStore(subscribe, () => state, () => serverState);
}
