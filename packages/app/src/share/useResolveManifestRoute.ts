import { useEffect, useMemo } from 'react';
import { type ManifestUrlParams, getRouteApi, useNavigate } from '@globalise/router';
import {
  setSearchHitQuery,
  setSearchHitRequest,
  setMobileSettings,
  setSelectedDocument,
  setTranscriptionMode,
  useSettingsStore,
} from '@globalise/common/document';
import { type ViewerRef, createDocumentId, createViewerPath, handle } from '@globalise/common/uri';
import { parseManifestRoute } from './ManifestRoute';
import { resolveManifestRoute } from './resolveManifestRoute';

const route = getRouteApi(`/${handle}/inventory:{$}`);

export function useResolveManifestRoute(viewer: ViewerRef): boolean {
  const navigate = useNavigate();
  const search = route.useSearch();
  const resolvedRoute = useMemo(
    () => resolveManifestRoute(parseManifestRoute(viewer, search)),
    [viewer, search],
  );
  const isResolved = createViewerPath(viewer) === resolvedRoute.canvasPath
    && !hasParams(search);

  useEffect(storeResolvedRoute, [navigate, resolvedRoute, isResolved, search.annotation, search.view]);

  function storeResolvedRoute() {
    if (isResolved) {
      return;
    }
    if (resolvedRoute.document) {
      setSelectedDocument(createDocumentId(resolvedRoute.document));
    }
    setSearchHitRequest(resolvedRoute.searchHit);
    setSearchHitQuery(resolvedRoute.searchHitQuery);
    showTextOfLink(search.view, resolvedRoute.searchHit !== null);
    const href = search.annotation
      ? `${resolvedRoute.canvasPath}?annotation=${encodeURIComponent(search.annotation)}`
      : resolvedRoute.canvasPath;
    void navigate({ href, replace: true });
  }

  return isResolved;
}

// A link can ask for a text next to the scan: a snippet of the translation opens the translation.
// A link to a search hit opens a text that shows the hit: the translation has no highlights, and
// the viewer remembers the text it showed last
function showTextOfLink(view: ManifestUrlParams['view'], hasSearchHit: boolean) {
  if (view) {
    setTranscriptionMode(view);
    setMobileSettings({ selectedView: 'viewer', selectedManifestView: 'text' });
  } else if (hasSearchHit && useSettingsStore.getState().transcriptionMode === 'translation') {
    setTranscriptionMode('line-by-line');
  }
}

function hasParams(search: ManifestUrlParams): boolean {
  return Object.entries(search).some(([key, value]) => key !== 'annotation' && value !== undefined);
}
