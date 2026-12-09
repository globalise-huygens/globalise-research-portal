import { findByPath, getTimespan, type LinkedArtNode, type Timespan } from '@globalise/common';
import {
  getEntitySubject,
  type EntityBody,
} from '@globalise/common/annotation';
import { createObjectCardPath, isInternalUri, parseCanvasId, thesaurusBase } from '@globalise/common/uri';
import { referenceMatchesCanvas } from '@globalise/common/document';
import { createSharableHref } from './share/createSharableHref';

export function getInternalConceptUri(uri: string): string | undefined {
  if (isInternalUri(uri) && uri.includes('/thesaurus:')) {
    return uri.replace(/\.json$/, '');
  }
  try {
    const parsed = new URL(uri);
    const poolPartyMatch = parsed.hostname === 'digitaalerfgoed.poolparty.biz'
      ? /^\/globalise\/([0-9a-f-]+)\/?$/i.exec(parsed.pathname)
      : null;
    return poolPartyMatch
      ? `${thesaurusBase}${poolPartyMatch[1]}`
      : undefined;
  } catch {
    return undefined;
  }
}

export function getLinkedObjectCardHref(body: EntityBody): string | undefined {
  const uri = getLinkedObjectCardUri(body);
  return uri ? createObjectCardPath(uri) ?? undefined : undefined;
}

export function getLinkedObjectCardUri(body: EntityBody): string | undefined {
  const subject = getEntitySubject(body);
  // Commodity names are classifications of a Dimension. The linked commodity
  // is recorded on that dimension's unit, rather than on the dimension itself.
  const commodityUnit = body.classified_as.id === 'ner:cmty_name' && subject?.type === 'Dimension'
    ? findByPath(subject, ['unit'])[0]
    : undefined;
  const uri = getEquivalentTarget(commodityUnit)?.id
    ?? getEquivalentTarget(subject)?.id ?? subject?.id;
  if (!uri || uri.includes('#') || uri.includes('/annotations:')) {
    return undefined;
  }
  return createObjectCardPath(uri) ? uri : undefined;
}

export function getMentionHref(annotationId: string, canvasId: string): string | undefined {
  const ref = parseCanvasId(canvasId);
  if (!ref || !referenceMatchesCanvas(annotationId, canvasId)) {
    return undefined;
  }
  return createSharableHref({ type: 'scan', ref, annotation: annotationId });
}

export function getEquivalentTarget(node?: LinkedArtNode): LinkedArtNode | undefined {
  if (!node) {
    return undefined;
  }
  const matches = getEquivalentTargets(node).filter((target) => !!target.id);
  const targets = new Map(matches.map((target) => [target.id, target]));
  if (targets.size !== 1) {
    return undefined;
  }
  return targets.values().next().value;
}

export function getEquivalentDates(body: EntityBody): Timespan[] {
  const subject = getEntitySubject(body);
  if (!subject) {
    return [];
  }
  return getEquivalentTargets(subject)
    .filter((target) => target.type === 'TimeSpan')
    .flatMap((target) => {
      const timespan = getTimespan(target);
      return timespan ? [timespan] : [];
    });
}

function getEquivalentTargets(node: LinkedArtNode): LinkedArtNode[] {
  return findByPath(node, ['is_similarity_subject_of'])
    .filter((status) => status.ascribes_similarity_relation === 'la:equivalent')
    .flatMap((status) => findByPath(status, ['ascribes_similarity_target']));
}
