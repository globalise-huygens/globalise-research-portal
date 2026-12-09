import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { Button, VisuallyHidden } from 'react-aria-components';
import { useQuery } from '@tanstack/react-query';
import { cn, ExpandCollapseIcon, IconExpandSection, Tooltip } from '@globalise/design';
import Mention from '../../Mention';
import mentionClasses from '../../Mention.module.css';
import documentSnippetsQueryOptions from '../../queries/documentSnippetsQueryOptions';
import Hint from '../../Hint';
import { useOpenedResult, useRememberOpened } from '../../openedResult/useOpenedResult';
import RequestError from '../../RequestError';
import classes from '../../Result.module.css';
import { useGlobaliseSearchState } from '../../utils/useGlobaliseSearchState';
import { useInView } from '../../utils/useInView';
import { toNumberText } from '../../utils/pages';
import { noSearch } from '../../utils/getSearchState';
import type { DocumentSearchResult } from './documentsTypes';
import { maxMoreSnippets, maxSnippets, shownSnippets } from './snippets';

// Why a document can have more hits than snippets, for the pointer on the number of hits
const hitsHint = 'A hit is a marked word; a snippet is a passage, and can have more than one hit. The viewer steps through the hits.';

/** Below the two lines of a document: where it is in the archive, and the places in its text that match */
export function DocumentResultContent({ result }: { result: DocumentSearchResult }) {
  return (
    <>
      {result.archive.length > 0 && <ArchivePath levels={result.archive}/>}
      {result.shownSnippets > 0 && <Snippets result={result}/>}
    </>
  );
}

/**
 * Where a document is in the archive, on one line: the archive and the volume, which say the
 * most, with "…" for the levels between them. The pointer on it shows all of it in a tooltip as
 * those of the viewer; a press shows all of it too, on as many lines as it takes, as a finger has
 * no tooltip. Every level is in the button, the ones that are not seen too: its name is what is read
 * on it, with the levels between, so that it is found by what it shows (speech control).
 */
function ArchivePath({ levels }: { levels: string[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const path = levels.join(' › ');
  const volume = levels.length - 1;
  return (
    // An open path shows all of it itself: the tooltip stays closed
    <Tooltip label={path} placement="top start" className={classes.archiveTooltip} isOpen={isOpen ? false : undefined}>
      <Button className={cn(classes.archive, isOpen && classes.open)} aria-expanded={isOpen}
        onPress={() => setIsOpen(!isOpen)} data-test="result-archive">
        <VisuallyHidden elementType="span">Place in the archive: </VisuallyHidden>
        {levels.map((level, idx) => {
          const isBetween = idx > 0 && idx < volume;
          return (
            <Fragment key={idx}>
              {isBetween && idx === 1 && <span className={classes.leftOut} aria-hidden="true">…</span>}
              <span className={cn(classes.level, isBetween && classes.between)} data-test="archive-level">
                {level}
              </span>
            </Fragment>
          );
        })}
      </Button>
    </Tooltip>
  );
}

/**
 * The snippets of a document: the first three in the order of its text, each with the scan it is
 * on, and under them how many there are, how many hits they have together (the number that the
 * viewer shows), and a button for all of them, and then one for the first three again
 * (Lodewijk, 8 December: "just do show all / show less"). Those of its translation come
 * first, and then every snippet says which text it is from. They are asked per document, when it
 * comes into view; until they are there, their room is kept. A document that the page comes back
 * to at one of its snippets lists as many as it did, and asks for them at once: the snippet is
 * what the page shows.
 */
function Snippets({ result }: { result: DocumentSearchResult }) {
  const searchState = useGlobaliseSearchState();
  const [listRef, isInView] = useInView<HTMLUListElement>();
  const openedSnippet = useOpenedResult(result.name)?.snippet;
  const rememberOpened = useRememberOpened(result.name);
  const [listed, setListed] = useState(openedSnippet?.listed ?? shownSnippets);
  const listId = useId();
  const { data, isFetching, isError, refetch } = useQuery({
    ...documentSnippetsQueryOptions(searchState ?? noSearch, result.name, listed),
    enabled: (isInView || openedSnippet !== undefined) && searchState !== undefined,
  });

  const shown = data?.snippets.length ?? 0;
  const namesText = data?.snippets.some(({ isTranslation }) => isTranslation) ?? false;
  const left = data ? data.total - shown : 0;
  const more = Math.min(left, maxMoreSnippets, maxSnippets - shown);
  const canShowFewer = shown > shownSnippets;

  // The button for more is gone after the last snippets; the focus that was on it goes to the other
  const fewerRef = useRef<HTMLButtonElement>(null);
  const hadMore = useRef(false);
  useEffect(() => {
    if (hadMore.current && more === 0 && document.activeElement === document.body) {
      fewerRef.current?.focus();
    }
    hadMore.current = more > 0;
  }, [more]);

  return (
    <>
      <ul id={listId} ref={listRef} className={classes.mentions} aria-busy={isFetching || (!data && !isError)}>
        {data?.snippets.map((snippet, idx) => (
          <Mention key={idx} document={result} snippet={snippet} namesText={namesText}
            isOpened={idx === openedSnippet?.index} onOpen={() => rememberOpened({ index: idx, listed })}/>
        ))}
        {/* The room of the snippets that are on their way */}
        {!data && !isError && Array.from({ length: result.shownSnippets }, (_, idx) =>
          <li key={idx} className={cn(mentionClasses.mention, mentionClasses.pending)} aria-hidden="true"/>)}
      </ul>

      {/* The room of the line under them: a document with three snippets in the list mostly has more */}
      {!data && !isError && result.shownSnippets >= shownSnippets && (
        <div className={classes.moreMentions} aria-hidden="true">&nbsp;</div>
      )}

      {isError && <RequestError message="The snippets of this document could not be loaded." onRetry={() => void refetch()}/>}

      {/* Also for a document whose snippets are all shown, when they have more hits than there
          are snippets: the viewer counts the hits */}
      {data && (more > 0 || canShowFewer || data.totalHits > data.total) && (
        <div className={classes.moreMentions}>
          <span>
            <span data-test="snippet-count">{toNumberText(shown)} of {toNumberText(data.total)} snippets</span>
            {' · '}
            <Hint label={hitsHint}>
              <span data-test="hit-count">{toNumberText(data.totalHits)} {data.totalHits === 1 ? 'hit' : 'hits'}</span>
            </Hint>
          </span>

          {more > 0 && (
            // Not disabled while more are loading: a disabled button loses the focus
            <Button className={classes.toggleMentions} aria-controls={listId} aria-disabled={isFetching}
              onPress={() => !isFetching && setListed(shown + more)} data-test="more-snippets">
              <ExpandCollapseIcon isExpanded={false}/>
              {/* All of them, but for a document with more than a press adds */}
              {more === left ? 'Show all' : `Show ${toNumberText(more)} more`}
            </Button>
          )}

          {canShowFewer && (
            <Button ref={fewerRef} className={classes.toggleMentions} aria-controls={listId}
              onPress={() => setListed(shownSnippets)} data-test="fewer-snippets">
              <IconExpandSection className={classes.up} aria-hidden="true"/>
              Show fewer
            </Button>
          )}
        </div>
      )}
    </>
  );
}
