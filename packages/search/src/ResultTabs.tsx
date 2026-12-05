import { type ReactNode, useId } from 'react';
import { Tab as AriaTab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@globalise/router';
import { cn, EntityTag } from '@globalise/design';
import type { TabCount } from './elasticsearch/countTabs';
import { defaultTab, isRecordsTab, tabDefinitions, type Tab } from './fields/tabs';
import whyNotSearched from './indices/records/whyNotSearched';
import tabCountsQueryOptions from './queries/tabCountsQueryOptions';
import { noSearch } from './utils/getSearchState';
import { toCountText, toShownTabs } from './utils/shownTabs';
import { useActiveIndex } from './utils/useActiveIndex';
import { useCanBeSearched } from './utils/useCanBeSearched';
import { useAllTabsSearchState } from './utils/useGlobaliseSearchState';
import RequestError from './RequestError';
import classes from './ResultTabs.module.css';

const route = getRouteApi('/search');

/**
 * The tabs of the search results: the documents, and the records of each object type, each with
 * the number of results of the search. The open tab is in the url, so the back button returns to
 * the tab before. `children` are the results of the open tab.
 */
export default function ResultTabs({ children }: { children: ReactNode }) {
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
  const isCounting = canBeSearched && !isError && (searchState === undefined || counts === undefined || isPlaceholderData);

  const openTab = (tab: Tab) => void navigate({
    // The documents are the tab of a url without one
    search: (params) => ({ ...params, tab: tab === defaultTab ? undefined : tab, page: undefined }),
  });

  return (
    <Tabs className={classes.resultTabs} selectedKey={activeTab} keyboardActivation="manual"
      onSelectionChange={(key) => openTab(key as Tab)}>
      <div className={classes.tabsRow} data-test="result-tabs" aria-busy={isCounting}>
        <TabList aria-label="Results by type" className={cn('toggle-group', classes.tabs)} data-size="compact">
          {toShownTabs(counts, activeTab).map((tab) => {
            const reason = isRecordsTab(tab) ? whyNotSearched(searchState?.query, tab) : undefined;
            return (
              <AriaTab key={tab} id={tab} className={cn('toggle', classes.tab)} data-size="compact"
                data-test={`result-tab-${tab}`} aria-describedby={reason ? `${reasonsId}-${tab}` : undefined}>
                <EntityTag type={tabDefinitions[tab].icon} className={classes.icon}/>
                {/* The reason shows when the pointer is on the tab */}
                <span title={reason}>
                  <span className={classes.label}>{tabDefinitions[tab].label}{' '}</span>
                  <TabCountText count={counts?.find((counted) => counted.tab === tab)} reason={reason}
                    isCounting={isCounting}/>
                </span>
                {reason && <span id={`${reasonsId}-${tab}`} hidden>{reason}</span>}
              </AriaTab>
            );
          })}
        </TabList>
      </div>

      {isError && <RequestError message="The number of results per tab could not be loaded."
        onRetry={() => void refetch()}/>}

      <TabPanel id={activeTab} className={classes.panel}>
        {children}
      </TabPanel>
    </Tabs>
  );
}

function TabCountText({ count, reason, isCounting }: { count?: TabCount; reason?: string; isCounting: boolean }) {
  // What the tab can't search is known without the server
  if (reason) {
    return <span className={classes.count} data-test="tab-count"><Bracket>(</Bracket>–<Bracket>)</Bracket></span>;
  }
  if (!count) {
    return null;
  }
  return (
    <span className={cn(classes.count, isCounting && classes.counting)} data-test="tab-count">
      <Bracket>(</Bracket>{toCountText(count)}<Bracket>)</Bracket>
    </span>
  );
}

// Around a count that comes after the name of its tab: not shown where the tab has no name
function Bracket({ children }: { children: string }) {
  return <span className={classes.bracket}>{children}</span>;
}
