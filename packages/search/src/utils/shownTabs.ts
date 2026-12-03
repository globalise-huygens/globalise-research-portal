import type { TabCount } from '../elasticsearch/countTabs';
import { tabs, type Tab } from '../fields/tabs';
import { toNumberText } from './pages';

/**
 * The tabs to show: all of them until their counts are there, and then the ones whose index has
 * records, which are the ones that were counted. The open tab is always shown.
 */
export function toShownTabs(counts: TabCount[] | undefined, activeTab: Tab): readonly Tab[] {
  return counts ? tabs.filter((tab) => tab === activeTab || counts.some((counted) => counted.tab === tab)) : tabs;
}

/** The count of a tab as its tab shows it: the number, "–" when the tab can't search the query, "?" when counting failed */
export function toCountText({ count, failed }: TabCount): string {
  if (count === null) {
    return failed ? '?' : '–';
  }
  return toNumberText(count);
}
