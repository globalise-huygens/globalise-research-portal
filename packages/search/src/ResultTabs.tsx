import { type CSSProperties, type ReactNode, useId, useState } from 'react';
import { Tab as AriaTab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@globalise/router';
import { cn, EntityTag } from '@globalise/design';
import type { TabCount } from './elasticsearch/countTabs';
import { defaultTab, isRecordsTab, tabDefinitions, type Tab } from './fields/tabs';
import whyNotSearched from './indices/records/whyNotSearched';
import tabCountsQueryOptions from './queries/tabCountsQueryOptions';
import { noSearch } from './utils/getSearchState';
import { toCountText, toRoundedCountText, toShownTabs, toTabColumns } from './utils/shownTabs';
import { useActiveIndex } from './utils/useActiveIndex';
import { useCanBeSearched } from './utils/useCanBeSearched';
import { stickyRowAttribute } from './utils/useStickyHeights';
import { useAllTabsSearchState } from './utils/useGlobaliseSearchState';
import Hint from './Hint';
import RequestError from './RequestError';
import { ResultsBarSlotContext } from './ResultsBarSlot';
import classes from './ResultTabs.module.css';
import segmentedClasses from './Segmented.module.css';

const route = getRouteApi('/search');

type ResultTabsProps = {
  // The filters of the open tab: under the tabs, next to its results
  filters: ReactNode;
  // The results of the open tab
  children: ReactNode;
};

/**
 * The tabs of the search results: the documents, and the records of each object type, each with
 * the number of results of the search. They are one group of buttons, as "Scan | Text" of the
 * viewer: the open tab has its icon, its name and its count, the others their icon and a rounded
 * count, with the name and the count itself in a tooltip. The open tab is in the url, so the back
 * button returns to the tab before. Under the tabs is what belongs to the open one: its filters
 * and its results. The row of the tabs stays under the search bar while those scroll.
 */
export default function ResultTabs({ filters, children }: ResultTabsProps) {
  const activeTab = useActiveIndex();
  const navigate = route.useNavigate();
  const searchState = useAllTabsSearchState();
  // A query with an error is not searched (Results.tsx), so it is not counted: the tabs have no counts
  const canBeSearched = useCanBeSearched();
  const { data, isPlaceholderData, isError, refetch } = useQuery({
    ...tabCountsQueryOptions(searchState ?? noSearch),
    enabled: searchState !== undefined && canBeSearched,
  });
  const counts = canBeSearched ? data : undefined;
  const reasonsId = useId();
  const [resultsBarSlot, setResultsBarSlot] = useState<HTMLElement | null>(null);
  const isCounting = canBeSearched && !isError && (searchState === undefined || counts === undefined || isPlaceholderData);

  const shownTabs = toShownTabs(counts, activeTab);

  const openTab = (tab: Tab) => void navigate({
    // The documents are the tab of a url without one
    search: (params) => ({ ...params, tab: tab === defaultTab ? undefined : tab, page: undefined }),
  });

  return (
    <Tabs className={classes.resultTabs} selectedKey={activeTab} keyboardActivation="manual"
      onSelectionChange={(key) => openTab(key as Tab)}>
      {/* The row sticks under the search bar: the page measures it (utils/useStickyHeights.ts) */}
      <div className={classes.tabsRow} data-test="result-tabs" aria-busy={isCounting} {...{ [stickyRowAttribute]: '' }}>
        {/* On a phone the tabs are on two rows, in so many columns (ResultTabs.module.css) */}
        <TabList aria-label="Results by type" className={cn('toggle-group', segmentedClasses.segmented, classes.tabs)}
          data-size="compact" style={{ '--tab-columns': toTabColumns(shownTabs.length) } as CSSProperties}>
          {shownTabs.map((tab) => {
            const { label, icon } = tabDefinitions[tab];
            const reason = isRecordsTab(tab) ? whyNotSearched(searchState?.query, tab) : undefined;
            const count = counts?.find((counted) => counted.tab === tab);
            return (
              <AriaTab key={tab} id={tab} className={cn('toggle', classes.tab)} data-size="compact"
                data-test={`result-tab-${tab}`} aria-describedby={reason ? `${reasonsId}-${tab}` : undefined}>
                {/* The name and the count itself, or why the tab has none, when the pointer is on the tab */}
                <Hint className={classes.content} label={reason ?? toTooltip(label, count)}>
                  <EntityTag type={icon} className={classes.icon}/>
                  <span className={classes.label}>{label}{' '}</span>
                  <TabCountText count={count} reason={reason} isOpen={tab === activeTab} isCounting={isCounting}/>
                </Hint>
                {reason && <span id={`${reasonsId}-${tab}`} hidden>{reason}</span>}
              </AriaTab>
            );
          })}
        </TabList>
        {/* The number and the order of the results of the open tab, which the results put here */}
        <div className={classes.ofResults} ref={setResultsBarSlot}/>
      </div>

      {isError && <RequestError message="The number of results per tab could not be loaded."
        onRetry={() => void refetch()}/>}

      {/* The filters are in the panel of the tab: they are of the open tab, as its results are.
          And only what is in a panel is drawn once: the tabs themselves are also drawn out of
          sight, to be counted, which a tree of filter values can't be */}
      <TabPanel id={activeTab} className={classes.ofTab}>
        {filters}
        <ResultsBarSlotContext value={resultsBarSlot}>
          <div className={classes.results} data-test="results-of-tab">{children}</div>
        </ResultsBarSlotContext>
      </TabPanel>
    </Tabs>
  );
}

const toTooltip = (label: string, count?: TabCount) => (count?.count == null ? label : `${label}: ${toCountText(count)}`);

type TabCountTextProps = {
  count?: TabCount;
  reason?: string;
  // The open tab has its count as it is; another tab has a rounded one
  isOpen: boolean;
  isCounting: boolean;
};

function TabCountText({ count, reason, isOpen, isCounting }: TabCountTextProps) {
  // What the tab can't search is known without the server
  if (reason) {
    return <span className={classes.count} data-test="tab-count"><Bracket>(</Bracket>–<Bracket>)</Bracket></span>;
  }
  if (!count) {
    return null;
  }
  return (
    <span className={cn(classes.count, isCounting && classes.counting)} data-test="tab-count" data-count={count.count ?? undefined}>
      <Bracket>(</Bracket>{isOpen ? toCountText(count) : toRoundedCountText(count)}<Bracket>)</Bracket>
    </span>
  );
}

// Around a count: not shown on a phone, where a tab has little room
function Bracket({ children }: { children: string }) {
  return <span className={classes.bracket}>{children}</span>;
}
