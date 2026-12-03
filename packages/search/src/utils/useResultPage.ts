import { useCallback } from 'react';
import { defaultSearchPageSize, getRouteApi, type SearchPageSize, type SearchUrlParams } from '@globalise/router';
import { defaultSort, type Sort, toSort } from '../indices/sorts';
import type { ResultPage } from '../queries/searchQueryOptions';
import { useActiveIndex } from './useActiveIndex';

const route = getRouteApi('/search');

/**
 * Which page of the results of the open tab is shown, in which order and how many on a page. All
 * three are read from the url and written to it, in place of the entry in the history; another
 * order or size starts at the first page again.
 */
export function useResultPage(): ResultPage & {
  setPage: (page: number) => void;
  setSort: (sort: Sort) => void;
  setPageSize: (pageSize: SearchPageSize) => void;
} {
  const tab = useActiveIndex();
  const navigate = route.useNavigate();
  const page = route.useSearch({ select: (params) => params.page ?? 1 });
  const pageSize = route.useSearch({ select: ({ size }) => size ?? defaultSearchPageSize });
  const sort = toSort(route.useSearch({ select: (params) => params.sort }), tab);

  const show = useCallback((changed: Pick<SearchUrlParams, 'page' | 'sort' | 'size'>) => void navigate({
    search: (params) => ({ ...params, page: undefined, ...changed }),
    replace: true,
  }), [navigate]);

  return {
    page,
    pageSize,
    sort,
    setPage: useCallback((opened) => show({ page: opened > 1 ? opened : undefined }), [show]),
    setSort: useCallback((chosen) => show({ sort: chosen === defaultSort ? undefined : chosen }), [show]),
    setPageSize: useCallback((chosen) => show({ size: chosen === defaultSearchPageSize ? undefined : chosen }), [show]),
  };
}
