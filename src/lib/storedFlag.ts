/**
 * A yes/no choice the visitor makes once and keeps: persisted, shared between open tabs, and
 * readable outside React. Storage can be unavailable (private mode); the choice then lasts for
 * the page view.
 */
export function createStoredFlag(key: string, value: string, apply: (on: boolean) => void = () => {}) {
  const listeners = new Set<() => void>();
  let current: boolean | null = null;

  const read = () => {
    try {
      return localStorage.getItem(key) === value;
    } catch {
      return false;
    }
  };

  const get = () => (current ??= read());

  const commit = (on: boolean) => {
    current = on;
    apply(on);
    listeners.forEach((listener) => listener());
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) commit(read());
  };

  return {
    get,
    set(on: boolean) {
      try {
        if (on) localStorage.setItem(key, value);
        else localStorage.removeItem(key);
      } catch {
        // Still applies to this page view.
      }
      commit(on);
    },
    subscribe(listener: () => void) {
      if (!listeners.size) window.addEventListener('storage', onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener('storage', onStorage);
      };
    },
  };
}
