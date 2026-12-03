import { queryOptions } from '@tanstack/react-query';
import readKweepeerUrl from './readKweepeerUrl.server';

export const kweepeerUrlQueryOptions = queryOptions({
  queryKey: ['kweepeer_url'],
  staleTime: Infinity,
  queryFn: () => readKweepeerUrl(),
});
