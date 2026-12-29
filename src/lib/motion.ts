import { useSyncExternalStore } from 'react';
import { createStoredFlag } from '@/lib/storedFlag';
import { MOTION_STORAGE_KEY } from '@/lib/themeScript';

/**
 * The page's own pause control (WCAG 2.2.2): it stops everything that moves by itself — the
 * field, the artworks, the status dot — on every page, until the visitor starts it again.
 */
export const motionPaused = createStoredFlag(MOTION_STORAGE_KEY, 'paused', (paused) => {
  if (paused) document.documentElement.dataset.motion = 'paused';
  else delete document.documentElement.dataset.motion;
});

export const useMotionPaused = () => useSyncExternalStore(motionPaused.subscribe, motionPaused.get, () => false);
