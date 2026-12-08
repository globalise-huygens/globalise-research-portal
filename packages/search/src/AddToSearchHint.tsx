import type { CSSProperties } from 'react';
import { decodeEntityToken } from '@knaw-huc/searchfield';
import { getPillColor } from './fields/pillPresentation';
import classes from './AddToSearchHint.module.css';

/**
 * What the tooltip of an "add to search" button says: the term that a click writes in the search
 * bar, as the bar will show it (a pill in the colour of its type, or the text of a field with its
 * value), and what that does that a tick does not. The pill has no icon here: the sentence says
 * which field it is (Lodewijk, 8 December).
 */
export default function AddToSearchHint({ term }: { term: string }) {
  const pill = decodeEntityToken(term);

  return (
    <span className={classes.hint} data-test="add-to-search-hint">
      <span>
        Adds{' '}
        {pill ? (
          <>
            <span className={classes.pill} style={{ '--pill-color': getPillColor(pill.type) } as CSSProperties} data-test="added-term">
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
