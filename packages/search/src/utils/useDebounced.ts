import { useEffect, useState } from 'react';

/**
 * A value that follows `value` once it has not changed for `delay` milliseconds: for what is
 * typed. A value that is `urgent` is followed at once: an emptied field.
 */
export function useDebounced<T>(value: T, delay: number, urgent?: T): T {
  const [settled, setSettled] = useState(value);
  const isUrgent = urgent !== undefined && value === urgent;

  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), isUrgent ? 0 : delay);
    return () => clearTimeout(timer);
  }, [value, delay, isUrgent]);

  return isUrgent ? value : settled;
}
