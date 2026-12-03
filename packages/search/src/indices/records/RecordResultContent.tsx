import classes from '../../Result.module.css';
import type { RecordSearchResult } from './recordsTypes';

// As many other names as fit under a result; a place can have dozens
const maxNames = 12;

/**
 * A record in the result list. Until the fields per object type are set (#159): its other names,
 * and for a concept its definition.
 */
export function RecordResultContent({ result }: { result: RecordSearchResult }) {
  const more = result.names.length - maxNames;
  return (
    <>
      {result.names.length > 0 && (
        <p className={classes.names} data-test="result-names">
          {result.names.slice(0, maxNames).join(', ')}
          {more > 0 && ` and ${more} more`}
        </p>
      )}
      {result.description && <p className={classes.description} data-test="result-description">{result.description}</p>}
    </>
  );
}
