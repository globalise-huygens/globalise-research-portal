import { describe, expect, it } from 'vitest';
import { handle, idBase } from '@globalise/common/uri';
import type { Annotation, EntityBody } from '@globalise/common/annotation';
import { getEntityPreviewData } from './getEntityPreviewData';
import {
  getEquivalentTarget,
  getInternalConceptUri,
  getLinkedObjectCardHref,
} from './ManifestEntityPreviewModel';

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

  describe('date annotation previews', () => {
    function previewDate(start: string, end: string) {
      const subject = {
        id: `${idBase}/annotations:entities#date`,
        type: 'TimeSpan',
        is_similarity_subject_of: [{
          type: 'SimilarityStatus',
          ascribes_similarity_relation: 'la:equivalent',
          ascribes_similarity_target: {
            type: 'TimeSpan',
            begin_of_the_begin: start,
            end_of_the_end: end,
          },
        }],
      };
      const body: EntityBody = {
        ...createBody(subject.id),
        classified_as: { id: 'ner:date', type: 'Type', _label: 'Date' },
        label: 'Recorded date',
        has_appellative_subject: subject,
      };
      const annotation: Annotation<EntityBody> = { id: 'annotation', type: 'Annotation', body, target: [] };
      return getEntityPreviewData(annotation);
    }

    const dateFormat = new Intl.DateTimeFormat(undefined, {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    });

    it('displays an exact date in the browser locale', () => {
      const preview = previewDate('1616-08-04T00:00:00Z', '1616-08-04T23:59:59Z');
      expect(preview.title).toBe('Recorded date');
      expect(preview.properties).toContainEqual({
        label: 'Date',
        value: dateFormat.format(new Date('1616-08-04T00:00:00Z')),
      });
    });

    it('displays both dates in a range', () => {
      const preview = previewDate('1616-08-04T00:00:00Z', '1616-08-06T23:59:59Z');
      const start = dateFormat.format(new Date('1616-08-04T00:00:00Z'));
      const end = dateFormat.format(new Date('1616-08-06T00:00:00Z'));
      expect(preview.properties).toContainEqual({ label: 'Date', value: `${start} – ${end}` });
    });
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
