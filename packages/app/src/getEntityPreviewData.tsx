import {
  getCidocEntityClassificationId,
  getEntityClassificationUri,
  getEntityCategoryConceptUri,
  getEntityClassificationDefinition,
  getEntitySubject,
  getPrimaryEntityBody,
  type Annotation,
  type CidocEntityClassificationId,
  type EntityBody,
  type EntityPreviewStrategy,
} from '@globalise/common/annotation';
import { EntityCategoryPreview, getPreferredEntityLabel, formatTimespan, RelationLink } from '@globalise/object-card';
import { findByPath, getStatusValues, getValue, isHttpUri, type LinkedArtNode } from '@globalise/common';
import {
  EntityIcon,
  EntityTag,
  ObjectCardExternalLink,
  getEntityTypeLabel,
  type EntityPreviewCardData,
  type EntityPreviewCardProperty,
  type EntityPreviewCardType,
} from '@globalise/design';
import type { ReactNode } from 'react';
import { createObjectCardPath } from '@globalise/common/uri';
import {
  getEquivalentDates,
  getEquivalentTarget,
  getUnresolvedMgenreLabel,
  getInternalConceptUri,
  getLinkedObjectCardHref,
} from './ManifestEntityPreviewModel';

export function getEntityPreviewData(
  annotation: Annotation<EntityBody>,
  options?: { resource?: LinkedArtNode | null; unavailable?: boolean; mentionHref?: string },
): EntityPreviewCardData {
  const body = getPrimaryEntityBody(annotation);
  const classificationId = getCidocEntityClassificationId(annotation);
  const definition = getPreviewDefinition(classificationId);
  const conceptReference = getClassificationConceptReference(body);
  const typeLabel = definition.typeLabel ?? getEntityTypeLabel(definition.type);
  const strategyProperties = definition.getProperties?.({ body, conceptReference }) ?? [];
  const disambiguationLabel = getUnresolvedMgenreLabel(getEntitySubject(body));
  const note = disambiguationLabel
    ? (
      <>
        This mention could not be linked because multiple candidates were found for{' '}
        <em>{disambiguationLabel}</em>.
      </>
    )
    : undefined;
  const isPlace = definition.type === 'place';
  const resource = isPlace ? options?.resource : undefined;
  const mentionedName = getNamedPreviewTitle(body);
  const preferredName = resource ? getPreferredEntityLabel(resource) : undefined;
  const title = preferredName ?? definition.getTitle(body);
  const placeClassifications = resource ? [
    ...getStatusValues(resource, ['classified_as']),
    ...findByPath(resource, ['is_classificatory_subject_of', 'ascribes_classification']),
  ].flatMap((classification) => {
    const uri = typeof classification === 'string' ? classification : classification.id;
    return uri ? [uri] : [];
  }) : [];
  const placeProperties: EntityPreviewCardProperty[] = [];
  if (placeClassifications.length) {
    placeProperties.push({
      label: 'Classified as',
      value: [...new Set(placeClassifications)].map((uri, index) => (
        <span key={uri}>
          {index > 0 && ', '}
          {isHttpUri(uri) ? conceptLink(uri, 'Classification') : uri}
        </span>
      )),
    });
  }
  if (isPlace && options?.unavailable) {
    placeProperties.push({ label: 'Details', value: 'Linked place details are unavailable.' });
  }
  const dates = classificationId === 'ner:date'
    ? [...new Set(getEquivalentDates(body).flatMap((timespan) =>
      formatTimespan(timespan, false, formatLocaleDay)))]
    : [];

  return {
    type: definition.type,
    icon: <EntityIcon type={definition.type} />,
    openFullCardHref: getLinkedObjectCardHref(body),
    note,
    title,
    description: resource ? getValue(resource.definition) || getValue(resource.description) : undefined,
    copyLink: options?.mentionHref
      ? { href: options.mentionHref, label: 'Copy link to this mention' }
      : undefined,
    properties: [
      ...(resource && preferredName && mentionedName !== 'Name not recorded'
        && mentionedName.trim().toLowerCase() !== preferredName.trim().toLowerCase()
        ? [{ label: 'Alt label', value: mentionedName }]
        : []),
      {
        label: isPlace ? 'Type' : 'Entity type',
        value: classificationId
          ? conceptLink(getEntityCategoryConceptUri(classificationId), 'Entity type')
          : typeLabel,
      },
      ...placeProperties,
      ...strategyProperties,
      ...(dates.length ? [{
        label: 'Date',
        value: dates.join('; '),
      }] : []),
      { label: 'Classified by', value: getClassifiedBy(body, classificationId) },
    ],
  };
}

function formatLocaleDay(day: string): string {
  return new Date(day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getClassifiedBy(
  body: EntityBody,
  classificationId: CidocEntityClassificationId | undefined,
): ReactNode {
  const uri = classificationId
    ? getEntityClassificationUri(classificationId)
    : body.classified_as.id;
  if (!isHttpUri(uri)) {
    return uri;
  }
  return conceptLink(uri, 'NER classification', classificationId);
}

function conceptLink(
  uri: string,
  label: string,
  classificationId?: CidocEntityClassificationId,
): ReactNode {
  const objectCardPath = createObjectCardPath(uri);
  return (
    <EntityCategoryPreview
      data={{
        uri,
        conceptUri: classificationId ? getEntityCategoryConceptUri(classificationId) : undefined,
        isAppellativeSubject: classificationId === 'ner:loc_adj',
      }}
      label={label}
      opening="link"
      resolveTriggerLabel
    >
      {(attributes, label) => objectCardPath ? (
        <EntityTag {...attributes} type="concept" href={objectCardPath}>
          {label}
        </EntityTag>
      ) : (
        <ObjectCardExternalLink {...attributes} href={uri}>{label}</ObjectCardExternalLink>
      )}
    </EntityCategoryPreview>
  );
}

type LinkedConceptReference = {
  uri: string;
};

function getClassificationConceptReference(
  body: EntityBody,
): LinkedConceptReference | undefined {
  const recordedClassification = body.ascribes_classification;
  const classification = getEquivalentTarget(recordedClassification)
    ?? recordedClassification;
  if (!classification?.id || classification.type !== 'Concept') {
    return undefined;
  }
  const uri = getInternalConceptUri(classification.id);
  if (!uri) {
    return undefined;
  }
  return { uri };
}

function getNamedPreviewTitle(body: EntityBody) {
  return body.label
    ?? body.ascribes_appellation?.content
    ?? 'Name not recorded';
}

type EntityPreviewDefinition = {
  type: EntityPreviewCardType;
  typeLabel?: string;
  getTitle: (body: EntityBody) => string;
  getProperties?: (context: EntityPreviewContext) => EntityPreviewCardProperty[];
};

type EntityPreviewContext = {
  body: EntityBody;
  conceptReference?: LinkedConceptReference;
};

type EntityPreviewBehavior = Pick<
  EntityPreviewDefinition,
  'getTitle' | 'getProperties'
>;

const namedPreview: EntityPreviewBehavior = {
  getTitle: getNamedPreviewTitle,
};

const classificationPreview: EntityPreviewBehavior = {
  getTitle: () => 'Unknown',
  getProperties: ({ body, conceptReference }) => [{
    label: 'Classified as',
    value: conceptReference ? (
      <RelationLink node={{ id: conceptReference.uri, type: 'Concept' }} />
    ) : body.label ?? body.ascribes_appellation?.content ?? '—',
  }],
};

const dimensionPreview: EntityPreviewBehavior = {
  getTitle: (body) => body.label
    ?? body.ascribes_appellation?.content
    ?? getDimensionValueTitle(body),
  getProperties: ({ body }) => [
    { label: 'Value', value: body.value ?? '-' },
    { label: 'Unit', value: body.unit
      ? isHttpUri(body.unit.id)
        ? <RelationLink node={{ id: body.unit.id, type: body.unit.type }} />
        : body.unit.id
      : '-' },
  ],
};

function getDimensionValueTitle(body: EntityBody): string {
  if (body.value === undefined) {
    return 'Value not recorded';
  }
  return String(body.value);
}

const previewBehaviorByStrategy = {
  named: namedPreview,
  classification: classificationPreview,
  dimension: dimensionPreview,
} satisfies Record<EntityPreviewStrategy, EntityPreviewBehavior>;

const fallbackPreviewDefinition: EntityPreviewDefinition = {
  type: 'entity',
  ...namedPreview,
};

function getPreviewDefinition(
  classificationId: CidocEntityClassificationId | undefined,
): EntityPreviewDefinition {
  if (!classificationId) {
    return fallbackPreviewDefinition;
  }

  const definition = getEntityClassificationDefinition(classificationId);
  return {
    type: definition.presentationType,
    typeLabel: definition.typeLabel,
    ...previewBehaviorByStrategy[definition.previewStrategy],
  };
}
