import { queryOptions } from '@tanstack/react-query';

export type QueryExpansion = {
  original_query: string;
  query: string;
  query_expansion_template: string;
  terms: Record<string, SourceExpansion[]>;
};

export type SourceExpansion = {
  expansions: string[];
  source_id: string;
  source_name: string;
};

const INCLUDED_MODULES = 'embeddings,inthislex';

export default function getQueryExpansionQueryOptions(
  kweepeerUrl: string,
  query: string,
) {
  return queryOptions({
    queryKey: ['query_expansion', query],
    staleTime: 1000 * 60 * 5, // 5 minutes
    queryFn: async () => {
      try {
        const result = await fetch(`${kweepeerUrl}?q=${encodeURIComponent(query)}&include=${INCLUDED_MODULES}`);
        if (!result.ok) {
          throw new Error(`Failed to obtain query expansions for: ${query}`);
        }

        return await result.json() as QueryExpansion;
      }
      // TODO: Disable query expansion while using dev instance
      catch {
        return { original_query: query, query, query_expansion_template: query, terms: {} };
      }
    },
  });
}
