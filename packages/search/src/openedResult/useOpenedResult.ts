import { type RefObject, useContext, useEffect, useRef, useState } from 'react';
import { toHref, useSearch } from '@globalise/router';
import { ArrivalContext } from './arrivalContext';
import { type OpenedResult, type OpenedSnippet, storeOpenedResult } from './openedResult';

// The address of the search that is on the page, written from its parameters: the same for the
// same search. Not the address of the page itself, which is already that of the viewer when a
// snippet is followed with the keyboard
function useSearchHref(): string {
  const search = useSearch({ from: '/search' });
  return toHref({ to: '/search', search });
}

/**
 * What of this result was opened, when the page comes back to it: only in the search that it
 * was opened from. As it was when the result came onto the page, so that its mark stays after
 * it is shown. A result is known by the name of a document, or the id of a record.
 */
export function useOpenedResult(result: string): OpenedResult | undefined {
  const { opened } = useContext(ArrivalContext);
  const search = useSearchHref();
  const [atFirst] = useState(() => (opened?.result === result && opened.search === search ? opened : undefined));
  return atFirst;
}

/** Remembers that this result is opened: by its title, or a document by one of its snippets */
export function useRememberOpened(result: string): (snippet?: OpenedSnippet) => void {
  const search = useSearchHref();
  return (snippet) => storeOpenedResult({ search, result, snippet });
}

/**
 * Shows what the page comes back to: in the middle of the page, with the focus, so that the
 * keyboard goes on from there. Give `ref` to its link. The focus stays with someone who is
 * already at work somewhere else on the page.
 */
export function useShowOpened<Element extends HTMLElement>(isOpened: boolean): RefObject<Element | null> {
  const ref = useRef<Element>(null);
  const { onShown } = useContext(ArrivalContext);

  useEffect(() => {
    if (!isOpened || !ref.current) {
      return;
    }
    ref.current.scrollIntoView({ block: 'center' });
    if (document.activeElement === document.body) {
      ref.current.focus({ preventScroll: true });
    }
    onShown();
  }, [isOpened, onShown]);

  return ref;
}
