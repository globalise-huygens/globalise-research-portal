import { useMemo } from 'react';
import { useSearchFacet } from '@knaw-huc/faceted-search-react';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from './fields/fieldRegistry';
import { defaultTab } from './fields/tabs';
import { useActiveIndex } from './utils/useActiveIndex';
import { getQueryMessages } from './indices/documents/queryMessages';
import QueryExpansion from './queryExpansion/QueryExpansion';
import classes from './ResultsHeader.module.css';

export default function ResultsHeader() {
  const { query } = useSearchFacet();
  const activeIndex = useActiveIndex();
  const { notices } = useMemo(
    () => getQueryMessages(getQuery(query ?? '', { fields: fieldRegistry }).query ?? undefined),
    [query],
  );

  return (
    <div className={classes.resultsHeader}>
      {/* The notices are about how the documents are searched */}
      {activeIndex === defaultTab && notices.map((notice) =>
        <p key={notice} role="status" className={classes.notice}>{notice}</p>)}
      <QueryExpansion/>
    </div>
  );
}
