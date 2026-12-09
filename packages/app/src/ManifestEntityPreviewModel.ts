import { findByPath, getTimespan, getValue, type LinkedArtNode, type Timespan } from '@globalise/common';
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

export function getUnresolvedMgenreLabel(node?: LinkedArtNode): string | undefined {
  if (!node || getEquivalentTarget(node)) {
    return undefined;
  }
  // Similarity descriptions include a disambiguation slug and a display label, for example:
  // `disambiguation=disambiguation:Jan_Pietersz_Coen, ner_tag=PER_NAME, similarity=1.0, mgenre_label=Jan Pietersz Coen, match=exact`
  // `disambiguation=disambiguation:Reael, ner_tag=PER_NAME, similarity=0.824005767276351, mgenre_label=Laurens Reael (Person), match=fuzzy`
  return getEquivalentStatuses(node)
    .flatMap((status) => findByPath(status, ['assigned_by', 'referred_to_by']))
    .map((note) => {
      const description = getValue(note.content);
      if (!/disambiguation=(?:disambiguation:)?[^,)]+/.test(description)) {
        return undefined;
      }
      return /mgenre_label=([^,]+)/.exec(description)?.[1].trim();
    })
    .find(Boolean);
}

function getEquivalentTargets(node: LinkedArtNode): LinkedArtNode[] {
  return getEquivalentStatuses(node)
    .flatMap((status) => findByPath(status, ['ascribes_similarity_target']));
}

function getEquivalentStatuses(node: LinkedArtNode): LinkedArtNode[] {
  return findByPath(node, ['is_similarity_subject_of'])
    .filter((status) => status.ascribes_similarity_relation === 'la:equivalent');
}
