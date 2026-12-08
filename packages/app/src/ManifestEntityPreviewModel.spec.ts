import { isValidElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { handle, idBase } from '@globalise/common/uri';
import type { Annotation, EntityBody } from '@globalise/common/annotation';
import { getEntityPreviewData } from './getEntityPreviewData';
import { ClassificationPreview } from './ClassificationPreview';
import {
  getEquivalentTarget,
  getInternalConceptUri,
  getLinkedObjectCardHref,
} from './ManifestEntityPreviewModel';

vi.mock('@globalise/manifest', () => ({
  EntityCategoryPreview: () => null,
}));

const conceptId = '8fa3d88a-021c-4976-ab8e-1773b93889fe';
const publicConceptUri =
  `${idBase}/thesaurus:${conceptId}`;

function createBody(
  subjectId: string,
  type: EntityBody['type'] = 'AppellativeStatus',
): EntityBody {
  const subject = {
    id: subjectId,
    type: 'Person',
  };
  return {
    type,
    classified_as: { id: 'ner:per_name', type: 'Type', _label: 'Name of Person' },
    ascribes_classification: {
      id: 'ner:per_name',
      type: 'Type',
      _label: 'Name of Person',
    },
    ...(type === 'AppellativeStatus' && { has_appellative_subject: subject }),
    ...(type === 'ClassificatoryStatus' && { has_classificatory_subject: subject }),
    ...(type === 'Dimension' && { has_dimension_subject: subject }),
  };
}

describe('manifest entity preview links', () => {
  it('uses the linked thesaurus concept for the classified-by mini-card', () => {
    const annotation = {
      id: 'annotation:1',
      type: 'Annotation',
      motivation: 'classifying',
      body: createBody(`${idBase}/person:123`),
      target: [],
    } satisfies Annotation<EntityBody>;
    const classifiedBy = getEntityPreviewData(annotation)
      .properties?.find(({ label }) => label === 'Classified by')?.value;

    expect(isValidElement(classifiedBy)).toBe(true);
    if (isValidElement<{ conceptUri: string }>(classifiedBy)) {
      expect(classifiedBy.type).toBe(ClassificationPreview);
      expect(classifiedBy.props.conceptUri).toBe(`${idBase}/thesaurus:per_name`);
    }
  });

  it('normalizes public GLOBALISE and PoolParty concept URIs', () => {
    expect(getInternalConceptUri(`${publicConceptUri}.json`))
      .toBe(publicConceptUri);
    expect(getInternalConceptUri(
      `https://digitaalerfgoed.poolparty.biz/globalise/${conceptId}`,
    )).toBe(publicConceptUri);
  });

  it('rejects concept URIs that cannot resolve to the public thesaurus', () => {
    expect(getInternalConceptUri('https://example.com/concept/123')).toBeUndefined();
    expect(getInternalConceptUri(
      'https://digitaalerfgoed.poolparty.biz/globalise/annotation/ner/ETH_REL',
    )).toBeUndefined();
    expect(getInternalConceptUri('not a URI')).toBeUndefined();
  });

  it.each([
    'AppellativeStatus',
    'ClassificatoryStatus',
    'Dimension',
  ] as const)('links public GLOBALISE %s subjects to their object cards', (type) => {
    const uri =
      `${idBase}/person:123`;
    const href = getLinkedObjectCardHref(createBody(uri, type));
    expect(href).toBe(`/${handle}/person:123`);
  });

  it('does not link annotation-local or external entity subjects', () => {
    expect(getLinkedObjectCardHref(createBody(
      `${idBase}/annotations:entities#1`,
    ))).toBeUndefined();
    expect(getLinkedObjectCardHref(createBody(
      'https://example.com/person/123',
    ))).toBeUndefined();
    expect(getLinkedObjectCardHref(createBody('#person'))).toBeUndefined();
  });
});

describe('recorded equivalent targets', () => {
  const target = { id: publicConceptUri, type: 'Concept' };
  const match = {
    type: 'SimilarityStatus',
    ascribes_similarity_relation: 'la:equivalent',
    ascribes_similarity_target: target,
  };

  it('uses a single recorded equivalent target', () => {
    expect(getEquivalentTarget({
      type: 'Concept', is_similarity_subject_of: [match],
    })).toEqual(target);
  });

  it('does not choose between different equivalent targets', () => {
    const other = { ...match, ascribes_similarity_target: {
      ...target, id: `${publicConceptUri}-other`,
    } };
    expect(getEquivalentTarget({
      type: 'Concept', is_similarity_subject_of: [match, other],
    })).toBeUndefined();
  });
});
