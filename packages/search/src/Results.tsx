import { Suspense, useCallback, useEffect, useRef } from 'react';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { usePagination, useSearchState } from '@knaw-huc/faceted-search-react';
import { toDocumentHref, useSearch } from '@globalise/router';
import searchQueryOptions from './queries/searchQueryOptions';
import getSearchState from './utils/getSearchState';
import Result from './Result';
import classes from './Results.module.css';
import type { DocumentIndexModel } from './indices/indexTypes';
import type { DocumentSearchResult } from './indices/documents/documentsTypes';
import { DocumentResultContent } from './indices/documents/DocumentResultContent';
import { useActiveIndex } from './utils/useActiveIndex';

import { useTermSelection } from './queryExpansion/TermSelectionProvider';

const isDocument = (result: DocumentIndexModel): result is DocumentSearchResult => result.type === 'document';

export default function Results() {
  const { selectedExpansions } = useTermSelection();

  // Wait for the query expansions, so the search does not run twice (first without and then with expansions)
  if (!selectedExpansions) {
    return 'Loading...';
  }

  return (
    <Suspense fallback={'Loading...'}>
      <ResultPages selectedExpansions={selectedExpansions}/>
    </Suspense>
  );
}

function ResultPages({ selectedExpansions }: { selectedExpansions: Record<string, string[]> }) {
  const { pageSize } = usePagination();
  const state = useSearchState();
  const activeIndex = useActiveIndex();
  const {
    data: { pages },
    fetchNextPage,
    isFetchingNextPage,
  } = useSuspenseInfiniteQuery(searchQueryOptions(activeIndex, getSearchState(state, selectedExpansions), pageSize));
  const loadingResultsRef = useRef<HTMLDivElement>(null);

  const observerCallback = useCallback((entries: IntersectionObserverEntry[]) => {
    const target = entries[0];
    if (target.isIntersecting) {
      void fetchNextPage();
    }
  }, [fetchNextPage]);

  useEffect(() => {
    const observer = new IntersectionObserver(observerCallback);
    if (loadingResultsRef.current) {
      observer.observe(loadingResultsRef.current);
    }
    return () => observer.disconnect();
  }, [observerCallback]);

  return (
    <div className={classes.results}>
      <ul>
        {pages.map((pageItems, idx) =>
          <ResultItems key={idx} items={pageItems}/>)}
      </ul>

      <div className={classes.loadingResults} ref={loadingResultsRef}>
        {isFetchingNextPage && 'Loading...'}
      </div>
    </div>
  );
}

function ResultItems({ items }: { items: DocumentIndexModel[] }) {
  const urlParams = useSearch({ from: '/search' });
  return (
    <>
      {items.map((result) => {
        const href = isDocument(result)
          ? toDocumentHref(result.name, urlParams)
          : undefined;

        return (
          <Result
            key={result.id}
            type={result.type}
            begin={result.begin}
            end={result.end}
            title={result.title}
            href={href}
            subline={result.subline}
          >
            {isDocument(result) && <DocumentResultContent result={result}/>}
          </Result>
        );
      })}
    </>
  );
}
