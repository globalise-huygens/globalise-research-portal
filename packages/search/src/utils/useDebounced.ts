import { useEffect, useState } from 'react';

/** A value that follows `value` once it has not changed for `delay` milliseconds: for what is typed */
export function useDebounced<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return settled;
}
