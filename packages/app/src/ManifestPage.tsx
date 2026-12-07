import {
  type DocumentState,
  type HtrHit,
  findActiveSearchHit,
  findInitialCanvasId,
  setSearchHits,
  setSearchHitRequest,
  setSearchHitQuery,
  toActiveHitIndex,
  useActiveHitIndex,
  useDocumentStore,
  referenceHit,
  referenceMatchesCanvas,
} from '@globalise/common/document';
import {
  getManifestSearchState,
  highlightDocumentQueryOptions,
} from '@globalise/search';
import { Spinner } from '@globalise/design';
import {
  ManifestDropdown,
  ManifestViewer,
  type ErrorMessage,
  useCollectionManifests,
  ManifestLoader,
} from '@globalise/manifest';
import { ViewerProvider } from '@knaw-huc/osd-iiif-viewer';
import {
  getRouteApi,
  toCanvasHref,
  toManifestHref,
} from '@globalise/router';
import { createCanvasId, createManifestId, handle, idBase, isPageRef, parseCanvasId } from '@globalise/common/uri';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
import { annotationPageUrl, loadAnnotationPage, findTextRanges, isEntity } from '@globalise/common/annotation';
import { asArray } from '@globalise/common';
import { ManifestClassifiedPreview } from './ManifestClassifiedPreview.tsx';
import { useSharableRouteState } from './share/useSharableRouteState';
import { createShareLink } from './share/createShareLink';
import { shareLabels } from './share/shareLabels';
import { toManifestRoute } from './share/toManifestRoute';
import type { ManifestRoute } from './share/ManifestRoute';
import { useResolveManifestRoute } from './share/useResolveManifestRoute';

const route = getRouteApi(`/${handle}/inventory:{$}`);

const collectionUrl = `${idBase}/inventory:collection`;

const noHits: HtrHit[] = [];

export function ManifestPage() {
  const navigate = route.useNavigate();
  const viewer = route.useParams({ select: ({ viewer }) => viewer });
  const annotation = route.useSearch({ select: (search) => search.annotation });
  const referenceCanvas = annotation && isPageRef(viewer) ? createCanvasId(viewer) : null;
  const validReference = !!annotation && !!referenceCanvas && referenceMatchesCanvas(annotation, referenceCanvas);
  const referencePageUrl = validReference ? annotationPageUrl(annotation) : '';
  const referenceQuery = useQuery({
    queryKey: ['entity-reference-annotation-page', referencePageUrl],
    queryFn: ({ signal }) => loadAnnotationPage(referencePageUrl, signal),
    enabled: validReference,
    staleTime: Infinity,
    retry: false,
  });
  const referenceHits = useMemo(() => {
    if (!validReference || !annotation || !referenceCanvas) {
      return noHits;
    }
    const resource = referenceQuery.data?.get(new URL(annotation).hash);
    const hit = resource ? referenceHit(resource, annotation, referenceCanvas) : null;
    return hit ? [hit] : noHits;
  }, [annotation, referenceCanvas, validReference, referenceQuery.data]);
  const isReferenceLoading = validReference && referenceQuery.isPending;
  const isResolved = useResolveManifestRoute(viewer);
  const manifestUrl = createManifestId(viewer);
  const sharableRoute = useSharableRouteState(viewer);
  const searchState = annotation ? null : getManifestSearchState(sharableRoute.searchHit, sharableRoute.searchHitQuery);
  const { data: highlights, isLoading: isHighlighting } = useQuery(
    highlightDocumentQueryOptions(searchState),
  );
  const hits = annotation ? referenceHits : highlights?.hits ?? noHits;
  const locatedHitIndex = annotation ? (referenceHits.length ? 0 : null) : highlights?.locatedHitIndex ?? null;
  const activeHitIndex = toActiveHitIndex(hits, locatedHitIndex);
  const activeHitCanvasId = findActiveSearchHit({ hits, activeHitIndex })?.canvasId ?? null;

  const initialCanvasId = referenceCanvas ?? findInitialCanvasId(sharableRoute.ref, activeHitCanvasId);
  const browsedHitIndex = useActiveHitIndex();
  const sharedRoute: ManifestRoute = annotation && isPageRef(viewer)
    ? { type: 'scan', ref: viewer, annotation }
    : toManifestRoute(sharableRoute, browsedHitIndex);
  const { href: shareHref, label: shareLabel } = createShareLink(sharedRoute, window.location.origin, annotation ? 'Copy link to this corpus mention' : shareLabels[sharedRoute.type]);
  const share = useMemo(() => ({ href: shareHref, label: shareLabel }), [shareHref, shareLabel]);

  let errorMessage: string | null = null;
  if (annotation && !isReferenceLoading && !referenceHits.length) {
    errorMessage = 'Corpus mention could not be located. Showing the source scan.';
  } else if (searchState && locatedHitIndex === null) {
    const showing = activeHitCanvasId ? 'first hit' : 'first page in document';
    errorMessage = `Search result could not be located: showing ${showing}.`;
  }
  const error = useMemo<ErrorMessage | undefined>(
    () => errorMessage ? { message: errorMessage } : undefined,
    [errorMessage],
  );

  const allManifests = useCollectionManifests(collectionUrl);

  useEffect(() => {
    if (annotation) {
      setSearchHitRequest(null);
      setSearchHitQuery(null);
    }
  }, [annotation]);

  useEffect(syncCanvasParam, [navigate, annotation, referenceCanvas]);

  function syncCanvasParam() {
    return useDocumentStore.subscribe((state, prev) => {
      if (annotation && prev.hits.some((hit) => hit.id === `urn:globalise:reference-hit:${encodeURIComponent(annotation)}`)
        && !state.hits.length && prev.activeHitIndex !== null) {
        const href = toCanvasHref(prev.selectedCanvasId ?? referenceCanvas ?? '', {});
        if (href) {
          void navigate({ href, replace: true });
        }
        return;
      }
      const { selectedCanvasId } = state;
      if (!selectedCanvasId || selectedCanvasId === prev.selectedCanvasId) {
        return;
      }
      const selectedScan = parseCanvasId(selectedCanvasId);
      const href = toCanvasHref(selectedCanvasId, annotation && selectedScan && createCanvasId(selectedScan) === referenceCanvas
        ? { annotation } : {});
      if (href) {
        void navigate({ href, replace: true });
      }
    });
  }

  useEffect(storeSearchHits, [hits, activeHitIndex]);

  function storeSearchHits() {
    setSearchHits(hits, activeHitIndex);
  }

  useEffect(logTextRanges, []);

  function logTextRanges() {
    return useDocumentStore.subscribe((state, prev) => {
      const annotations = findSelectedAnnotations(state);
      if (!annotations || annotations === findSelectedAnnotations(prev)) {
        return;
      }
      console.info('textRanges', state.selectedCanvasId, findTextRanges(annotations));
    });
  }

  useEffect(navigateToObjectCard, [navigate]);

  function navigateToObjectCard() {
    return useDocumentStore.subscribe((state, prev) => {
      const currentClickedId = state.clicked?.id;
      const prevClickedId = prev.clicked?.id;
      if (!currentClickedId || currentClickedId === prevClickedId) {
        return;
      }
      const selectedCanvasId = state.selectedCanvasId;
      const canvasAnnotations = selectedCanvasId
        ? state.canvases[selectedCanvasId].annotations
        : undefined;
      const clickedAnno = canvasAnnotations
        ? canvasAnnotations[currentClickedId]
        : undefined;
      const entity = (clickedAnno && isEntity(clickedAnno))
        ? clickedAnno
        : undefined;
      const entityBody = entity
        ? asArray(entity.body)[0]
        : undefined;
      const ascribes_classification = entityBody?.ascribes_classification;
      const uri = ascribes_classification?.id;
      if (uri) {
        void navigate({ to: `/${handle}/$`, params: { uri } });
      }
    });
  }

  const handleManifestChange = useCallback((manifest: string) => {
    const href = toManifestHref(manifest, {});
    if (href) {
      void navigate({ href });
    }
  }, [navigate]);

  const handleClose = useCallback(() => void navigate({ to: '/' }), [navigate]);

  const manifestDropdown = useMemo(() => (
    <ManifestDropdown
      manifests={allManifests}
      selected={manifestUrl}
      onChange={handleManifestChange}
    />
  ), [allManifests, manifestUrl, handleManifestChange]);

  return (
    <ViewerProvider>
      <ManifestLoader url={manifestUrl} canvasId={initialCanvasId}>
        {!isResolved || isHighlighting || isReferenceLoading ? <Spinner label={annotation ? 'Loading corpus mention' : 'Loading search result'}/> : (
          <ManifestViewer
            error={error}
            share={share}
            onClose={handleClose}
            topLeft={manifestDropdown}
          />
        )}
        <ManifestClassifiedPreview/>
      </ManifestLoader>
    </ViewerProvider>
  );
}

function findSelectedAnnotations(state: DocumentState) {
  const { selectedCanvasId, canvases } = state;
  return selectedCanvasId ? canvases[selectedCanvasId]?.annotations : undefined;
}
