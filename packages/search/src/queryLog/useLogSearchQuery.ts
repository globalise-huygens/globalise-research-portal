import { useEffect } from 'react';
import type { IndexKey } from '../indices';
import logSearchQuery from './logSearchQuery.server';

// The query that was logged last on this page: another page, order, filter or tab of the same
// query is not a new search. Kept outside the components, which come and go with the tabs
let lastLogged: string | undefined;

/**
 * Logs a query once its results are there (`results`, their number, is undefined until then),
 * with whether a filter was on (`filtered`): the number is that with the filters. Only once per
 * query that the user searches; a failure to log is not the user's concern.
 */
export function useLogSearchQuery(query: string | undefined, tab: IndexKey, filtered: boolean, results: number | undefined) {
  useEffect(() => {
    // An emptied search bar ends the query: the same query after it is a new search
    if (!query?.trim()) {
      lastLogged = undefined;
      return;
    }
    if (results === undefined || query === lastLogged) {
      return;
    }
    lastLogged = query;
    logSearchQuery({ data: { query, tab, results, filtered } }).catch(() => undefined);
  }, [query, tab, filtered, results]);
}
