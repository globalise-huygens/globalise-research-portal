import { cn } from '@globalise/design';
import { FacetedSearch, type Facets } from '@knaw-huc/faceted-search-react';
import { getRouteApi } from '@globalise/router';
import { facetsByStateKey } from './fields/facets';
import Layout from './Layout';
import { OpenedResultProvider } from './openedResult/OpenedResultProvider';
import { TermSelectionProvider } from './queryExpansion/TermSelectionProvider';
import { toSearchState, toSearchUrlParams } from './url';

import '@globalise/design/styles.css';
import classes from './Search.module.css';

const route = getRouteApi('/search');

// The facets of every tab, by their key in the url: the search state holds the selection of each tab
const facetsObj: Facets = Object.fromEntries([...facetsByStateKey].map(([key, { label }]) => [key, { label }]));

export default function Search({ autoFocus = false }: { autoFocus?: boolean }) {
  const urlParams = route.useSearch();
  const navigate = route.useNavigate();

  return (
    <main className={cn(classes.theme, classes.search)}>
      <FacetedSearch
        facets={facetsObj}
        state={toSearchState(urlParams)}
        // A new query is a new entry in the history, so that the back button returns to the query
        // before it; a filter, the sort or the page replaces the entry
        onStateChange={(state) => void navigate({
          search: toSearchUrlParams(state, urlParams),
          replace: (state.query ?? '') === (urlParams.q ?? ''),
        })}
      >
        <TermSelectionProvider>
          <OpenedResultProvider>
            <Layout autoFocus={autoFocus} />
          </OpenedResultProvider>
        </TermSelectionProvider>
      </FacetedSearch>
    </main>
  );
}
