import {
  getCidocEntityClassificationId,
  getEntityClassificationUri,
  getEntityCategoryConceptUri,
  getEntityClassificationDefinition,
  getPrimaryEntityBody,
  type Annotation,
  type CidocEntityClassificationId,
  type EntityBody,
  type EntityPreviewStrategy,
} from '@globalise/common/annotation';
import { EntityCategoryPreview, RelationLink } from '@globalise/object-card';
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
  getEquivalentTarget,
  getInternalConceptUri,
  getLinkedObjectCardHref,
} from './ManifestEntityPreviewModel';

export function getEntityPreviewData(annotation: Annotation<EntityBody>): EntityPreviewCardData {
  const body = getPrimaryEntityBody(annotation);
  const classificationId = getCidocEntityClassificationId(annotation);
  const definition = getPreviewDefinition(classificationId);
  const conceptReference = getClassificationConceptReference(body);
  const typeLabel = definition.typeLabel ?? getEntityTypeLabel(definition.type);
  const strategyProperties = definition.getProperties?.({ body, conceptReference }) ?? [];

  return {
    type: definition.type,
    icon: <EntityIcon type={definition.type} />,
    openFullCardHref: getLinkedObjectCardHref(body),
    title: definition.getTitle(body),
    properties: [
      { label: 'Entity type', value: typeLabel },
      ...strategyProperties,
      { label: 'Classified by', value: getClassifiedBy(body, classificationId) },
    ],
  };
}

function getClassifiedBy(
  body: EntityBody,
  classificationId: CidocEntityClassificationId | undefined,
): ReactNode {
  const uri = classificationId
    ? getEntityClassificationUri(classificationId)
    : body.classified_as.id;
  if (!/^https?:\/\//i.test(uri)) {
    return uri;
  }
  const objectCardPath = createObjectCardPath(uri);
  return (
    <EntityCategoryPreview
      data={{
        uri,
        conceptUri: classificationId ? getEntityCategoryConceptUri(classificationId) : undefined,
        isAppellativeSubject: classificationId === 'ner:loc_adj',
      }}
      label="NER classification"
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
      ? /^https?:\/\//i.test(body.unit.id)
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
