import { toRuntimeMappings } from '../../elasticsearch/storedFields';
import { tabFacets } from '../../fields/facets';
import { tabDefinitions, type RecordsTab } from '../../fields/tabs';
import type { SearchIndex } from '../indexTypes';
import resolveQuery from '../resolveQuery.server';
import compileRecordsQuery from './compileRecordsQuery';
import type { ElasticRecord, RecordSearchResult } from './recordsTypes';
import { getLabelledIds, toRecordResult } from './toResult';
import whyNotSearched from './whyNotSearched';

/**
 * The index of a tab with records: persons, places, ships and the other object types. The object
 * indexes are built alike, so they share a compiler and a result; what differs per tab is in the
 * field registry and the tab definitions.
 */
export default function createRecordsIndex(tab: RecordsTab): SearchIndex<ElasticRecord, RecordSearchResult> {
  const { label, icon, index, dates, details = [], partOf } = tabDefinitions[tab];
  return {
    key: tab,
    label,
    icon,
    esIndex: index,
    compile: async (query, { elastic, expansions }) => (whyNotSearched(query, tab)
      ? null
      : compileRecordsQuery(query, { tab, resolved: await resolveQuery(elastic, query, tab), expansions })),
    facets: tabFacets[tab],
    runtimeMappings: toRuntimeMappings(tabFacets[tab]),
    source: ['id', 'label', 'title', ...(dates ? [dates.begin, dates.end] : []), ...details, ...(partOf ? [partOf] : [])],
    getLabelledIds: (hit) => getLabelledIds(tab, hit),
    toResult: (hit, labels) => toRecordResult(tab, hit, labels),
  };
}
