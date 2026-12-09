import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Button, VisuallyHidden } from 'react-aria-components';
import { useQuery } from '@tanstack/react-query';
import { useSearchFacet } from '@knaw-huc/faceted-search-react';
import { getRouteApi, toDocumentHref } from '@globalise/router';
import { createObjectCardPath } from '@globalise/common/uri';
import { cn } from '@globalise/design';
import activeYearsQueryOptions from './queries/activeYearsQueryOptions';
import searchQueryOptions from './queries/searchQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { useGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import { getLastPage, isWithinReach, toNumberText, toRangeText } from './utils/pages';
import { useActiveIndex } from './utils/useActiveIndex';
import { useCanBeSearched } from './utils/useCanBeSearched';
import { useResultPage } from './utils/useResultPage';
import { useLogSearchQuery } from './queryLog/useLogSearchQuery';
import { useOpenedResult, useRememberOpened } from './openedResult/useOpenedResult';
import { tabDefinitions } from './fields/tabs';
import type { Period } from './indices/dateText';
import type { DocumentIndexModel } from './indices/indexTypes';
import type { DocumentSearchResult } from './indices/documents/documentsTypes';
import { DocumentResultContent } from './indices/documents/DocumentResultContent';
import whyNotSearched from './indices/whyNotSearched';
import Pagination from './Pagination';
import Result from './Result';
import ResultsBar from './ResultsBar';
import RequestErrorBoundary from './RequestErrorBoundary';
import SettlementPreview from './SettlementPreview';
import classes from './Results.module.css';

const route = getRouteApi('/search');

const isDocument = (result: DocumentIndexModel): result is DocumentSearchResult => result.type === 'document';

// Says something to a screen reader, in the status of the results
const SayContext = createContext<(text: string) => void>(() => undefined);

function useSay(text: string | undefined) {
  const say = useContext(SayContext);
  useEffect(() => {
    if (text !== undefined) {
      say(text);
    }
  }, [say, text]);
}

/**
 * The results of the open tab. With a status for a screen reader that is always on the page and
 * gets its text when a search is done: how many results, that there are none, or why the tab is
 * not searched. A screen reader says a text that changes; what comes onto the page with its text
 * already in it, as the list does, is often not said.
 */
export default function Results() {
  const [said, setSaid] = useState('');
  return (
    <SayContext value={setSaid}>
      <VisuallyHidden role="status" data-test="results-status">{said}</VisuallyHidden>
      <ResultsOfTab/>
    </SayContext>
  );
}

function ResultsOfTab() {
  const activeIndex = useActiveIndex();
  const searchState = useGlobaliseSearchState();
  const canBeSearched = useCanBeSearched();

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

  // The tab says why it has no results for a query that is not about what it holds
  const reason = whyNotSearched(searchState.query, activeIndex);
  if (reason) {
    return <NotSearched reason={reason}/>;
  }

  return (
    <RequestErrorBoundary message="This search could not be run. Check the query, or try again.">
      <ResultList searchState={searchState}/>
    </RequestErrorBoundary>
  );
}

function NotSearched({ reason }: { reason: string }) {
  useSay(reason);
  return <p className={classes.messages} data-test="not-searched">{reason}</p>;
}

/** A page of the results of the open tab, between what it shows and the other pages */
function ResultList({ searchState }: { searchState: GlobaliseSearchState }) {
  const activeIndex = useActiveIndex();
  const { page, pageSize, sort, setPage, setPageSize } = useResultPage();
  const topRef = useRef<HTMLDivElement>(null);
  // A page from a url can be further than the results can be paged through; that is not asked for
  const canBeAsked = isWithinReach(page, pageSize);
  const { data, isPlaceholderData } = useQuery({
    ...searchQueryOptions(activeIndex, searchState, { page, pageSize, sort }),
    enabled: canBeAsked,
    // The message of the boundary around the results, not the error page of the route
    throwOnError: true,
  });

  // The list starts at its top on another page, as a new page does. The focus goes there too: it
  // was on a button under the list, which is out of view now
  const openPage = (opened: number) => {
    setPage(opened);
    topRef.current?.scrollIntoView({ block: 'start' });
    topRef.current?.focus({ preventScroll: true });
  };

  // The years of the ships of the page come after the page, from their records
  const { datesLabel, yearsFromRecords = false } = tabDefinitions[activeIndex];
  const recordYears = useQuery({
    ...activeYearsQueryOptions(data?.results.map(({ id }) => id) ?? []),
    enabled: yearsFromRecords && data !== undefined && data.results.length > 0,
  });

  // A new query is kept in the query log, with its number of results, once these are there. The
  // query of the search state, which these results are of: the url is a render ahead of it after
  // the back button, and would be logged with the number of results of the query before it
  const { query } = useSearchFacet();
  const filtered = searchState.facets !== undefined;
  useLogSearchQuery(query, activeIndex, filtered, data && !isPlaceholderData ? data.total : undefined);

  // Once the page of results is there, not while the page before it is still shown
  const { results: named } = tabDefinitions[activeIndex];
  useSay(data && !isPlaceholderData
    ? data.total === 0 ? `No ${named} found.` : `${toRangeText(data.offset, data.results.length, data.total)} ${named}`
    : undefined);

  if (!canBeAsked) {
    return <NoSuchPage page={page} onFirstPage={() => openPage(1)}/>;
  }
  if (!data) {
    return <ResultsLoading/>;
  }
  const { results, total, offset } = data;
  // Until they are read, and when they can't be read, a ship has the years of the index
  const toPeriod = (result: DocumentIndexModel): Period => recordYears.data?.[result.id] ?? result.period;

  return (
    // While another page loads, the page before it stays, dimmed
    <div className={cn(classes.results, isPlaceholderData && classes.loading)} aria-busy={isPlaceholderData}
      data-test="result-page">
      <div ref={topRef} tabIndex={-1} className={classes.top}>
        <ResultsBar offset={offset} shown={results.length} total={total}/>
      </div>

      {results.length > 0 && (
        <ul>
          {results.map((result) => (
            <ResultItem key={result.id} result={result} datesLabel={datesLabel} period={toPeriod(result)} keepsRoomForYears={yearsFromRecords}/>
          ))}
        </ul>
      )}

      {total === 0 && (
        <p className={classes.noResults} data-test="no-results">No {named} found.</p>
      )}

      {/* A page from a url, beyond the last page */}
      {total > 0 && results.length === 0 && <NoSuchPage page={page} onFirstPage={() => openPage(1)}/>}

      {total > 0 && (
        <Pagination page={page} lastPage={getLastPage(total, pageSize)} pageSize={pageSize}
          onPage={openPage} onPageSize={setPageSize}/>
      )}
    </div>
  );
}

function NoSuchPage({ page, onFirstPage }: { page: number; onFirstPage: () => void }) {
  return (
    <p className={classes.noResults} data-test="no-such-page">
      There is no page {toNumberText(page)} of these results.
      {' '}
      <Button className={classes.firstPage} onPress={onFirstPage}>Go to the first page</Button>
    </p>
  );
}

type ResultItemProps = {
  result: DocumentIndexModel;
  datesLabel?: string;
  // The years of a record: those of the index, or those that were read from the record itself
  period: Period;
  keepsRoomForYears: boolean;
};

function ResultItem(props: ResultItemProps) {
  return isDocument(props.result) ? <DocumentResult result={props.result}/> : <RecordResult {...props}/>;
}

// The title of a record opens its object card. The way back from the card leads to the record again
function RecordResult({ result, datesLabel, period, keepsRoomForYears }: ResultItemProps) {
  const opened = useOpenedResult(result.id);
  const rememberOpened = useRememberOpened(result.id);
  return (
    <Result type={result.type} period={period} periodLabel={datesLabel} keepsRoomForPeriod={keepsRoomForYears}
      title={result.title} subline={result.subline} href={createObjectCardPath(result.id) ?? undefined}
      onOpen={() => rememberOpened()} isOpened={opened !== undefined}/>
  );
}

// The title of a document opens the viewer, with the search, so that its hits are marked there.
// The way back from the viewer leads to the document again
function DocumentResult({ result }: { result: DocumentSearchResult }) {
  const urlParams = route.useSearch();
  const opened = useOpenedResult(result.name);
  const rememberOpened = useRememberOpened(result.name);
  return (
    <Result type={result.type} period={result.period} title={result.title}
      onOpen={() => rememberOpened()} isOpened={opened !== undefined && !opened.snippet}
      // The settlement that the document was sent from has the card of that place
      subline={result.subline.map((part) => (part === result.settlement
        ? <SettlementPreview key={part} document={result.name} label={part}/>
        : part))}
      href={toDocumentHref(result.name, urlParams)}>
      <DocumentResultContent result={result}/>
    </Result>
  );
}

function ResultsLoading() {
  return <p className={classes.messages} role="status" data-test="results-loading">Loading…</p>;
}
