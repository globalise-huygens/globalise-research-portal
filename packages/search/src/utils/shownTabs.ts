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

/**
 * The count of a tab that is not open, which has room for a few signs: the number itself below a
 * thousand, and rounded above it, with "~" for a number that is not exactly that: "~ 3k",
 * "~ 45k", "~ 1.2M". The open tab, and the tooltip of every tab, have the number itself.
 */
export function toRoundedCountText(counted: TabCount): string {
  const { count } = counted;
  if (count === null || count < 1000) {
    return toCountText(counted);
  }
  const thousands = Math.round(count / 1000);
  const [rounded, unit, size] = thousands < 1000
    ? [thousands, 'k', 1000]
    : [Math.round(count / 100_000) / 10, 'M', 1_000_000];
  return `${rounded * size === count ? '' : '~\u00a0'}${rounded}${unit}`;
}

/**
 * In how many columns the tabs are on a narrow screen, where they are on two rows. A tab is one
 * column wide and the open tab, which has its name, two. With this many columns the tabs are on
 * two rows wherever the open tab is, and from six tabs on no tab is alone on its row: a row that
 * has room left is stretched, so one tab alone would be as wide as the screen.
 */
export const toTabColumns = (tabCount: number) => Math.ceil(tabCount / 2) + 1;
