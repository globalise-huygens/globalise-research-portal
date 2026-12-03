import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@globalise/router';
import { getLinkedArtEntityType } from '@globalise/common';
import { handle } from '@globalise/common/uri';
import { entityResourceQueryOptions } from '@globalise/object-card';
import { resolveVoyageRoute } from './resolveVoyageRoute';

export function useResolveObjectCardRoute(uri: string): boolean {
  const navigate = useNavigate();
  const isResolved = getLinkedArtEntityType(uri) !== 'voyage';
  const { data: voyage, isPending, error } = useQuery({
    ...entityResourceQueryOptions(uri),
    enabled: !isResolved,
  });
  const resolvedRoute = useMemo(
    () => isResolved || isPending ? null : resolveVoyageRoute(uri, voyage ?? null),
    [uri, voyage, isResolved, isPending],
  );

  useEffect(navigateToResolvedRoute, [navigate, resolvedRoute]);

  function navigateToResolvedRoute() {
    if (!resolvedRoute) {
      return;
    }
    void navigate({
      to: `/${handle}/$`,
      params: { uri: resolvedRoute.ship },
      search: { voyage: resolvedRoute.voyage },
      replace: true,
    });
  }

  if (error) {
    throw error;
  }
  return isResolved;
}
