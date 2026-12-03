import { getRouteApi } from '@globalise/router';
import { defaultTab } from '../fields/tabs';
import type { IndexKey } from '../indices';

const route = getRouteApi('/search');

/** The index of the open tab, which is in the url; the documents without one */
export function useActiveIndex(): IndexKey {
  return route.useSearch({ select: ({ tab }) => tab ?? defaultTab });
}
