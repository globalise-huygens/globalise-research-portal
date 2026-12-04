import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from './fieldRegistry';

/** A query as the search reads it: with the fields of the field registry */
export const parseSearchQuery = (source: string) => getQuery(source, { fields: fieldRegistry });
