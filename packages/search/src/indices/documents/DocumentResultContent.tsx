import { useId, useState } from 'react';
import { Button, Link } from 'react-aria-components';
import { cn, ExpandCollapseIcon } from '@globalise/design';
import Mention from '../../Mention';
import classes from '../../Result.module.css';
import type { DocumentSearchResult } from './documentsTypes';
import { maxSnippets, shownSnippets } from './snippets';

type DocumentResultContentProps = {
  result: DocumentSearchResult;
  // The document in the viewer, with the search: where all its hits are
  viewerHref?: string;
};

/** Below the two lines of a document: where it is in the archive, and the places in its text that match */
export function DocumentResultContent({ result, viewerHref }: DocumentResultContentProps) {
  return (
    <>
      {/* On one line: a level that does not fit is cut short, and is whole in the tooltip */}
      {result.archive.length > 0 && (
        <ul className={cn(classes.metadata, classes.archive)} title={result.archive.join(' › ')} data-test="result-archive">
          {result.archive.map((level, idx) => <li key={idx}>{level}</li>)}
        </ul>
      )}

      {result.mentions.length > 0 && <Snippets result={result} viewerHref={viewerHref}/>}
    </>
  );
}

/**
 * The first snippets of a document, and a button that says how many more there are and shows them
 * in place. So a result is as high on every screen, and it is clear when there is more to read.
 */
function Snippets({ result, viewerHref }: DocumentResultContentProps) {
  const [isOpen, setIsOpen] = useState(false);
  const listId = useId();
  const { mentions, hasMoreMentions } = result;
  const more = mentions.length - shownSnippets;

  return (
    <>
      <ul id={listId} className={classes.mentions}>
        {mentions.slice(0, isOpen ? mentions.length : shownSnippets).map((mention, idx) =>
          <Mention key={idx} document={result} snippet={mention}/>)}
      </ul>

      {more > 0 && (
        <div className={classes.moreMentions}>
          <Button className={classes.toggleMentions} aria-expanded={isOpen} aria-controls={listId}
            onPress={() => setIsOpen(!isOpen)} data-test="more-snippets">
            <ExpandCollapseIcon isExpanded={isOpen}/>
            {isOpen ? 'Show fewer snippets' : `Show ${more} more ${more === 1 ? 'snippet' : 'snippets'}`}
          </Button>

          {/* The list ends somewhere; the viewer has every hit */}
          {isOpen && hasMoreMentions && (
            <span data-test="snippets-limit">
              These are the first {maxSnippets}.
              {viewerHref && <> <Link href={viewerHref} className={classes.allMentions}>Open the document</Link> for all of them.</>}
            </span>
          )}
        </div>
      )}
    </>
  );
}
