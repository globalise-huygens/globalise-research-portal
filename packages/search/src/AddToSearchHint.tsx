import type { CSSProperties } from 'react';
import { EntityIcon } from '@globalise/design';
import { decodeEntityToken } from '@knaw-huc/searchfield';
import { getPillColor, toEntityType } from './fields/pillPresentation';
import classes from './AddToSearchHint.module.css';

/**
 * What the tooltip of an "add to search" button says: the term that a click writes in the search
 * bar, as the bar will show it (a pill with its icon and colour, or the text of a field with its
 * value), and what that does that a tick does not.
 */
export default function AddToSearchHint({ term }: { term: string }) {
  const pill = decodeEntityToken(term);
  const entityType = pill ? toEntityType(pill.type) : undefined;

  return (
    <span className={classes.hint} data-test="add-to-search-hint">
      <span>
        Adds{' '}
        {pill ? (
          <>
            <span className={classes.pill} style={{ '--pill-color': getPillColor(pill.type) } as CSSProperties} data-test="added-term">
              {entityType && <EntityIcon type={entityType}/>}
              {pill.label}
            </span>
            {' '}to the search bar, as <code>{pill.type}:</code>
          </>
        ) : (
          <><code data-test="added-term">{term}</code> to the search bar</>
        )}
        .
      </span>
      <span className={classes.note}>It then searches every tab. A tick filters this tab only.</span>
    </span>
  );
}
