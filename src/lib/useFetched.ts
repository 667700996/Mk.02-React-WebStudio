'use client';

import { useEffect, useState, type ComponentType } from 'react';

/**
 * A component whose code is fetched when it is first wanted, so that no page pays for it before.
 * `wanted` counts the times: a fetch that failed is tried again with the next one.
 */
export function useFetched<T extends ComponentType<never>>(wanted: number, fetch: () => Promise<{ default: T }>): [T | null, boolean] {
  const [part, setPart] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted || part) return;
    let here = true;
    fetch().then((module) => here && setPart(() => module.default), () => here && setFailed(true));
    return () => {
      here = false;
      setFailed(false);
    };
    // The function is a new one at every call and always fetches the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, part]);
  return [part, failed];
}
