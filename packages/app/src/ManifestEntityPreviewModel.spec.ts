import { describe, expect, it } from 'vitest';
import { handle, idBase } from '@globalise/common/uri';
import type { Annotation, EntityBody } from '@globalise/common/annotation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EntityPreviewCard } from '@globalise/design';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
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

  describe('manifest NER classification preview', () => {
    const uri = `${idBase}/thesaurus:per_name`;

    function renderClassification(body: EntityBody, resource: object | null) {
      const annotation: Annotation<EntityBody> = {
        id: 'annotation', type: 'Annotation', body: [body], target: [],
      };
      const client = new QueryClient();
      client.setQueryData(['entity-resource', uri], resource);
      const classifiedBy = getEntityPreviewData(annotation).properties
        ?.find((property) => property.label === 'Classified by')?.value;
      return renderToStaticMarkup(createElement(QueryClientProvider, { client }, classifiedBy));
    }

    it('uses the resolved NER label and links to the classification card', () => {
      const html = renderClassification(createBody(`${idBase}/person:123`), {
        id: uri, type: 'Concept', prefLabel: 'Resolved name', _label: 'Untrusted resource label',
      });
      expect(html).toContain('Resolved name');
      expect(html).toContain(`href="/${handle}/thesaurus:per_name"`);
      expect(html).not.toContain('Name of Person');
      expect(html).not.toContain('Untrusted resource label');
    });

    it('keeps the classification link when its details are unavailable', () => {
      const html = renderClassification(createBody(`${idBase}/person:123`), null);
      expect(html).toContain(uri);
      expect(html).toContain(`href="/${handle}/thesaurus:per_name"`);
      expect(html).not.toContain('Name of Person');
    });

    it('does not turn an unknown short identifier into a link or use its label', () => {
      const body = createBody(`${idBase}/person:123`);
      body.classified_as = { id: 'ner:unknown', type: 'Type', _label: 'Untrusted label' };
      const html = renderClassification(body, null);
      expect(html).toBe('ner:unknown');
    });

    it('keeps an unknown external classification URI clickable', () => {
      const body = createBody(`${idBase}/person:123`);
      const uri = 'https://example.org/classification';
      body.classified_as = { id: uri, type: 'Type', _label: 'Untrusted label' };
      const html = renderClassification(body, null);
      expect(html).toContain(`href="${uri}"`);
      expect(html).toContain(uri);
      expect(html).not.toContain('Untrusted label');
    });

    it('does not use embedded labels for missing names, classifications, or units', () => {
      const body = createBody(`${idBase}/person:123`, 'Dimension');
      body.classified_as = { id: 'ner:cmty_quant', type: 'Type', _label: 'Untrusted classification' };
      body.unit = { id: `${idBase}/thesaurus:unit`, type: 'Concept', _label: 'Untrusted unit' };
      const annotation: Annotation<EntityBody> = {
        id: 'annotation', type: 'Annotation', body: [body], target: [],
      };
      const data = getEntityPreviewData(annotation);
      const html = renderToStaticMarkup(createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(EntityPreviewCard, { data }),
      ));
      expect(html).toContain('Value not recorded');
      expect(html).toContain(`href="/${handle}/thesaurus:unit"`);
      expect(html).not.toContain('Untrusted classification');
      expect(html).not.toContain('Untrusted unit');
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
