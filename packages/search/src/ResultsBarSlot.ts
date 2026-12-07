import { createContext } from 'react';

/**
 * The place at the end of the row of the tabs, for what the results say about themselves: which
 * of them are shown, and their order (ResultsBar.tsx). The tabs keep the place (ResultTabs.tsx);
 * null until their row is on the page.
 */
export const ResultsBarSlotContext = createContext<HTMLElement | null>(null);
