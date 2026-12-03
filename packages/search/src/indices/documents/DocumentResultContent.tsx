import { cn } from '@globalise/design';
import Mention from '../../Mention';
import classes from '../../Result.module.css';
import type { DocumentSearchResult } from './documentsTypes';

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

      {result.mentions.length > 0 && (
        <ul className={classes.mentions}>
          {result.mentions.map((mention, idx) => <Mention key={idx} document={result} snippet={mention}/>)}
        </ul>
      )}
    </>
  );
}
