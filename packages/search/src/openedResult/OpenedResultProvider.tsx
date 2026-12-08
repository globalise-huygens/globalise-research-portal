import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { ArrivalContext } from './arrivalContext';
import { readOpenedResult } from './openedResult';

/**
 * Brings the search back to the result that was opened in the viewer last. What was opened is
 * read once, when the page opens, and is gone once it is shown: the page comes back to it when
 * someone arrives, and not at every list after that (another tab and back, a filter on and off).
 */
export function OpenedResultProvider({ children }: { children: ReactNode }) {
  const [opened, setOpened] = useState(readOpenedResult);
  const onShown = useCallback(() => setOpened(undefined), []);
  const arrival = useMemo(() => ({ opened, onShown }), [opened, onShown]);
  return <ArrivalContext value={arrival}>{children}</ArrivalContext>;
}
