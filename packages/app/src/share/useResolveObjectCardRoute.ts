import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@globalise/router';
import { handle } from '@globalise/common/uri';
import { entityResourceQueryOptions } from '@globalise/object-card';
import { getObjectCardRouteRule, resolveObjectCardRoute } from './resolveObjectCardRoute';

export function useResolveObjectCardRoute(uri: string): boolean {
  const navigate = useNavigate();
  const rule = getObjectCardRouteRule(uri);
  const { data: record, isPending, error } = useQuery({
    ...entityResourceQueryOptions(uri),
    enabled: !!rule,
  });
  const resolvedRoute = useMemo(
    () => !rule || isPending ? null : resolveObjectCardRoute(uri, record ?? null, rule),
    [uri, record, rule, isPending],
  );

  useEffect(navigateToResolvedRoute, [navigate, resolvedRoute]);

  function navigateToResolvedRoute() {
    if (!resolvedRoute) {
      return;
    }
    void navigate({
      to: `/${handle}/$`,
      params: { uri: resolvedRoute.uri },
      search: { focused: resolvedRoute.focused },
      replace: true,
    });
  }

  if (error) {
    throw error;
  }
  return !rule;
}
