import { useSyncExternalStore } from 'react';
import { useMotionPaused } from '@/lib/motion';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(callback: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

/** True when loops must stand still: the system asks for it, or the visitor paused motion on the page. */
export function useReducedMotion() {
  const paused = useMotionPaused();
  const reduced = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
  return paused || reduced;
}
