import { tabDefinitions, type RecordsTab } from '../../fields/tabs';
import type { SearchIndex } from '../indexTypes';
import resolveQuery from '../resolveQuery.server';
import compileRecordsQuery from './compileRecordsQuery';
import { RecordResultContent } from './RecordResultContent';
import type { ElasticRecord, RecordSearchResult } from './recordsTypes';
import { toRecordResult } from './toResult';
import whyNotSearched from './whyNotSearched';

/**
 * The index of a tab with records: persons, places, ships and the other object types. The object
 * indexes are built alike, so they share a compiler and a result; what differs per tab is in the
 * field registry and the tab definitions.
 */
export default function createRecordsIndex(tab: RecordsTab): SearchIndex<ElasticRecord, RecordSearchResult> {
  const { label, icon, index } = tabDefinitions[tab];
  return {
    key: tab,
    label,
    icon,
    esIndex: index,
    compile: async (query, { elastic, expansions }) => (whyNotSearched(query, tab)
      ? null
      : compileRecordsQuery(query, { tab, resolved: await resolveQuery(elastic, query, tab), expansions })),
    // The facets of the records are task 7
    hierarchyFacets: {},
    rangeFacets: {},
    source: ['id', 'label', 'title', 'description'],
    toResult: (hit) => toRecordResult(tab, hit),
    ResultComponent: RecordResultContent,
  };
}
