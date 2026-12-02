import { useMemo } from 'react';
import { useSearchFacet } from '@knaw-huc/faceted-search-react';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from './fields/fieldRegistry';
import { getQueryMessages } from './indices/documents/queryMessages';
import QueryExpansion from './queryExpansion/QueryExpansion';
import classes from './ResultsHeader.module.css';

export default function ResultsHeader() {
  const { query } = useSearchFacet();
  const { notices } = useMemo(
    () => getQueryMessages(getQuery(query ?? '', { fields: fieldRegistry }).query ?? undefined),
    [query],
  );

  return (
    <div className={classes.resultsHeader}>
      {notices.map((notice) => <p key={notice} role="status" className={classes.notice}>{notice}</p>)}
      <QueryExpansion/>
    </div>
  );
}
