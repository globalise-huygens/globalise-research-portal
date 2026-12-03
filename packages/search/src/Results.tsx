import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { usePagination, useSearchFacet } from '@knaw-huc/faceted-search-react';
import searchQueryOptions from './queries/searchQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { useGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import getQueryErrors from './utils/getQueryErrors';
import Result from './Result';
import classes from './Results.module.css';
import { createObjectCardPath } from '@globalise/common/uri';
import { isRecordsTab, tabDefinitions } from './fields/tabs';
import type { DocumentIndexModel } from './indices/indexTypes';
import type { DocumentSearchResult } from './indices/documents/documentsTypes';
import { DocumentResultContent } from './indices/documents/DocumentResultContent';
import { RecordResultContent } from './indices/records/RecordResultContent';
import type { RecordSearchResult } from './indices/records/recordsTypes';
import whyNotSearched from './indices/records/whyNotSearched';
import { useActiveIndex } from './utils/useActiveIndex';
import RequestError from './RequestError';
import RequestErrorBoundary from './RequestErrorBoundary';

const isDocument = (result: DocumentIndexModel): result is DocumentSearchResult => result.type === 'document';
const isRecord = (result: DocumentIndexModel): result is RecordSearchResult => 'names' in result;

export default function Results() {
  const { query } = useSearchFacet();
  const activeIndex = useActiveIndex();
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
    return <ResultsLoading/>;
  }

  // The tab says why it has no results for a query that is not about its records
  const reason = isRecordsTab(activeIndex) ? whyNotSearched(searchState.query, activeIndex) : undefined;
  if (reason) {
    return <p className={classes.messages} data-test="not-searched">{reason}</p>;
  }

  return (
    <RequestErrorBoundary message="This search could not be run. Check the query, or try again.">
      <Suspense fallback={<ResultsLoading/>}>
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
        ? <p className={classes.noResults} data-test="no-results">No {tabDefinitions[activeIndex].results} found.</p>
        : <ul>
          {pages.map((pageItems, idx) =>
            <ResultItems key={idx} items={pageItems}/>)}
        </ul>}

      <div className={classes.loadingResults} ref={loadingResultsRef}>
        {isFetchingNextPage && 'Loading…'}
      </div>

      {isFetchNextPageError && <RequestError message="More results could not be loaded."
        onRetry={() => void fetchNextPage()}/>}
    </div>
  );
}

function ResultItems({ items }: { items: DocumentIndexModel[] }) {
  return (
    <>
      {items.map((result) => (isRecord(result) ? (
        <Result
          key={result.id}
          type={result.type}
          title={result.title}
          href={createObjectCardPath(result.id) ?? undefined}
        >
          <RecordResultContent result={result}/>
        </Result>
      ) : (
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
      )))}
    </>
  );
}

function ResultsLoading() {
  return <p className={classes.messages} role="status" data-test="results-loading">Loading…</p>;
}
