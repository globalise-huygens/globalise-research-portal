import { useCallback } from 'react';
import { usePagination, useSearchState } from '@knaw-huc/faceted-search-react';
import { defaultSearchPageSize, getRouteApi, type SearchPageSize } from '@globalise/router';
import { defaultSort, type Sort, toSort } from '../indices/sorts';
import type { ResultPage } from '../queries/searchQueryOptions';
import { useActiveIndex } from './useActiveIndex';

const route = getRouteApi('/search');

/**
 * Which page of the results of the open tab is shown, in which order and how many on a page. All
 * three are in the url; a new order or size starts at the first page again.
 */
export function useResultPage(): ResultPage & {
  setPage: (page: number) => void;
  setSort: (sort: Sort) => void;
  setPageSize: (pageSize: SearchPageSize) => void;
} {
  const tab = useActiveIndex();
  const navigate = route.useNavigate();
  const { page, setPage } = usePagination();
  const sort = toSort(useSearchState().sort, tab);
  const pageSize = route.useSearch({ select: ({ size }) => size ?? defaultSearchPageSize });

  const setSort = useCallback((chosen: Sort) => void navigate({
    search: (params) => ({ ...params, sort: chosen === defaultSort ? undefined : chosen, page: undefined }),
    replace: true,
  }), [navigate]);

  const setPageSize = useCallback((chosen: SearchPageSize) => void navigate({
    search: (params) => ({ ...params, size: chosen === defaultSearchPageSize ? undefined : chosen, page: undefined }),
    replace: true,
  }), [navigate]);

  return { page, pageSize, sort, setPage, setSort, setPageSize };
}
