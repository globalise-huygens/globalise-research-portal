import { useMemo } from 'react';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from './fields/fieldRegistry';
import { defaultTab } from './fields/tabs';
import readQuery from './indices/documents/readQuery';
import getQueryErrors from './utils/getQueryErrors';
import { useActiveIndex } from './utils/useActiveIndex';
import classes from './QueryReading.module.css';

/**
 * The query of the search bar in a sentence, under the bar: how the bar understood what is in it
 * (glob-portal-infomodel#122, section 2.3). It reads how the documents are searched, so it is
 * there on the Documents tab; a query with an error is not searched, and not read.
 */
export default function QueryReading({ id, source }: { id: string; source: string }) {
  const activeIndex = useActiveIndex();
  const reading = useMemo(() => toReading(source), [source]);

  // Always there, so that the search bar can refer to it
  return (
    <p id={id} className={classes.queryReading} data-test="query-reading">
      {activeIndex === defaultTab && reading}
    </p>
  );
}

function toReading(source: string): string {
  if (getQueryErrors(source).length > 0) {
    return '';
  }
  return readQuery(getQuery(source, { fields: fieldRegistry }).query ?? undefined);
}
