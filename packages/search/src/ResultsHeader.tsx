import { useMemo } from 'react';
import { useSearchFacet } from '@knaw-huc/faceted-search-react';
import { defaultTab } from './fields/tabs';
import { useActiveIndex } from './utils/useActiveIndex';
import { getQueryMessages } from './indices/documents/queryMessages';
import classes from './ResultsHeader.module.css';
import { parseSearchQuery } from './fields/parseSearchQuery';

/** Under the bar, above the tabs: what is to be known about how the documents are searched */
export default function ResultsHeader() {
  const { query } = useSearchFacet();
  const activeIndex = useActiveIndex();
  const { notices } = useMemo(
    () => getQueryMessages(parseSearchQuery(query ?? '').query ?? undefined),
    [query],
  );

  return (
    <div className={classes.resultsHeader}>
      {/* The notices are about how the documents are searched */}
      {activeIndex === defaultTab && notices.map((notice) =>
        <p key={notice} role="status" className={classes.notice}>{notice}</p>)}
    </div>
  );
}
