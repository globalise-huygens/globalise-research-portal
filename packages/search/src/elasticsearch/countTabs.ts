import type { Client } from '@elastic/elasticsearch';
import type { MsearchRequestItem } from '@elastic/elasticsearch/lib/api/types';
import { isRecordsTab, tabs, type Tab } from '../fields/tabs';
import { indices } from '../indices';
import whyNotSearched from '../indices/records/whyNotSearched';
import type { SearchIndexQuery } from '../indices/indexTypes';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import { toTabFacets } from '../utils/tabFacets';
import { getSearchQuery } from './elastic.server';
import { searchTimeout } from './searchMessages';
import { createTimedCache, oneHour } from './timedCache';

export type TabCount = {
  tab: Tab;
  // How many results the tab has for the search. Null when it has none to give: the tab can't
  // search the query (indices/records/whyNotSearched.ts), or the count failed
  count: number | null;
  failed?: true;
};

/**
 * The number of results of a search on each tab, counted in one request, so that the counts
 * appear together. `facets` are the selected values of all tabs: each tab is counted with its own.
 * A tab whose index has no records at all is left out: it is not shown.
 */
export default async function countTabs(
  elastic: Client,
  { query, facets, queryExpansions }: GlobaliseSearchState,
): Promise<TabCount[]> {
  const shown = await cached('tabs', () => findTabsWithRecords(elastic));

  const searches = await Promise.all(shown.map(async (tab) => {
    if (isRecordsTab(tab) && whyNotSearched(query, tab)) {
      return 'not searched';
    }
    const index: SearchIndexQuery = indices[tab];
    try {
      const search = await getSearchQuery(elastic, index, query, { selected: toTabFacets(facets, tab), expansions: queryExpansions });
      return toCount(index, search ?? { match_all: {} });
    } catch {
      // A query that one index can't compile is still counted on the others
      return 'failed';
    }
  }));

  const counted = searches.flatMap((search) => (typeof search === 'string' ? [] : [search]));
  const totals = counted.length > 0
    ? (await elastic.msearch({ searches: counted.flat() })).responses.map(toTotal)
    : [];

  let position = 0;
  return shown.map((tab, at): TabCount => {
    const search = searches[at];
    if (search === 'not searched') {
      return { tab, count: null };
    }
    const total = search === 'failed' ? null : totals[position++];
    return total === null ? { tab, count: null, failed: true } : { tab, count: total };
  });
}

// The tabs whose index has records, in their order. A count that failed is no count of 0: that
// tab stays, rather than be gone for as long as this answer is kept
async function findTabsWithRecords(elastic: Client): Promise<Tab[]> {
  const { responses } = await elastic.msearch({
    searches: tabs.flatMap((tab) => toCount(indices[tab], { match_all: {} })),
  });
  return tabs.filter((_tab, at) => toTotal(responses[at]) !== 0);
}

function toCount({ esIndex, runtimeMappings }: SearchIndexQuery, query: object): [MsearchRequestItem, MsearchRequestItem] {
  // Elasticsearch stops a count that takes too long, as it does for the results
  return [{ index: esIndex }, { size: 0, track_total_hits: true, timeout: searchTimeout, runtime_mappings: runtimeMappings, query }];
}

// The number of hits of one search of the request, or null when that search failed or was stopped
function toTotal(response: unknown): number | null {
  const { error, timed_out: timedOut, hits } = response as {
    error?: unknown; timed_out?: boolean; hits?: { total?: number | { value: number } };
  };
  if (error || timedOut || hits?.total === undefined) {
    return null;
  }
  return typeof hits.total === 'number' ? hits.total : hits.total.value;
}

// Which indexes have records changes with a new index, not with a search
const cached = createTimedCache({ maxAge: oneHour, maxEntries: 1, maxKeyLength: 10 });
