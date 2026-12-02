import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { usePagination, useSearchFacet } from '@knaw-huc/faceted-search-react';
import searchQueryOptions from './queries/searchQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { useGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import getQueryErrors from './utils/getQueryErrors';
import Result from './Result';
import classes from './Results.module.css';
import type { DocumentIndexModel } from './indices/indexTypes';
import type { DocumentSearchResult } from './indices/documents/documentsTypes';
import { DocumentResultContent } from './indices/documents/DocumentResultContent';
import { useActiveIndex } from './utils/useActiveIndex';
import RequestError from './RequestError';
import RequestErrorBoundary from './RequestErrorBoundary';

const isDocument = (result: DocumentIndexModel): result is DocumentSearchResult => result.type === 'document';

export default function Results() {
  const { query } = useSearchFacet();
  const searchState = useGlobaliseSearchState();
  const canBeSearched = useMemo(() => getQueryErrors(query ?? '').length === 0, [query]);

  // The search bar says what is wrong with the query that is in it
  if (!canBeSearched) {
    return (
      <p className={classes.messages}>
        This query has an error, so it is not searched. Correct it in the search bar and press Enter.
      </p>
    );
  }

  // Waits for the spelling variants of the query, which are part of the search
  if (!searchState) {
    return 'Loading...';
  }

  return (
    <RequestErrorBoundary message="This search could not be run. Check the query, or try again.">
      <Suspense fallback={'Loading...'}>
        <ResultPages searchState={searchState}/>
      </Suspense>
    </RequestErrorBoundary>
  );
}

function ResultPages({ searchState }: { searchState: GlobaliseSearchState }) {
  const { pageSize } = usePagination();
  const activeIndex = useActiveIndex();
  const {
    data: { pages },
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useSuspenseInfiniteQuery(searchQueryOptions(activeIndex, searchState, pageSize));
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
      {pages[0].length === 0
        ? <p className={classes.noResults}>No documents found.</p>
        : <ul>
          {pages.map((pageItems, idx) =>
            <ResultItems key={idx} items={pageItems}/>)}
        </ul>}

      <div className={classes.loadingResults} ref={loadingResultsRef}>
        {isFetchingNextPage && 'Loading...'}
      </div>

      {isFetchNextPageError && <RequestError message="More results could not be loaded."
        onRetry={() => void fetchNextPage()}/>}
    </div>
  );
}

function ResultItems({ items }: { items: DocumentIndexModel[] }) {
  return (
    <>
      {items.map((result) => (
        <Result
          key={result.id}
          type={result.type}
          begin="TODO"
          end="TODO"
          title={result.title}
          subline={['scan(s): TODO', 'location(s): TODO']}
        >
          {isDocument(result) && <DocumentResultContent result={result}/>}
        </Result>
      ))}
    </>
  );
}
