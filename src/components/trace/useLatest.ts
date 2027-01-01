import { useRef } from 'react';

/** The newest of a value, for whatever runs later and was set up with an older one. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
