import { useMemo } from 'react';
import { useSearchFacet } from '@knaw-huc/faceted-search-react';
import getQueryErrors from './getQueryErrors';

/** Whether the query of the page can be searched. One with an error is held back: not searched, and not counted */
export function useCanBeSearched(): boolean {
  const { query } = useSearchFacet();
  return useMemo(() => getQueryErrors(query ?? '').length === 0, [query]);
}
