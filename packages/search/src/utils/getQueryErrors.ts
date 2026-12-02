import { getQuery, type QueryDiagnostic } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import { getQueryMessages } from '../indices/documents/queryMessages';

/**
 * Why a query can't be searched as it is written: what the parser can't read, and what the
 * documents index can't search. The search bar shows these and holds the search back, so they are
 * only in the query of the page when the address was typed, or made before the bar did this.
 */
export default function getQueryErrors(source: string): QueryDiagnostic[] {
  const { query, diagnostics } = getQuery(source, { fields: fieldRegistry });
  return [
    ...diagnostics.filter(({ severity }) => severity === 'error'),
    ...getQueryMessages(query ?? undefined).errors,
  ];
}
