import { recordsTabs, type RecordsTab, type Tab } from '../fields/tabs';
import documents from './documents';
import createRecordsIndex from './records';

/** The index of each tab of the search results */
export const indices = {
  documents,
  ...Object.fromEntries(recordsTabs.map((tab) => [tab, createRecordsIndex(tab)])) as
    Record<RecordsTab, ReturnType<typeof createRecordsIndex>>,
} as const;

export type IndexKey = Tab;
export const indexKeys = Object.keys(indices) as IndexKey[];
