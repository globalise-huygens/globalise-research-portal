import { createContext } from 'react';
import type { OpenedResult } from './openedResult';

export type Arrival = {
  // The result that the page comes back to, until it is shown
  opened?: OpenedResult;
  onShown: () => void;
};

/** What the search comes back to when it opens: filled by `OpenedResultProvider`, read with the hooks of `useOpenedResult.ts` */
export const ArrivalContext = createContext<Arrival>({ onShown: () => undefined });
