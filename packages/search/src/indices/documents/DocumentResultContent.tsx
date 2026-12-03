import { useState } from 'react';
import { Button } from 'react-aria-components';
import { useQuery } from '@tanstack/react-query';
import { cn, ExpandCollapseIcon } from '@globalise/design';
import Mention from '../../Mention';
import documentSnippetsQueryOptions from '../../queries/documentSnippetsQueryOptions';
import RequestError from '../../RequestError';
import classes from '../../Result.module.css';
import { useGlobaliseSearchState } from '../../utils/useGlobaliseSearchState';
import { useInView } from '../../utils/useInView';
import { toNumberText } from '../../utils/pages';
import type { GlobaliseSearchState } from '../../utils/getSearchState';
import type { DocumentSearchResult } from './documentsTypes';
import { maxSnippets, moreSnippets, shownSnippets, type Snippet } from './snippets';

// Before the search of the list can run; the snippets are not asked for then
const noSearch: GlobaliseSearchState = {};

/** Below the two lines of a document: where it is in the archive, and the places in its text that match */
export function DocumentResultContent({ result }: { result: DocumentSearchResult }) {
  return (
    <>
      {/* On one line: a level that does not fit is cut short, and is whole in the tooltip */}
      {result.archive.length > 0 && (
        <ul className={cn(classes.metadata, classes.archive)} title={result.archive.join(' › ')} data-test="result-archive">
          {result.archive.map((level, idx) => <li key={idx}>{level}</li>)}
        </ul>
      )}

      {result.mentions.length > 0 && <Snippets result={result}/>}
    </>
  );
}

/**
 * The snippets of a document: the first three, each with the scan it is on, and under them how
 * many there are and a button for more. The search gives the first snippets; their scans, their
 * number and the others are asked per document, when it comes into view.
 */
function Snippets({ result }: { result: DocumentSearchResult }) {
  const searchState = useGlobaliseSearchState();
  const [listRef, isInView] = useInView<HTMLUListElement>();
  const [listed, setListed] = useState(shownSnippets);
  const { data, isFetching, isError, refetch } = useQuery({
    ...documentSnippetsQueryOptions(searchState ?? noSearch, result.name, listed),
    enabled: isInView && searchState !== undefined,
  });

  const snippets: Snippet[] = data?.snippets ?? result.mentions.map((text) => ({ text }));
  const total = data?.total;
  const more = total === undefined ? undefined : Math.min(total - snippets.length, moreSnippets(listed));
  const hasMore = more === undefined ? result.hasMoreMentions : more > 0;

  return (
    <>
      <ul ref={listRef} className={classes.mentions} aria-busy={isFetching}>
        {snippets.map(({ text, scan }, idx) =>
          <Mention key={idx} document={result} snippet={text} scan={scan} isLocating={data === undefined && !isError}/>)}
      </ul>

      {isError && <RequestError message="The scans and the other snippets of this document could not be loaded."
        onRetry={() => void refetch()}/>}

      {(hasMore || listed > shownSnippets) && !isError && (
        <div className={classes.moreMentions}>
          {total !== undefined && (
            <span data-test="snippet-count">
              {toNumberText(snippets.length)} of {toNumberText(total)}{total >= maxSnippets && '+'} snippets
            </span>
          )}

          {hasMore && (
            <Button className={classes.toggleMentions} isDisabled={isFetching} data-test="more-snippets"
              onPress={() => setListed(snippets.length + moreSnippets(listed))}>
              <ExpandCollapseIcon isExpanded={false}/>
              {more === undefined ? 'Show more' : `Show ${toNumberText(more)} more`}
            </Button>
          )}

          {listed > shownSnippets && (
            <Button className={classes.toggleMentions} data-test="fewer-snippets" onPress={() => setListed(shownSnippets)}>
              <ExpandCollapseIcon isExpanded/>
              Show fewer
            </Button>
          )}
        </div>
      )}
    </>
  );
}
