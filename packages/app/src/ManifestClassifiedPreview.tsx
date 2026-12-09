import {
  type Annotation,
  type EntityBody,
  type EventBody,
  isEntity,
  isEvent,
  getCidocEntityClassificationId,
  getEntityClassificationDefinition,
  getPrimaryEntityBody,
} from '@globalise/common/annotation';
import {
  type DocumentState,
  getHoverDelay,
  getHoverElement,
  removeHoverAttribute,
  type Selection,
  setHovered,
  useDocumentStore,
} from '@globalise/common/document';
import { AttachedPreviewCard } from '@globalise/design';
import { entityResourceQueryOptions } from '@globalise/object-card';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import './ManifestClassifiedPreview.css';
import { getEntityPreviewData } from './getEntityPreviewData';
import { getEventPreviewData } from './getEventPreviewData';
import { getLinkedObjectCardUri, getMentionHref } from './ManifestEntityPreviewModel';

export function ManifestClassifiedPreview() {
  const isOpen = useRef(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);

  const hovered = useDocumentStore((s) => s.hovered);
  const canvases = useDocumentStore((s) => s.canvases);
  const placeUri = preview && isEntity(preview.annotation)
    ? getLinkedPlaceUri(preview.annotation)
    : undefined;
  const placeQuery = useQuery(entityResourceQueryOptions(placeUri ?? ''));

  useEffect(updatePreview, [hovered, canvases, preview]);

  function updatePreview() {
    const anchor = hovered ? getHoverElement() : null;
    const result = getHoveredAnnotation(canvases, hovered);
    if (!result || !anchor) {
      if (preview?.isHovered) {
        setPreview({ ...preview, isHovered: false });
      }
      return;
    }
    const openImmediately = isOpen.current
      || getHoverDelay(anchor) === 'immediate';
    const isHovered = true;
    const next: PreviewState = { ...result, anchor, isHovered, openImmediately };
    const isCurrentlyShown = preview?.annotation === next.annotation
      && preview.anchor === next.anchor
      && preview.isHovered;
    if (!isCurrentlyShown) {
      setPreview(next);
    }
  }

  if (!preview) {
    return null;
  }

  const { annotation, anchor, canvasId } = preview;

  function handleOpenChange(open: boolean) {
    isOpen.current = open;
    if (!open) {
      removeHoverAttribute(anchor);
      setPreview(null);
      setHovered(null);
    } else if (hovered?.id !== annotation.id) {
      setHovered(annotation.id);
    }
  }

  return <AttachedPreviewCard
    key={annotation.id}
    data={isEvent(annotation) ? getEventPreviewData(annotation, getMentionHref(annotation.id, canvasId)) : getEntityPreviewData(annotation, {
      resource: placeQuery.data,
      unavailable: !!placeUri && (placeQuery.isError || (!placeQuery.isPending && !placeQuery.data)),
      mentionHref: getMentionHref(annotation.id, canvasId),
    })}
    trigger={anchor}
    isHovered={preview.isHovered}
    openImmediately={preview.openImmediately}
    onOpenChange={handleOpenChange}
  />;
}

type ClassifiedAnnotation = Annotation<EntityBody> | Annotation<EventBody>;

type PreviewState = {
  annotation: ClassifiedAnnotation;
  canvasId: string;
  anchor: Element;
  isHovered: boolean;
  openImmediately: boolean;
};

function getLinkedPlaceUri(annotation: Annotation<EntityBody>): string | undefined {
  const id = getCidocEntityClassificationId(annotation);
  if (!id || getEntityClassificationDefinition(id).presentationType !== 'place') {
    return undefined;
  }
  return getLinkedObjectCardUri(getPrimaryEntityBody(annotation));
}

function getHoveredAnnotation(
  canvases: DocumentState['canvases'],
  hovered: Selection | null,
): { annotation: ClassifiedAnnotation; canvasId: string } | null {
  if (hovered?.type !== 'classified') {
    return null;
  }
  for (const [canvasId, { annotations }] of Object.entries(canvases)) {
    const annotation = annotations?.[hovered.id];
    if (annotation) {
      return isEntity(annotation) || isEvent(annotation) ? { annotation, canvasId } : null;
    }
  }
  return null;
}
